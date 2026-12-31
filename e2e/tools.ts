import type { BrowserContext, Locator, Page } from 'playwright-core';

/** What each area's browser checks get to work with. */
export interface Tools {
  p: Page; ctx: BrowserContext; dir: string; local: string; url: string;
  ok: (name: string, v: unknown) => void; shot: (name: string, full?: boolean) => Promise<unknown>; watch: (q: Page) => void;
  open: (route: string, q?: Page) => Promise<void>; field: (name: string | RegExp, q?: Page) => Locator; press: (name: string | RegExp) => Promise<void>;
  settle: () => Promise<void>; step: (n: 'Idea' | 'Film' | 'Edit' | 'Post' | 'Details') => Promise<void>; day: (n: number) => string; item: (id: string) => Promise<any>; items: (kind: string) => Promise<any[]>;
  posts: string[]; wrote: string[]; fresh: object[];
}
