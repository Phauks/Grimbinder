/**
 * The word over a player's seat that says they support the app or have Pro, or that a code gave them
 * (core/sync/room-marks.ts): asked of the account signed in on their device, so no device can
 * give itself one.
 */
import type { MarkAsked, PlanMark } from '../src/lib/core/profile/plan-mark.ts';
import { marksAsked, withMarks } from '../src/lib/core/sync/room-marks.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { markAsked } from './payments/plan-mark.ts';
import { socketAccount } from './room-accounts.ts';
import type { LiveRoom } from './room-live.ts';
import { roomUrl } from './room-pro.ts';
import type { Attachment } from './room-sockets.ts';

/** How long an account's answer is good for, so a busy room doesn't ask at every message. */
const ASK_AGAIN_MS = 5 * 60 * 1000;

type Answer = { mark: PlanMark | undefined; at: number };
const answers = new WeakMap<DurableObjectState, Map<string, Answer>>();
/** One look at a time per room, each at who is there when it runs. */
const looks = new WeakMap<DurableObjectState, Promise<void>>();

/** The account on each connected device of the people playing; undefined when signed out. */
function connected(ctx: DurableObjectState): Map<string, string | undefined> {
	const accounts = new Map<string, string | undefined>();
	for (const ws of ctx.getWebSockets()) {
		if (ws.readyState !== WebSocket.OPEN) continue;
		const who = ws.deserializeAttachment() as Attachment | null;
		const id =
			who?.role === 'host' ? STORYTELLER : who?.role === 'player' ? who.memberId : undefined;
		if (id && !accounts.get(id)) accounts.set(id, socketAccount(ctx, ws));
	}
	return accounts;
}

async function look(live: LiveRoom): Promise<void> {
	const { ctx, env } = live;
	const room = await live.load();
	const asking = room ? marksAsked(room) : new Map<string, MarkAsked>();
	if (!asking.size) return;
	const accounts = connected(ctx);
	const known = answers.get(ctx) ?? new Map<string, Answer>();
	answers.set(ctx, known);
	const url = await roomUrl(ctx);
	const marks = new Map<string, PlanMark | undefined>();
	await Promise.all(
		[...asking].map(async ([id, asked]) => {
			// Someone who is away keeps what they had until they are back.
			if (!accounts.has(id)) return;
			const account = accounts.get(id);
			if (!account) return void marks.set(id, undefined);
			const key = `${account} ${asked}`;
			const before = known.get(key);
			const now = Date.now();
			if (before && now - before.at < ASK_AGAIN_MS) return void marks.set(id, before.mark);
			try {
				const mark = await markAsked(env, url, account, asked);
				known.set(key, { mark, at: now });
				marks.set(id, mark);
			} catch (error) {
				// Its account didn't answer: as it was, and asked again next time.
				console.error('room marks', String(error));
			}
		})
	);
	// Read again: the room may have changed while the accounts answered.
	const now = await live.load();
	const next = now && withMarks(now, marks);
	if (next && next !== now) await live.save(next);
}

/** Brings the marks in line with who asks for one and what their accounts say. */
export function followMarks(live: LiveRoom): Promise<void> {
	const next = (looks.get(live.ctx) ?? Promise.resolve())
		.then(() => look(live))
		.catch((error: unknown) => console.error('room marks', String(error)));
	looks.set(live.ctx, next);
	return next;
}
