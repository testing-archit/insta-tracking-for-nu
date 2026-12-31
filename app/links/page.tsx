import type { Metadata } from 'next';
import { Closed } from '../../src/public/KitView';
import { LinksView } from '../../src/public/LinksView';
import { publicLinks } from '../public-data';

export const revalidate = 3600;
export function generateMetadata(): Metadata { return { title: publicLinks()?.page.name || 'Links' }; }
export default function Links() { const x = publicLinks(); return x ? <main className="public"><LinksView k={x.page} day={x.day} art={(id) => `/api/links/art/${id}`} /></main> : <Closed />; }
