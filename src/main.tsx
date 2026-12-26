import { createRoot } from 'react-dom/client';
import '@fontsource-variable/host-grotesk';
import './styles.css';
import './look.css';
import { App } from './App';
import { PublicKit } from './screens/Profile';

createRoot(document.getElementById('root')!).render(location.pathname === '/kit' ? <PublicKit /> : <App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
