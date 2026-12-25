/**
 * What a question about a ruling may not hold once it goes to people the Storyteller doesn't know
 * (plan M159, Trevor 2026-12-25), nor their answers to it: web addresses, and pictures the app
 * didn't come with. The server applies it (`worker/rulings/rulings.ts`), whatever the app sent.
 */
/** With `http` or `www`, with a path after it, or with an ending people use for links. */
const ADDRESS =
	/(?:https?:\/|www\.)\S+|\b[a-z\d-]+(?:\.[a-z\d-]+)*\.(?:[a-z]{2,}\/\S*|(?:com|net|org|io|gg|ly|app|dev|link|xyz|site|online|shop|me|co|tv|info|ru|uk|cc|chat)\b)/gi;
/** A picture, sound or anything else written into the text itself. */
const FILE = /\b(?:data|blob):[^\s"')]+/gi;
/** What names a file to load, wherever in a board it is. */
const LOADED =
	/^(?:script)?(?:images?|logo|background|almanac|icons?|pictures?|photos?|art|sounds?|soundPacks|font|url|src|href|link)$/i;
/** One of the app's own files by its path here, or by its name: nothing on another site. */
const OWN_FILE = /^\/?[\w-]+(?:\/[\w-]+)*(?:\.[a-z\d]+)?$/i;
/** An emoji or a plain name, as a player stat's icon is: nothing in it can lead to a site. */
const PLAIN = /^[^\\/.:]*$/;
/** `//site`, `scheme:/…` and the like, which a browser reads as an address. */
const PATH = /^\s*(?:[a-z][a-z\d+.-]*:)?[\\/]/i;

export const holdsAddress = (...texts: readonly string[]): boolean =>
	texts.some((text) => text.search(ADDRESS) >= 0);

function cleanText(text: string, loaded: boolean): string | undefined {
	if (loaded) return PLAIN.test(text) || OWN_FILE.test(text) ? text : undefined;
	if (!text) return text;
	if (PATH.test(text)) return undefined;
	if (text.search(FILE) < 0 && !holdsAddress(text)) return text;
	// A space each time, so what stood on either side never joins into another address.
	return text.replace(FILE, ' ').replace(ADDRESS, ' ').trim() || undefined;
}

function clean(value: unknown, loaded = false): unknown {
	if (typeof value === 'string') return cleanText(value, loaded);
	if (Array.isArray(value)) {
		return value.map((item) => clean(item, loaded)).filter((item) => item !== undefined);
	}
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(
		Object.entries(value)
			.map(([key, held]) => [key, clean(held, loaded || LOADED.test(key))])
			.filter(([, held]) => held !== undefined)
	);
}

function parsed(board: string): unknown {
	try {
		return JSON.parse(board);
	} catch {
		return undefined;
	}
}

/**
 * A question's board as people the Storyteller doesn't know get it: its own characters keep their
 * names and lose their pictures, drawn as any character without one. Undefined for one that isn't
 * a board.
 */
export function publicBoard(board: string): string | undefined {
	const read = parsed(board);
	return read === undefined ? undefined : JSON.stringify(clean(read));
}

/** The names and abilities of the characters a board's script made itself, for a report of it. */
export function ownCharacterWords(board: string): string[] {
	const found = new Set<string>();
	const look = (value: unknown): void => {
		if (typeof value !== 'object' || value === null) return;
		const { name, ability } = value as Record<string, unknown>;
		if (typeof name === 'string' && typeof ability === 'string') found.add(`${name}: ${ability}`);
		Object.values(value).forEach(look);
	};
	look(parsed(board));
	return [...found];
}
