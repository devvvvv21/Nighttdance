import { useState, type FormEvent } from 'react';
import { ANSWER_NOTES, checkFirst } from './unlock';

// The first password, asked before the loading curtain.
export default function PasswordScreen({ onPass }: { onPass: () => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || value.length !== 6) return;
    setBusy(true);
    setNote('');
    const answer = await checkFirst(value);
    if (answer === 'ok') return onPass();
    setNote(answer === 'wrong' ? 'That is not the key.' : ANSWER_NOTES[answer]);
    setValue('');
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black p-8 text-[#fff3f6]">
      <form onSubmit={submit} className="flex w-full max-w-[16rem] flex-col items-center gap-5 text-center">
        <label htmlFor="first-key" className="font-serif text-2xl font-light tracking-[0.06em]">
          Enter your key
        </label>
        <input
          id="first-key"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
          className="w-full rounded-full border border-[#f8d4e0]/45 bg-white/10 px-5 py-3 text-center text-xl tracking-[0.3em] outline-none focus:border-[#ffe1c8]"
        />
        <button
          type="submit"
          disabled={busy || value.length !== 6}
          className="rounded-full border border-[#f8d4e0]/45 px-7 py-2.5 font-serif text-lg disabled:opacity-40"
        >
          {busy ? 'Checking…' : 'Open'}
        </button>
        <p role="status" className="min-h-[2.5rem] text-xs text-[#f8c4d4]">{note}</p>
      </form>
    </div>
  );
}
