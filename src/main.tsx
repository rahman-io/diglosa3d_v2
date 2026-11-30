import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { tryAutoRecoverChunkError } from './utils/lazyWithRetry';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    const preloadEvent = event as CustomEvent<Error> & { payload?: unknown };
    if (tryAutoRecoverChunkError(preloadEvent.payload ?? preloadEvent.detail ?? 'preloadError')) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
