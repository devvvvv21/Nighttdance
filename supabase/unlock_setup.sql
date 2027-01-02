-- Run once in Supabase > SQL Editor, after letters_setup.sql. Nothing to edit here.
-- Checks passwords and limits wrong tries: 5 per visitor in 15 minutes, 100 from everyone in an hour.

create table if not exists public.unlock_attempts (
  step int not null,
  ip   text not null,
  at   timestamptz not null default now()
);
alter table public.unlock_attempts enable row level security; -- no policies: visitors cannot touch it

create or replace function public.unlock_check(p_step int, p_ip text, p_pass text, p_pair text default null)
returns jsonb language plpgsql set search_path = public, extensions as $f$
declare
  found_pair public.letter_pairs;
begin
  -- one check at a time, so many requests at once cannot slip past the limit
  perform pg_advisory_xact_lock(771, p_step);
  delete from unlock_attempts where at < now() - interval '1 hour';
  if (select count(*) from unlock_attempts where step = p_step and ip = p_ip and at > now() - interval '15 minutes') >= 5
     or (select count(*) from unlock_attempts where step = p_step) >= 100 then
    return jsonb_build_object('status', 'wait');
  end if;

  if p_step = 1 then
    select * into found_pair from letter_pairs p where p.first_password = crypt(p_pass, p.first_password);
  else
    select * into found_pair from letter_pairs p
    where p.id = p_pair and p.second_password = crypt(p_pass, p.second_password);
  end if;

  if found_pair.id is null then
    insert into unlock_attempts (step, ip) values (p_step, p_ip);
    return jsonb_build_object('status', 'wrong');
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'pair', found_pair.id,
    'letter', case when p_step = 2 and found_pair.enabled and btrim(found_pair.letter, E' \n\r\t') <> ''
              then btrim(found_pair.letter, E' \n\r\t') end
  );
end $f$;
revoke execute on function public.unlock_check(int, text, text, text) from public, anon, authenticated;
grant execute on function public.unlock_check(int, text, text, text) to service_role;
