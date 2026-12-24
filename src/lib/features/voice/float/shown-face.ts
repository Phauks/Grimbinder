/**
 * Whose face the small call window shows (Trevor's pick, 2026-12-24, "A: Whoever is talking"):
 * whoever talks, and whoever talked last while nobody does.
 */

/** How long someone must go on talking to take the window over: longer than a cough or a "yes". */
export const TAKE_OVER_MS = 800;

/** Who should be shown, and whether they take over only if they go on talking. */
export interface NextShown {
	id: string | undefined;
	wait: boolean;
}

/**
 * Who comes after `shown`, of the people in the call (`here`, in the order faces show) and those
 * of them talking now. Someone who goes on talking keeps the window, however many join in.
 */
export function nextShown(
	shown: string | undefined,
	here: readonly string[],
	speaking: readonly string[]
): NextShown {
	const still = shown !== undefined && here.includes(shown);
	if (still && speaking.includes(shown)) return { id: shown, wait: false };
	const talking = here.find((id) => speaking.includes(id));
	if (talking !== undefined) return { id: talking, wait: still };
	return { id: still ? shown : here[0], wait: false };
}
