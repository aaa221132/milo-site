import { createRoot } from 'react-dom/client';
import { ProfilesApp } from './profiles/ProfilesApp.tsx';
import './index.css';

createRoot(document.getElementById('profiles-root')!).render(<ProfilesApp />);
