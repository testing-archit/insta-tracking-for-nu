import fs from 'node:fs';
import path from 'node:path';
import { DATA, HOST, PORT, ROOT } from './config.ts';
import { backup, db, getSetting, one, patchItem } from './db.ts';
import { newInvite, server } from './app.ts';
import { useTestToken } from './instagram.ts';
import * as jobs from './jobs.ts';
import { freshRates } from './money.ts';
import { remind, sortNew } from './more.ts';
import { check } from './social.ts';
import { daily } from './work.ts';

const command = process.argv[2];
if (command === 'new-invite') { console.log(newInvite()); process.exit(0); } // also the way back in after a forgotten passcode
if (command === 'backup') { console.log(backup()); process.exit(0); }

if (!getSetting('passcode') && !getSetting('invite')) { newInvite(); console.log(`Invite link written to ${path.join(DATA, 'invite.txt')}`); }
const seed = path.join(ROOT, 'seed.json');
if (!one("SELECT 1 FROM items WHERE id = 'kit'") && fs.existsSync(seed)) patchItem('kit', 'kit', JSON.parse(fs.readFileSync(seed, 'utf8')));

jobs.start();
const timer = setInterval(() => { daily(); check(); sortNew(); void remind().catch((e) => console.error('Reminders:', e)); void freshRates(); }, 5 * 60_000);
setTimeout(check, 3000).unref();
daily();
void useTestToken();
void freshRates();
server.listen(PORT, HOST, () => console.log(`Listening on ${HOST}:${PORT}`));
process.on('SIGTERM', () => { clearInterval(timer); jobs.stop(); server.close(() => { db.close(); process.exit(0); }); server.closeAllConnections(); });
