// Screens and pieces for this area. The screens themselves are in the stage-*.tsx files.
import type { ReactNode } from 'react';
import { Gigs, TechSheet } from './stage-gigs';
import { PublicLinkPage } from './stage-own';
import { Permissions, Releases, SplitSheet, SplitsPage } from './stage-releases';

export { FirstsPage, LetterWaiting, LinkPageScreen, OldLetters } from './stage-own';
export { SongPermissions } from './stage-releases';
/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = { '/links': PublicLinkPage };
/** The parts of Music that live here, or null when the address belongs to another. */
export function stagePage(route: string[], tabs: (at: string) => ReactNode): ReactNode {
  switch (route[1]) {
    case 'releases': return <Releases tabs={tabs('releases')} />;
    case 'splits': return <SplitsPage tabs={tabs('releases')} />;
    case 'split': return <SplitSheet id={route[2]} />;
    case 'permissions': return <Permissions tabs={tabs('releases')} />;
    case 'gigs': return <Gigs tabs={tabs('gigs')} />;
    case 'tech': return <TechSheet gigId={route[2]} tabs={tabs('gigs')} />;
    default: return null;
  }
}
