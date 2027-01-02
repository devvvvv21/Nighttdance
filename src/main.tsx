import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { serverLock } from './unlock';
import './phoneScreen.css';
// keeps the unlocking touch away from the app underneath
import './lockShield';
// ignores putting the phone down while another tap is still in progress
import './leaveGuard';
// fetches scene pictures before they are needed
import './earlyImages';

// loads the testing skip buttons only if DevSkip.tsx exists
// never with the server lock on: they must not be reachable by visitors
if (!serverLock) Object.values(import.meta.glob('./DevSkip.tsx')).forEach((load) => load());

// Prevent copying, dragging, selecting text, or saving images via context menu
const prevent = (e: Event) => e.preventDefault();
document.addEventListener('copy', prevent);
document.addEventListener('cut', prevent);
document.addEventListener('contextmenu', prevent);
document.addEventListener('dragstart', prevent);
document.addEventListener('selectstart', prevent);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
