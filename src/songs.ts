import song1 from './song1.webp';
import song2 from './song2.webp';
import song3 from './song3.webp';
import song4 from './song4.webp';
import song5 from './song5.webp';
import song6 from './song6.webp';

// To add a song: put songN.mp3 and songN.webp (796 x 1536) next to this file,
// import the picture above and add one line below. The player and the phone on
// the cafe table both read this list.
const audioFiles = import.meta.glob('./song*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

// Songs play in this order (controls: height of the buttons in that picture)
export const SONGS = [
  { title: 'Dariya', picture: song1, controls: 1296, audio: audioFiles['./song1.mp3'] },
  { title: 'Tu Hai Kahan', picture: song2, controls: 1294, audio: audioFiles['./song2.mp3'] },
  { title: 'Finding Her', picture: song3, controls: 1285, audio: audioFiles['./song3.mp3'] },
  { title: 'Apa Fer Milaange', picture: song4, controls: 1285, audio: audioFiles['./song4.mp3'] },
  { title: 'Aaj Din Chadheya', picture: song5, controls: 1285, audio: audioFiles['./song5.mp3'] },
  { title: 'Bade Achhe Lagte Hain', picture: song6, controls: 1291, audio: audioFiles['./song6.mp3'] },
];
