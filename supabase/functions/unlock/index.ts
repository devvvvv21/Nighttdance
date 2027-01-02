// Checks the two passwords. Step 1 returns a signed ticket naming the pair; step 2 needs that
// ticket and the pair's own second password, and only then returns that pair's letter.
// Turn "Verify JWT" OFF for this function: the passwords are the check.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const TICKET_MS = 12 * 60 * 60 * 1000;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function sign(text: string, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return reply({ status: 'error' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const body = await request.json().catch(() => null);
  const { step, password, ticket } = body ?? {};
  if ((step !== 1 && step !== 2) || typeof password !== 'string' || !(step === 1 ? /^[0-9]{6}$/ : /^[0-9]{4}$/).test(password)) {
    return reply({ status: 'wrong' });
  }

  let pair: string | null = null;
  if (step === 2) {
    const [id, expires, mac] = String(ticket ?? '').split('.');
    if (!mac || Number(expires) < Date.now() || mac !== (await sign(`${id}.${expires}`, secret))) {
      return reply({ status: 'expired' });
    }
    pair = id;
  }

  const ip = request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  const answer = await fetch(`${url}/rest/v1/rpc/unlock_check`, {
    method: 'POST',
    headers: { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_step: step, p_ip: ip, p_pass: password, p_pair: pair }),
  });
  if (!answer.ok) return reply({ status: 'error' }, 500);
  const result = await answer.json();
  if (result.status !== 'ok') return reply({ status: result.status });

  if (step === 2) return reply({ status: 'ok', letter: result.letter });
  const payload = `${result.pair}.${Date.now() + TICKET_MS}`;
  return reply({ status: 'ok', ticket: `${payload}.${await sign(payload, secret)}` });
});
