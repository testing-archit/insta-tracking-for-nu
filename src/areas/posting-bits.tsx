// The panel frame, without pulling in the whole Pulse screen.
import type { ReactNode } from 'react';
export { n0 } from '../charts';
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => <section className="panel"><header><h2>{title}</h2></header>{children}</section>;
