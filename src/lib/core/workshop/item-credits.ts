/**
 * Who made each part of a Workshop item (plan M210, Trevor, 2026-12-26: "Credit every part, as
 * drawn"): the item as a whole, its logo and pictures, and the characters, sounds and pictures in
 * its file. The Workshop keeps them beside the item, not in its stored files, so a name someone
 * wants taken off leaves every version at once. The app writes a character's and a sound's into
 * the file as it downloads one (`withCredits`), so they show wherever the character or sound does.
 */
import {
	CREDIT_WORKS,
	creditsInFile,
	MAX_CREDIT_NAME,
	readCredits,
	type Credit,
	type CreditWork
} from '#lib/core/data/credits.ts';
import { omit } from '#lib/core/engine/reduce/shared.ts';
import { isObject } from '#lib/core/data/validate.ts';
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { plainText } from './plain-text.ts';
import { MAX_PICTURES } from './workshop-pictures.ts';

/** One part's credits. */
export interface PartCredits {
	/** Which part: `item`, or a group and the part's own id (`characters.seer`, `pictures.<hash>`). */
	place: string;
	/** The part's name (Seer); left out for the item. */
	name?: string;
	people: Credit[];
}

/** The item as a whole. */
export const WHOLE_ITEM = 'item';
/** Where a logo's or another picture's credits are, by its hash. */
export const picturePlace = (hash: string): string => `pictures.${hash}`;

/** What people may be credited with on each group's parts; one choice is never asked for. */
export const WORKS_ON = {
	item: ['design', 'rules', 'flavour', 'art', 'sounds', 'translation', 'testing', 'other'],
	pictures: ['art'],
	characters: ['art', 'rules', 'flavour', 'almanac', 'translation', 'other'],
	art: ['art'],
	layers: ['art'],
	clock: ['art'],
	dice: ['art'],
	sounds: ['sounds']
} as const satisfies Record<string, readonly CreditWork[]>;
export type CreditGroup = keyof typeof WORKS_ON;

/** The group a place is in; undefined when it names none. */
export function groupOf(place: string): CreditGroup | undefined {
	const group = place.split('.')[0];
	return Object.hasOwn(WORKS_ON, group) ? (group as CreditGroup) : undefined;
}

/** The most parts one item may credit. */
export const MAX_CREDITED_PARTS = 300;
/** The parts that aren't in its file: itself, its logo and its pictures. */
const MAX_OF_ITEM = MAX_PICTURES + 2;
/** The most room an item's credits may take, in characters of JSON. */
export const MAX_CREDITS_CHARS = 100_000;

const PLACE = /^(item|(pictures|characters|art|layers|clock|dice|sounds)\.[A-Za-z0-9_.-]{1,100})$/;

/** An item's credits as sent or stored, checked; undefined when any part is wrong. */
export function readItemCredits(value: unknown): PartCredits[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_CREDITED_PARTS) return undefined;
	const parts: PartCredits[] = [];
	const places = new Set<string>();
	for (const raw of value) {
		if (!isObject(raw) || typeof raw.place !== 'string' || !PLACE.test(raw.place)) return undefined;
		const name = raw.name === undefined ? '' : plainText(raw.name, MAX_CREDIT_NAME);
		const people = readCredits(raw.people);
		const works: readonly CreditWork[] = WORKS_ON[groupOf(raw.place) ?? 'item'];
		if (name === undefined || !people?.length || places.has(raw.place)) return undefined;
		if (!people.every(({ work }) => works.includes(work))) return undefined;
		places.add(raw.place);
		parts.push({ place: raw.place, ...(name ? { name } : {}), people });
	}
	return JSON.stringify(parts).length > MAX_CREDITS_CHARS ? undefined : parts;
}

/** A name as credits are matched by it, whoever typed it. */
export const foldName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** `credits` without anyone called `name`; a part nobody else is on goes too. */
export function withoutPerson(credits: readonly PartCredits[], name: string): PartCredits[] {
	const gone = foldName(name);
	return credits
		.map((part) => ({ ...part, people: part.people.filter((p) => foldName(p.name) !== gone) }))
		.filter(({ people }) => people.length > 0);
}

/** One part of an item's file that can be credited. */
export interface CreditablePart {
	place: string;
	/** Its name as the file gives it; a clock's pictures and an art pack's have none. */
	name?: string;
	/** Its picture, held in the file. */
	picture?: string;
	/** The character's entry, whose icon stands for it. */
	character?: Record<string, unknown>;
	/** The credits the file came with, from the item it was downloaded as. */
	people: Credit[];
}

type Entry = Record<string, unknown>;

/** Whether an entry is a character of the file's own, not an official one by id. */
const isOwnCharacter = (entry: unknown): entry is Entry & { id: string } =>
	isObject(entry) &&
	typeof entry.id === 'string' &&
	entry.id !== '_meta' &&
	typeof entry.ability === 'string';

/** `file` with `change` made to each character and sound that is its own, wherever they are. */
function changeEntries(file: unknown, change: (entry: Entry, place: string) => Entry): unknown {
	const own = (entry: unknown) =>
		isOwnCharacter(entry) ? change(entry, `characters.${entry.id}`) : entry;
	if (Array.isArray(file)) return file.map(own);
	if (!isObject(file)) return file;
	if (isOwnCharacter(file)) return own(file);
	const { characters, sounds } = file;
	return {
		...file,
		...(Array.isArray(characters) ? { characters: characters.map(own) } : {}),
		...(Array.isArray(sounds)
			? {
					sounds: sounds.map((sound: unknown) =>
						isObject(sound) && typeof sound.id === 'string'
							? change(sound, `sounds.${sound.id}`)
							: sound
					)
				}
			: {})
	};
}

/** The credits an entry of the file holds: a character's under `credit`, a sound's its own. */
function peopleIn(entry: Entry, place: string): Credit[] {
	if (groupOf(place) === 'characters') {
		return creditsInFile(isObject(entry.credit) ? entry.credit.people : undefined);
	}
	const people = creditsInFile(entry.people);
	if (people.length || typeof entry.credit !== 'string') return people;
	// A pack from before credits says who made a sound in one line.
	return creditsInFile([{ name: entry.credit, work: 'sounds' }]);
}

/** `entry` crediting `people`, in place of whoever it did. */
function crediting(entry: Entry, place: string, people: readonly Credit[]): Entry {
	const rest = omit(entry, 'credit', 'people');
	if (groupOf(place) === 'sounds') return people.length ? { ...rest, people } : rest;
	const said = isObject(entry.credit) ? omit(entry.credit, 'people') : {};
	const now = people.length ? { ...said, people } : said;
	return Object.keys(now).length ? { ...rest, credit: now } : rest;
}

/** A downloaded file with its item's credits on the characters and sounds they are for. */
export function withCredits(file: unknown, credits: readonly PartCredits[]): unknown {
	const at = new Map(credits.map(({ place, people }) => [place, people]));
	return changeEntries(file, (entry, place) => {
		const people = at.get(place);
		return people ? crediting(entry, place, people) : entry;
	});
}

/** The file as it is published: its credits go beside it. */
export const withoutCredits = (file: unknown): unknown =>
	changeEntries(file, (entry, place) => crediting(entry, place, []));

/** Whether a file holds credits that belong beside it, so they could never be taken off. */
export function holdsCredits(file: unknown): boolean {
	let holds = false;
	changeEntries(file, (entry, place) => {
		const at = groupOf(place) === 'characters' ? entry.credit : entry;
		holds ||= isObject(at) && at.people !== undefined;
		return entry;
	});
	return holds;
}

const isPicture = (value: unknown): value is string =>
	typeof value === 'string' && value.startsWith('data:image/');

/** Each picture in `value` by its place, a picture in an object of its own (a hand's) by the object's. */
function picturesIn(value: unknown, place: string): CreditablePart[] {
	if (isPicture(value)) return [{ place, picture: value, people: [] }];
	if (!isObject(value)) return [];
	return Object.entries(value).flatMap(([key, inner]) =>
		picturesIn(inner, key === 'picture' ? place : `${place}.${key}`)
	);
}

/** The parts of a `kind` file that someone may have made, in the order the file has them. */
export const creditableParts = (kind: SharedKind, file: unknown): CreditablePart[] =>
	partsOf(kind, file)
		.filter(({ place }) => PLACE.test(place))
		.slice(0, MAX_CREDITED_PARTS - MAX_OF_ITEM);

function partsOf(kind: SharedKind, file: unknown): CreditablePart[] {
	const parts: CreditablePart[] = [];
	if (kind === 'art-pack' && isObject(file) && isObject(file.pictures)) {
		for (const [id, pictures] of Object.entries(file.pictures)) {
			const [first] = picturesIn(pictures, `art.${id}`);
			if (first) parts.push({ ...first, place: `art.${id}` });
		}
		return parts;
	}
	if (kind === 'nomination-clock') return picturesIn(file, 'clock');
	if (kind === 'dice-set') return isObject(file) ? picturesIn(file.sides, 'dice') : [];
	if (kind === 'background' && isObject(file) && Array.isArray(file.layers)) {
		return file.layers.flatMap((layer: unknown, i): CreditablePart[] =>
			isObject(layer) && isPicture(layer.picture)
				? [
						{
							place: `layers.${i}`,
							...(typeof layer.name === 'string' ? { name: layer.name } : {}),
							picture: layer.picture,
							people: []
						}
					]
				: []
		);
	}
	changeEntries(file, (entry, place) => {
		parts.push({
			place,
			...(typeof entry.name === 'string' ? { name: entry.name } : {}),
			...(groupOf(place) === 'characters' ? { character: entry } : {}),
			people: peopleIn(entry, place)
		});
		return entry;
	});
	return parts;
}

/** Someone's part in one kind of work: the parts they did it on, none for the whole item. */
export interface Contributor {
	name: string;
	link?: string;
	details: string[];
	parts: PartCredits[];
}

/** An item's credits by what was done, in the order of `CREDIT_WORKS`, each person once. */
export function creditsByWork(
	credits: readonly PartCredits[]
): { work: CreditWork; people: Contributor[] }[] {
	return CREDIT_WORKS.flatMap((work) => {
		const people = new Map<string, Contributor>();
		for (const part of credits) {
			for (const credit of part.people) {
				if (credit.work !== work) continue;
				const key = foldName(credit.name);
				const person = people.get(key) ?? { name: credit.name, details: [], parts: [] };
				if (!person.link && credit.link) person.link = credit.link;
				if (credit.detail && !person.details.includes(credit.detail)) {
					person.details.push(credit.detail);
				}
				if (part.place !== WHOLE_ITEM && !person.parts.includes(part)) person.parts.push(part);
				people.set(key, person);
			}
		}
		return people.size ? [{ work, people: [...people.values()] }] : [];
	});
}

/** The name a request to take someone off names; undefined when it names nobody. */
export function readUncredit(body: unknown): string | undefined {
	return isObject(body) ? plainText(body.name, MAX_CREDIT_NAME) || undefined : undefined;
}
