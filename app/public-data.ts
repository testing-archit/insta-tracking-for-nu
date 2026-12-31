import type { PublicLinks } from '../shared/areas/stage';
import type { ShownKit } from '../src/public/KitView';

/** Set by server/pages.ts, which holds the database. While the app is being built there is no data, so pages start out closed. */
declare global { var avniPublic: { kit: () => ShownKit | null; links: () => { page: PublicLinks; day: string } | null; key: string } | undefined }
export const publicKit = () => globalThis.avniPublic?.kit() ?? null;
export const publicLinks = () => globalThis.avniPublic?.links() ?? null;
