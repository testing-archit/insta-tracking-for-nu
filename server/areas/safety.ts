// Server side of this area.
import type { Route } from '../route.ts';

export const routes: Route[] = [
];
/** Every five minutes. */
export function often() {}
/** Once a day, after 4am. */
export function nightly() {}
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() {}
/** Extra files for the "take a copy" download, by name. */
export const copies = (): Record<string, unknown> => ({});
