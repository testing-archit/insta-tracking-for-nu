import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'phone';
/** Give this part the stand-in Instagram and an https address. */
export const online = false;
/** Pages for the layout tour. */
export const pages: string[] = [];
export async function checks({ ok, open }: Tools) {
  await open('home'); ok('home opens', true);
}
