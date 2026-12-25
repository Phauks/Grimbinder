/**
 * One step at a time per room: each SFU session must finish one offer and answer before the next
 * change (developers.cloudflare.com/realtime/sfu/api/), so the call (room-voice.ts) and a page
 * it is streamed through (room-stream.ts) share one queue.
 */

type Queue = WeakMap<DurableObjectState, Promise<void>>;

/** The call's own steps. */
const calls: Queue = new WeakMap();

export function serial(
	ctx: DurableObjectState,
	step: () => Promise<void>,
	on: Queue = calls
): Promise<void> {
	const next = (on.get(ctx) ?? Promise.resolve()).then(step, step);
	on.set(
		ctx,
		next.catch(() => {})
	);
	return next;
}
