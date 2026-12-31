'use client';
import dynamic from 'next/dynamic';
/** Needs the browser: her records are kept on the device. */
export const Studio = dynamic(() => import('./start'), { ssr: false });
