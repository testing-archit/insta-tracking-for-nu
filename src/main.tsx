import { createRoot } from 'react-dom/client';
import '@fontsource-variable/host-grotesk';
import './styles.css';
import './look.css';
import { App } from './App';
import { openPages } from './areas';
import { applyLook } from './areas/everyday-look';
import { PublicKit } from './screens/Profile';

const Open = openPages[location.pathname];
if (location.pathname !== '/kit' && !Open) applyLook();
createRoot(document.getElementById('root')!).render(location.pathname === '/kit' ? <PublicKit /> : Open ? <Open /> : <App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
