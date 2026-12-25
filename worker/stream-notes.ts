/**
 * What the recordings' bucket keeps of a stream for 30 days (its lifecycle rule for `stream/`):
 * each yes and agreement, and which room an account is streamed in, so that deleting the account
 * reaches a game still going (account/delete.ts). The room notes each file in its own storage and
 * copies it to the bucket behind that, again later when it fails: someone's no never waits for
 * the bucket (GDPR review, 2026-12-24).
 */
import { streamedKey } from '../src/lib/core/stream/stream-files.ts';

export interface StreamNotesHost {
	ctx: DurableObjectState;
	env: { RECORDINGS?: R2Bucket };
}

/** Files the bucket doesn't have yet, by path. */
const OWED_KEY = 'voice-stream-owed';
type Owed = Record<string, { text: string; room?: string }>;

/** How long to wait before each further try, after one that failed. */
const TRY_AGAIN_MS = [10_000, 60_000, 300_000];

const load = async (ctx: DurableObjectState): Promise<Owed> =>
	(await ctx.storage.get<Owed>(OWED_KEY)) ?? {};

/** Notes a file for the bucket, in place of an older one at `path`, and starts copying it. */
async function owe(host: StreamNotesHost, path: string, file: Owed[string]): Promise<void> {
	if (!host.env.RECORDINGS) return;
	await host.ctx.storage.put(OWED_KEY, { ...(await load(host.ctx)), [path]: file });
	copyNotes(host);
}

/** The bucket has `path` as `text` now, or no longer needs it. */
async function settle(ctx: DurableObjectState, path: string, text?: string): Promise<void> {
	const { [path]: file, ...rest } = await load(ctx);
	if (!file || (text !== undefined && file.text !== text)) return;
	if (Object.keys(rest).length) await ctx.storage.put(OWED_KEY, rest);
	else await ctx.storage.delete(OWED_KEY);
}

/** Copies what is owed, in order; `true` when the bucket has it all. */
async function copy({ ctx, env }: StreamNotesHost): Promise<boolean> {
	let all = true;
	for (const [path, { text, room }] of Object.entries(await load(ctx)))
		try {
			await env.RECORDINGS?.put(path, text, {
				httpMetadata: { contentType: 'application/json' },
				...(room && { customMetadata: { room } })
			});
			await settle(ctx, path, text);
		} catch (error) {
			all = false;
			console.error('stream notes', String(error));
		}
	return all;
}

/** Each room's copying: one at a time, so an older file never lands on a newer one. */
const copying = new WeakMap<DurableObjectState, Promise<void>>();

/** Copies what is owed to the bucket, in the background. */
export function copyNotes(host: StreamNotesHost, tried = 0): void {
	const { ctx } = host;
	const run = (copying.get(ctx) ?? Promise.resolve()).then(async () => {
		if (await copy(host)) return;
		if (tried < TRY_AGAIN_MS.length)
			setTimeout(() => copyNotes(host, tried + 1), TRY_AGAIN_MS[tried]);
	});
	copying.set(ctx, run);
	ctx.waitUntil(run);
}

/** The room is closing: what is owed gets its last try before the room forgets it. */
export async function streamGone(host: StreamNotesHost): Promise<void> {
	await copying.get(host.ctx);
	await copy(host);
}

/** Everyone's yes and agreement so far, as the file `id`. */
export const noteConsents = (host: StreamNotesHost, id: string, kept: object): Promise<void> =>
	owe(host, `stream/${id}/consents.json`, { text: JSON.stringify(kept) });

/** This room may stream `account`, or its stream. */
export function noteStreamed(host: StreamNotesHost, account: string): Promise<void> {
	const room = host.ctx.id.toString();
	return owe(host, streamedKey(account, room), { text: '{}', room });
}

/** `account` is deleted: nothing of it is copied any more. */
export const forgetStreamed = ({ ctx }: StreamNotesHost, account: string): Promise<void> =>
	settle(ctx, streamedKey(account, ctx.id.toString()));
