import { useEffect } from 'react';
import { App } from './App';
import { applyLook } from './areas/everyday-look';

applyLook();
export default function Start() {
  useEffect(() => { if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js'); }, []);
  return <App />;
}
