export type LetterId = 'a' | 'b' | 'c';

// Placeholders, shown only while the server lock is not set up. Never put real letters here:
// they go in Supabase.
export const letters: Record<LetterId, string> = {
  a: '.',
  b: '.',
  c: '.',
};
