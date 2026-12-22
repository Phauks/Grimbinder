/**
 * Closes retired tracks across independent SFU sessions concurrently.
 *
 * A session's tracks are always closed in one request, preserving per-session ordering. Different
 * sessions have independent WebRTC state and can be reconciled in parallel. Failed or ambiguous
 * requests retain their mids for an idempotent retry.
 */
export async function closeRetiredSessions(
	retiring: Record<string, string[]>,
	close: (sessionId: string, mids: string[]) => Promise<{ failed: string[] }>,
	onError: (sessionId: string, error: unknown) => void = () => undefined
): Promise<{ retiring: Record<string, string[]>; failed: boolean }> {
	const outcomes = await Promise.all(
		Object.entries(retiring).map(async ([sessionId, mids]) => {
			if (!mids.length) return { sessionId, unresolved: [] as string[] };
			try {
				const result = await close(sessionId, mids);
				return { sessionId, unresolved: result.failed };
			} catch (error) {
				onError(sessionId, error);
				// A request may have reached the SFU even if its response was lost.
				return { sessionId, unresolved: mids };
			}
		})
	);
	const remaining: Record<string, string[]> = {};
	for (const { sessionId, unresolved } of outcomes) {
		if (unresolved.length) remaining[sessionId] = unresolved;
	}
	return { retiring: remaining, failed: Object.keys(remaining).length > 0 };
}
