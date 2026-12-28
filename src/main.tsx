import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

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
