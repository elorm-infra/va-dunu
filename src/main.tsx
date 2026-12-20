import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Explicit CSS cascade order: @layer tokens, base, components, features, overrides;
import './styles/tokens.css';
import './styles/base.css';
import './styles/navigation.css';
import './styles/overlays.css';
import './styles/cook-mode.css';
import './styles/dinner-clock.css';
import './styles/hosting.css';
import './styles/shop.css';
import './styles/atlas.css';
import './styles/motion.css';
import App from './App';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
