import type { Metadata } from 'next';
import { Closed, KitView } from '../../src/public/KitView';
import { Enquiry, Seen } from '../../src/public/kit-client';
import { publicKit } from '../public-data';

// Kept ready-made and made again when she changes it (server/pages.ts), or after an hour at most.
export const revalidate = 3600;
export function generateMetadata(): Metadata { const k = publicKit(); return { title: k ? `${k.name}, media kit` : 'Media kit' }; }
export default function Kit() { const k = publicKit(); return k ? <main className="public"><KitView k={k} />{k.form && <Enquiry k="" c="" name={k.name} />}<Seen /></main> : <Closed />; }
