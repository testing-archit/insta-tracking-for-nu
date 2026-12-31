import { revalidatePath } from 'next/cache';
/** Called only by our own server, with a key made fresh each time it starts. */
export function POST(req: Request) {
  if (!globalThis.avniPublic || req.headers.get('x-remake') !== globalThis.avniPublic.key) return new Response(null, { status: 404 });
  revalidatePath('/kit'); revalidatePath('/links'); return new Response(null, { status: 204 });
}
