/**
 * What a key may save in a `profile` document (Trevor, 2026-12-26). Who sees someone's flags,
 * pronouns, profile page, rating and Pro mark is a yes that counts because the person pressed it,
 * so a key never changes those, whatever it sends: they stay as the app left them.
 */
const OWN_YES = [
	'flags',
	'pronouns',
	'sharePronouns',
	'publicProfile',
	'shareRating',
	'showMark'
] as const;

/** The document the person's own choices are in. */
export const PLAYER_DOC = 'player';

const record = (raw: unknown): Record<string, unknown> | undefined =>
	typeof raw === 'object' && raw !== null && !Array.isArray(raw)
		? (raw as Record<string, unknown>)
		: undefined;

/**
 * The body to keep for the document `id`, or undefined when it can't be one. Devices go by the
 * `store` a body names, so it has to be the document's own.
 */
export function keyedProfileBody(id: string, sent: unknown, kept: unknown): unknown {
	const body = record(sent);
	if (body?.store !== id || body.item === undefined) return undefined;
	if (id !== PLAYER_DOC) return { store: id, item: body.item };
	const item = record(body.item);
	if (!item) return undefined;
	const own = record(record(kept)?.item) ?? {};
	const next = { ...item };
	for (const key of OWN_YES) {
		if (own[key] === undefined) delete next[key];
		else next[key] = own[key];
	}
	return { store: id, item: next };
}

const texts = (value: unknown): string[] => {
	if (typeof value === 'string') return [value];
	return value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
};

/**
 * What others can read in a `player` body that a key may write: its tag-line, details and links.
 * Each text is on its own, because the check of stopped words skips what looks like an id or an
 * address inside a list.
 */
export function profileWords(body: unknown): string[] {
	const { flavour, details, links } = record(record(body)?.item) ?? {};
	return texts([flavour, details, links]);
}
