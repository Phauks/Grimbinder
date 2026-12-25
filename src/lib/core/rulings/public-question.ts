/**
 * What a question about a ruling may not hold once it goes to people the Storyteller doesn't know
 * (plan M159, Trevor 2026-12-25), nor their answers to it: web addresses, and pictures the app
 * didn't come with. The server applies it (`worker/rulings/rulings.ts`), whatever the app sent.
 */
const ADDRESS =
	/(?:https?:\/\/|www\.)\S+|\b[a-z\d-]+\.(?:com|net|org|io|gg|ly|app|dev|link|xyz|site|online|shop)\b(?:\/\S*)?/gi;
/** A picture, sound or anything else written into the text itself. */
const FILE = /\b(?:data|blob):[^\s"')]+/gi;

export const holdsAddress = (...texts: readonly string[]): boolean =>
	texts.some((text) => text.search(ADDRESS) >= 0);

function clean(value: unknown): unknown {
	if (typeof value === 'string') {
		return value.replace(FILE, '').replace(ADDRESS, '') || (value ? undefined : value);
	}
	if (Array.isArray(value)) return value.map(clean).filter((item) => item !== undefined);
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(
		Object.entries(value)
			.map(([key, held]) => [key, clean(held)])
			.filter(([, held]) => held !== undefined)
	);
}

/**
 * A question's board as people the Storyteller doesn't know get it: its own characters keep their
 * names and lose their pictures, drawn as any character without one. Undefined for one that isn't
 * a board.
 */
export function publicBoard(board: string): string | undefined {
	try {
		return JSON.stringify(clean(JSON.parse(board)));
	} catch {
		return undefined;
	}
}
