/**
 * A game to finish in the Game designer, from the pictures of a Tabletop Simulator table once the
 * person has sorted them (`table-file.ts`): two sides, the characters, their reminder tokens and
 * the table's own notes. The table never says how a side wins, how many of each are dealt or who
 * wakes when, so none of that is guessed: the designer asks for it.
 */
import { freeId } from '#lib/core/modes/game-contents.ts';
import { GAME_MODE_REVISION } from '#lib/core/modes/guide-fields.ts';
import type { TableFile, TablePicture } from './table-file.ts';

/** What a game's description may hold when it is shared (core/workshop's `MAX_ABOUT`). */
const ABOUT = 2000;

const TERMS = {
	host: 'Storyteller',
	elimination: 'Elimination',
	role: 'Character',
	board: 'Board'
};
const SIDES = [
	{ id: 'good', name: 'Good' },
	{ id: 'evil', name: 'Evil' }
] as const;

export const tablePictures = (table: TableFile): TablePicture[] =>
	table.groups.flatMap((group) => group.pictures);

/** Whether something has to be filled in for it to come over as it should. */
export function isUnfinished(picture: TablePicture, characters: ReadonlySet<string>): boolean {
	if (picture.use === 'out') return false;
	if (!picture.name.trim()) return true;
	return picture.use === 'reminder' && !(picture.of && characters.has(picture.of));
}

/** The keys of the pictures brought in as characters. */
export const characterKeys = (pictures: readonly TablePicture[]): Set<string> =>
	new Set(pictures.flatMap((p) => (p.use === 'character' ? [p.key] : [])));

/** The notes that fit in a game's description, whole and in order. */
function aboutFrom(notes: TableFile['notes']): string {
	let about = '';
	for (const { title, body } of notes) {
		const next = [about, title, body].filter(Boolean).join('\n\n');
		if (next.length > ABOUT) break;
		about = next;
	}
	return about;
}

/**
 * The game's file. `images`: each character's own picture, by the key of its table picture.
 * `taken`: the ids other games go by. A character with no name is given a number, and a reminder
 * with no name or character is left out.
 */
export function gameFromTable(
	table: TableFile,
	images: ReadonlyMap<string, string>,
	{ taken, unnamed }: { taken: Iterable<string>; unnamed: (n: number) => string }
): Record<string, unknown> {
	const all = tablePictures(table);
	const ids = new Set<string>();
	const reminders = Map.groupBy(
		all.filter((p) => p.use === 'reminder' && p.of && p.name.trim()),
		(p) => p.of!
	);
	const characters = all
		.filter((p) => p.use === 'character')
		.map((picture, i) => {
			const name = picture.name.trim() || unnamed(i + 1);
			const id = freeId(name, ids);
			ids.add(id);
			const image = images.get(picture.key);
			const tokens = (reminders.get(picture.key) ?? []).flatMap((token) =>
				Array.from({ length: Math.min(token.copies, 20) }, () => token.name.trim())
			);
			return {
				id,
				name,
				team: picture.side,
				ability: picture.words.trim(),
				...(image && { image }),
				...(tokens.length && { reminders: tokens }),
				...(picture.copies > 1 && { special: [{ type: 'selection', name: 'bag-duplicate' }] })
			};
		});
	const about = aboutFrom(table.notes);
	return {
		revision: GAME_MODE_REVISION,
		kind: 'game',
		id: freeId(table.name, taken),
		name: table.name,
		version: 1,
		sources: [],
		...(images.size && { imported: true }),
		...(about && { about }),
		setup: {},
		game: {
			terms: TERMS,
			types: SIDES.map(({ id, name }) => ({ id, one: name, many: name, alignment: id })),
			alignments: SIDES.map(({ id, name }) => ({ id, name, informed: false, win: [] }))
		},
		characters
	};
}
