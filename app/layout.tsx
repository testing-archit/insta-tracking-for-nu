import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/host-grotesk';
import '../src/styles.css';
import '../src/look.css';
import '../src/areas/safety.css';
import '../src/areas/posting.css';
import '../src/areas/deals.css';
import '../src/areas/billing.css';
import '../src/areas/singing.css';
import '../src/areas/stage.css';
import '../src/areas/learning.css';
import '../src/areas/fans.css';
import '../src/areas/everyday.css';
import '../src/areas/celebrate.css';
import '../src/areas/newyear.css';

export const metadata: Metadata = {
  title: 'Avni’s Studio', robots: { index: false }, manifest: '/manifest.webmanifest',
  icons: { icon: { url: '/api/icon/today.png', type: 'image/png' }, apple: '/api/icon/180.png?v=2' },
  appleWebApp: { capable: true, title: 'Studio', statusBarStyle: 'black-translucent' }, other: { 'apple-mobile-web-app-capable': 'yes' }, formatDetection: { telephone: false, email: false, address: false, date: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#25132a' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en-IN" suppressHydrationWarning><body><div id="root">{children}</div></body></html>; }
