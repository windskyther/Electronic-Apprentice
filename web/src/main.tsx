import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.js';
import { MiniCompanionApp } from './components/MiniCompanion/MiniCompanionApp.js';
import { isMiniCompanionWindow } from './platform/desktop.js';

const isMini = isMiniCompanionWindow();
if (isMini) {
  document.documentElement.classList.add('ea-mini-window');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isMini ? <MiniCompanionApp /> : <App />}
  </StrictMode>
);
