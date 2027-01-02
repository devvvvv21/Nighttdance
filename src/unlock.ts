// Talks to the `unlock` function in Supabase. Until VITE_UNLOCK_URL is set, the site
// works as before: no first password, the old PIN, and the sample letter.
import { useSyncExternalStore } from 'react';
import { letters } from './envelopeContent';

const URL: string | undefined = import.meta.env.VITE_UNLOCK_URL;
export const serverLock = Boolean(URL);

export type Answer = 'ok' | 'wrong' | 'wait' | 'expired' | 'error';
export const ANSWER_NOTES: Record<Exclude<Answer, 'ok' | 'wrong'>, string> = {
  wait: 'Too many tries. Wait a while, then try again.',
  expired: 'Please reload the page and start again.',
  error: 'Could not connect. Check your internet and try again.',
};

let ticket = '';
let letter: string | null = serverLock ? null : letters.a;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useLetter = () => useSyncExternalStore(subscribe, () => letter);

async function ask(step: 1 | 2, password: string) {
  try {
    const response = await fetch(URL!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step, password, ticket }),
      signal: AbortSignal.timeout?.(15000),
    });
    const data = await response.json();
    if (!['ok', 'wrong', 'wait', 'expired'].includes(data?.status)) return { status: 'error' as const };
    return data as { status: Answer; ticket?: string; letter?: string | null };
  } catch {
    return { status: 'error' as const };
  }
}

export async function checkFirst(password: string): Promise<Answer> {
  const data = await ask(1, password);
  if (data.status === 'ok') ticket = data.ticket ?? '';
  return data.status;
}

export async function checkSecond(password: string): Promise<Answer> {
  const data = await ask(2, password);
  if (data.status === 'ok') {
    letter = data.letter ?? null;
    listeners.forEach((listener) => listener());
  }
  return data.status;
}
