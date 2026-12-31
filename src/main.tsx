import React from 'react';
import ReactDOM from 'react-dom/client';
import { WirdProvider } from './context/WirdContext';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WirdProvider>
      <App />
    </WirdProvider>
  </React.StrictMode>
);

// Register Offline PWA Service Worker in production builds (Mobile & Web)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore if served in a restricted context
    });
  });
}
