/**
 * Ids that write themselves on the Game designer: a file's from its name, and a side's, type's or
 * rulebook term's from its own, so nobody has to think of one. An id stops following its name once
 * it was typed by hand or something else goes by it.
 */
import { freeId } from './game-contents.ts';

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Whether `id` is what `name` would have been given, or none yet. */
export function idFollows(id: string, name: string): boolean {
	const base = freeId(name, []);
	return id === '' || (id.startsWith(base) && /^(-\d+)?$/.test(id.slice(base.length)));
}

/** The id for something renamed to `name`; empty while it has no name. */
export const idFor = (name: string, taken: Iterable<string>): string =>
	name.trim() ? freeId(name, taken) : '';

/** The setting each list's ids come from. */
const ID_FROM: Readonly<Record<string, string>> = {
	alignments: 'name',
	types: 'one',
	rulebook: 'term'
};

/** The parts whose entries have an id. */
export const ID_PARTS: readonly string[] = Object.keys(ID_FROM);

/** Whether a part's entries have ids that write themselves, so its card leaves them out. */
export const writesIds = (part: string): boolean => part in ID_FROM;

/**
 * Whether a missing id is only a missing name: the file's own (`id`) or an entry's
 * (`game.types[0].id`), which would write itself.
 */
export function waitsForName(file: unknown, path: string): boolean {
	const [, part, at] = /^(?:game\.(\w+)\[(\d+)\]\.)?id$/.exec(path) ?? [];
	if (path !== 'id' && !(part && writesIds(part))) return false;
	const game = isObject(file) && isObject(file.game) ? file.game : {};
	const list = part ? game[part] : undefined;
	const entry = part ? (Array.isArray(list) ? list[Number(at)] : undefined) : file;
	return isObject(entry) && !text(entry.id) && !text(entry[part ? ID_FROM[part] : 'name']).trim();
}

/**
 * One entry of a list part with a setting changed, its id following its name while nothing else in
 * the file goes by it.
 */
export function entryWith(
	file: unknown,
	part: string,
	entries: readonly unknown[],
	at: number,
	next: Readonly<Record<string, unknown>>
): Record<string, unknown> {
	const from = ID_FROM[part];
	const was = isObject(entries[at]) ? entries[at] : {};
	if (!from || next[from] === was[from] || next.id !== was.id) return { ...next };
	const id = text(was.id);
	const named = id ? JSON.stringify(file).split(JSON.stringify(id)).length - 1 : 0;
	if (!idFollows(id, text(was[from])) || named > 1) return { ...next };
	const taken = entries.flatMap((e, i) => (i !== at && isObject(e) ? [text(e.id)] : []));
	const rest = Object.entries(next).filter(([key]) => key !== 'id');
	const made = idFor(text(next[from]), taken);
	return Object.fromEntries(made ? [['id', made], ...rest] : rest);
}
