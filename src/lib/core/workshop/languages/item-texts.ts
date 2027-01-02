/**
 * The words in a Workshop item that a translation covers (Trevor, 2026-12-23: "multiple
 * descriptions/ability text in various languages"): its name and description, then the text in
 * its file that people read, each at a place of its own. Ids and rules are never among them, and
 * a translation never changes the file: rules name a reminder by its label, so the label stays as
 * its author wrote it and only what is shown is translated.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';

/** One text of an item. */
export interface ItemText {
	/** Where it is: `empath.ability`, `empath.reminders.0`, or `name` and `about`. */
	place: string;
	/** Which part of the item it is in, by the part's own place (`characters.empath`). */
	part: string;
	/** The part's name as the file gives it (Empath); left out for the item itself. */
	partName?: string;
	/** What it is: the last key of its place (`ability`), a list's own key for one of a list. */
	field: string;
	/** Its number in a list with more than one, from 1. */
	number?: number;
	text: string;
}

/** A character entry's words, in the order its form asks for them. */
const CHARACTER = [
	'name',
	'ability',
	'firstNightReminder',
	'otherNightReminder',
	'reminders[]',
	'remindersGlobal[]',
	'flavor'
];
const CHARACTERS = CHARACTER.map((field) => `characters[].${field}`);
const CARDS = ['text', 'asks.value.options[]'];

/** A game's own words, in the parts a game or a game mode writes (`core/data/ruleset/parts/`). */
const GAME = [
	'terms.*',
	'types[].one',
	'types[].many',
	'types[].called',
	'types[].line',
	'types[].ability',
	'types[].about',
	'alignments[].name',
	'alignments[].winLine',
	'rounds.phases[].name',
	'rounds.phases[].first',
	'rounds.nightOrder.*',
	'election.words.*',
	'election.policies.cards[].name',
	'election.quests.cards[].name',
	'word.master.*',
	'answers.guesser.*',
	'questions.answerer.*',
	'night.dice.takes',
	'night.dice.followers.*',
	'places[].name',
	'places[].roles[]',
	'rulebook[].term',
	'rulebook[].text'
].map((path) => `game.${path}`);

/**
 * Where each kind's file has words, besides the item's own name and description: a key, `[]` for
 * each entry of a list (known by its id, else its number) and `*` for each value of an object.
 */
const PATHS: Readonly<Record<SharedKind, readonly string[]>> = {
	game: [
		...GAME,
		...CHARACTERS,
		'scripts[].name',
		...CARDS.map((path) => `infoTokens[].${path}`),
		'modesAndRules[].name',
		'modesAndRules[].about'
	],
	'game-mode': GAME,
	'special-rule': [],
	script: ['[].description', '[].bootlegger[]', ...CHARACTER.map((path) => `[].${path}`)],
	character: CHARACTER,
	collection: CHARACTERS,
	// The names in it are other items', each translated on its own page.
	bundle: [],
	'art-pack': [],
	background: [],
	'sound-pack': ['sounds[].name'],
	'data-pack': [],
	achievements: ['achievements[].name', 'achievements[].about'],
	laurel: [],
	'laurel-motion': [],
	'info-tokens': CARDS.map((path) => `cards[].${path}`),
	theme: [],
	'nomination-clock': [],
	'dice-set': [],
	connector: [],
	converter: []
};

/** A part's name, from whichever of these its entry has. */
const NAMES = ['name', 'one', 'term', 'text'] as const;

/** One text of a file, with the way to it: its keys, a list's entries by their number. */
export interface FileText extends ItemText {
	path: (string | number)[];
}

interface Found {
	keys: string[];
	path: (string | number)[];
	/** How many of `keys` name the part the text is in. */
	part: number;
	partName?: string;
	number?: number;
	value: unknown;
}

function nameOf(entry: Record<string, unknown>): string | undefined {
	for (const key of NAMES) {
		const name = entry[key];
		if (typeof name === 'string' && name.trim()) return name;
	}
	return typeof entry.id === 'string' ? entry.id : undefined;
}

/** Every value `path` finds under `at`. */
function find(at: Found, path: readonly string[]): Found[] {
	const [step, ...rest] = path;
	if (step === undefined) return [at];
	const { value } = at;
	if (step === '[]') {
		if (!Array.isArray(value)) return [];
		return value.flatMap((entry: unknown, index) => {
			const own = isObject(entry) && typeof entry.id === 'string' ? entry.id : String(index);
			const next: Found = {
				...at,
				keys: [...at.keys, own],
				path: [...at.path, index],
				value: entry
			};
			// An entry with fields of its own is a part; one of a list of texts is a number of it.
			if (isObject(entry)) {
				next.part = next.keys.length;
				next.partName = nameOf(entry);
			} else if (value.length > 1) {
				next.number = index + 1;
			}
			return find(next, rest);
		});
	}
	if (!isObject(value)) return [];
	const keys = step === '*' ? Object.keys(value) : Object.hasOwn(value, step) ? [step] : [];
	return keys.flatMap((key) =>
		find({ ...at, keys: [...at.keys, key], path: [...at.path, key], value: value[key] }, rest)
	);
}

const steps = (path: string): string[] =>
	path
		.replaceAll('[]', '.[]')
		.split('.')
		.filter((step) => step !== '');

/** The words of a `kind` file, part by part in the order its parts come. */
export function fileTexts(kind: SharedKind, file: unknown): FileText[] {
	const texts = PATHS[kind].flatMap((path) => {
		const at = steps(path);
		return find({ keys: [], path: [], part: 0, value: file }, at).flatMap((found): FileText[] => {
			const { keys, path: way, part, partName, number, value } = found;
			// A script's own name is the item's.
			if (typeof value !== 'string' || !value.trim() || keys.join('.') === '_meta.name') return [];
			const listed = at.at(-1) === '[]';
			return [
				{
					place: keys.join('.'),
					// Words in no entry of a list belong to the group they are in (a game's terms).
					part: keys.slice(0, part || (listed ? -2 : -1)).join('.'),
					...(part && keys[part - 1] !== '_meta' ? { partName } : {}),
					field: keys.at(listed ? -2 : -1) as string,
					...(number === undefined ? {} : { number }),
					text: value,
					path: way
				}
			];
		});
	});
	return byPart(texts);
}

/**
 * The texts part by part, in the order the parts come. The entries of a list that have one text
 * each (a pack's sounds, a set's cards) are one part together, not a part each.
 */
function byPart(texts: readonly FileText[]): FileText[] {
	const listOf = (part: string) => part.split('.').slice(0, -1).join('.');
	const counts = new Map<string, number>();
	for (const { part } of texts) counts.set(part, (counts.get(part) ?? 0) + 1);
	const several = new Set(
		texts.filter(({ part }) => (counts.get(part) ?? 0) > 1).map(({ part }) => listOf(part))
	);
	const joined = texts.map((text): FileText => {
		if (!text.partName || several.has(listOf(text.part))) return text;
		const one = { ...text, part: listOf(text.part) };
		delete one.partName;
		return one;
	});
	const parts = [...new Set(joined.map(({ part }) => part))];
	return parts.flatMap((part) => joined.filter((text) => text.part === part));
}

/** Every text of an item a translation covers: its name and description, then its file's. */
export function itemTexts(
	kind: SharedKind,
	{ name, about, file }: { name: string; about: string; file: unknown }
): ItemText[] {
	const own = [
		{ field: 'name', text: name },
		{ field: 'about', text: about }
	]
		.filter(({ text }) => text.trim())
		.map(({ field, text }) => ({ place: field, part: '', field, text }));
	const inFile = fileTexts(kind, file)
		.map((text): ItemText => {
			const found: Partial<FileText> & ItemText = { ...text, place: `file.${text.place}` };
			delete found.path;
			return found;
		})
		// A character published alone under its own name is translated once (`translationOf`).
		.filter((text) => !own.some((o) => text.place === `file.${o.place}` && text.text === o.text));
	return [...own, ...inFile];
}
