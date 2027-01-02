export type LetterId = 'a' | 'b' | 'c';

// Samples, shown only while the server lock is not set up. Never put real letters here:
// they go in Supabase. Blank lines separate paragraphs.
export const letters: Record<LetterId, string> = {
  a: `Dear you,

I saved you the seat by the window. The light falls across the table here, just enough to warm your hands.

I was going to wait until you arrived to order, but they were playing that song you like and I lost track of time.

You know the part where the piano goes quiet for a second? I still hear you humming the next few notes before it starts again.

I wanted to write that down before I forgot. That’s all. Just a little piece of this afternoon, folded up for you to keep.

See you soon,
Me`,
  b: `Dear friend,

I found a pressed flower between the pages of that book you lent me. I left it right where it was.

Until next time,
Me`,
  c: `A little note for you,

The rain stopped just as I finished my coffee. I think I’ll take the long way home today.

With love,
Me`,
};
