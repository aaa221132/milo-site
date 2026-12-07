import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ProfilesApp } from './profiles/ProfilesApp.tsx';
import './index.css';

const fallbackEl = document.getElementById('vite-fallback');
if (fallbackEl) {
  fallbackEl.remove();
}

createRoot(document.getElementById('profiles-root')!).render(
  <ErrorBoundary>
    <ProfilesApp />
  </ErrorBoundary>
);
