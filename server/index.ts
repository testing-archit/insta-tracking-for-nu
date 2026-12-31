import fs from 'node:fs';
import path from 'node:path';
import { HOST, PORT, ROOT } from './config.ts';
import { often } from './areas/index.ts';
import { letterNames } from './areas/stage.ts';
import { backup, db, one, patchItem } from './db.ts';
import { server } from './app.ts';
import { useTestToken } from './instagram.ts';
import * as jobs from './jobs.ts';
import { freshRates } from './money.ts';
import { remind, sortNew } from './more.ts';
import { addFirstAdmins, linkFor } from './people.ts';
import { freshen, prepare, upgrade } from './pages.ts';
import { check } from './social.ts';
import { daily } from './work.ts';

const command = process.argv[2];
if (command === 'link') { try { console.log(linkFor(process.argv[3] ?? '')); } catch (e) { console.error((e as Error).message); process.exit(1); } process.exit(0); } // for when no admin can sign in
if (command === 'letters') { console.log(letterNames().join('\n') || 'No letters. Put them in the letters folder inside the data folder.'); process.exit(0); }
if (command === 'backup') { console.log(backup()); process.exit(0); }

// Opens a locked backup or recording: node server/index.ts unlock file.avnibackup out.db  (BACKUP_PASSPHRASE has to be set)
if (command === 'unlock') { try { await (await import('./areas/safety-box.ts')).unlock(process.argv[3], process.argv[4], process.env.BACKUP_PASSPHRASE ?? ''); console.log(`Opened into ${process.argv[4]}`); process.exit(0); } catch (e) { console.error((e as Error).message); process.exit(1); } }

addFirstAdmins();
const seed = path.join(ROOT, 'seed.json');
if (!one("SELECT 1 FROM items WHERE id = 'kit'") && fs.existsSync(seed)) patchItem('kit', 'kit', JSON.parse(fs.readFileSync(seed, 'utf8')));

jobs.start();
const timer = setInterval(() => { daily(); check(); sortNew(); void remind().catch((e) => console.error('Reminders:', e)); void freshRates(); often(); void freshen(server).catch((e) => console.error('Public pages:', e)); }, 5 * 60_000);
setTimeout(check, 3000).unref();
daily();
void useTestToken();
void freshRates();
await prepare(); upgrade(server);
server.listen(PORT, HOST, () => { console.log(`Listening on ${HOST}:${PORT}`); void freshen(server).catch((e) => console.error('Public pages:', e)); });
process.on('SIGTERM', () => { clearInterval(timer); jobs.stop(); server.close(() => { db.close(); process.exit(0); }); server.closeAllConnections(); });
