/**
 * Runs `run` once the browser has nothing else to do, or after `within` ms at the latest
 * (Safari has no idle callback, so there it waits `fallback`). For code that is needed later but
 * must not slow the screen opening. Returns a function that calls it off.
 */
export function whenIdle(
	run: () => void,
	{ within, fallback }: { within: number; fallback: number }
): () => void {
	if ('requestIdleCallback' in window) {
		const id = requestIdleCallback(() => run(), { timeout: within });
		return () => cancelIdleCallback(id);
	}
	const id = setTimeout(run, fallback);
	return () => clearTimeout(id);
}
