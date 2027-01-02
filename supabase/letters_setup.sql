-- Four password pairs and their letters.
-- HOW TO USE: copy this whole file into Supabase > SQL Editor, change the values THERE, and press Run.
-- This repo is public: never save your real passwords or letters back into this file.
-- Running it again replaces the old values, so use it for later changes too.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.letter_pairs (
  id              text primary key check (id in ('a', 'b', 'c', 'd')),
  first_password  text not null,               -- stored scrambled (hashed)
  second_password text not null,               -- stored scrambled (hashed)
  letter          text not null default '',    -- empty = no envelope
  enabled         boolean not null default true -- false = no envelope, entry still works
);
-- no policies on purpose: visitors cannot read this table, only the server function can
alter table public.letter_pairs enable row level security;

create or replace function public.set_pair(
  pair text, first_pass text, second_pass text, letter_on boolean, letter_text text
) returns void language plpgsql set search_path = public, extensions as $f$
begin
  if first_pass !~ '^[0-9]{6,}$' or second_pass !~ '^[0-9]{6}$' then
    raise exception 'Pair %: first password 6 or more digits, under-tree password exactly 6 digits', pair;
  end if;
  if exists (select 1 from letter_pairs p
             where p.id <> pair and p.first_password = crypt(first_pass, p.first_password)) then
    raise exception 'Pair %: this first password is already used by another pair', pair;
  end if;
  insert into letter_pairs
  values (pair, crypt(first_pass, gen_salt('bf')), crypt(second_pass, gen_salt('bf')), letter_text, letter_on)
  on conflict (id) do update set
    first_password = excluded.first_password, second_password = excluded.second_password,
    letter = excluded.letter, enabled = excluded.enabled;
end $f$;
revoke execute on function public.set_pair(text, text, text, boolean, text) from public, anon, authenticated;

-- CHANGE THESE FOUR. Order: pair, first password, under-tree password, letter on? (true/false), letter.
-- Write the letter between $$ and $$. New lines and apostrophes are fine.
begin;

select public.set_pair('a', 'FIRST_A', 'TREE_A', true, $$
Write letter A here.
$$);

select public.set_pair('b', 'FIRST_B', 'TREE_B', true, $$
Write letter B here.
$$);

select public.set_pair('c', 'FIRST_C', 'TREE_C', true, $$
Write letter C here.
$$);

select public.set_pair('d', 'FIRST_D', 'TREE_D', true, $$
Write letter D here.
$$);

commit;
