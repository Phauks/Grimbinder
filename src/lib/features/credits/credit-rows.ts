/** The rows of the Credits window: the item, its pictures and the parts of its file (plan M210). */
import { parseCharacter } from '#lib/core/data/parse.ts';
import type { Credit } from '#lib/core/data/credits.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	creditableParts,
	groupOf,
	picturePlace,
	WHOLE_ITEM,
	type CreditablePart,
	type PartCredits
} from '#lib/core/workshop/item-credits.ts';
import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { FALLBACK_ICON_URL, iconUrl } from '#lib/features/characters/icon-url.ts';
import type { ChosenPictures } from '#lib/features/workshop/item-pictures.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The headings the rows are under. */
export const ROW_GROUPS = ['item', 'pictures', 'characters', 'sounds'] as const;
export type RowGroup = (typeof ROW_GROUPS)[number];

export interface CreditRow {
	place: string;
	group: RowGroup;
	name: string;
	/** Its picture; none for the item and for a sound. */
	picture?: string;
	people: Credit[];
}

const GROUP_OF: Record<NonNullable<ReturnType<typeof groupOf>>, RowGroup> = {
	item: 'item',
	pictures: 'pictures',
	layers: 'pictures',
	clock: 'pictures',
	dice: 'pictures',
	characters: 'characters',
	art: 'characters',
	sounds: 'sounds'
};

/** A clock's own pictures, by where the file has them. */
const CLOCK_PARTS: Readonly<Record<string, PlainMessageKey>> = {
	face: 'nomination-clock.face',
	hand: 'nomination-clock.hand',
	behind: 'nomination-clock.behind',
	plate: 'nomination-clock.plate',
	'enough.face': 'nomination-clock.enough',
	'marks.raised': 'nomination-clock.mark.raised',
	'marks.counted': 'nomination-clock.mark.counted',
	'marks.nominator': 'nomination-clock.mark.nominator',
	'marks.nominated': 'nomination-clock.mark.nominated',
	'scene.none': 'nomination-clock.stage.none',
	'scene.third': 'nomination-clock.stage.third',
	'scene.twoThirds': 'nomination-clock.stage.twoThirds',
	'scene.enough': 'nomination-clock.stage.enough'
};

/** Side 1 of 6, for a die's picture, whose place is `dice.6.0`. */
function sideName(place: string): string | undefined {
	if (groupOf(place) !== 'dice') return undefined;
	const [, count, side] = place.split('.');
	return t('dice-sets.side', { n: Number(side) + 1, count });
}

/** A part's picture as it shows: what the file holds, or the character's icon. */
export function partPicture({ picture, character }: CreditablePart): string | undefined {
	if (picture || !character) return picture;
	const read = parseCharacter(character, '', new Issues(), {
		scriptFields: true,
		types: typeof character.team === 'string' ? [character.team] : undefined
	});
	// eslint-disable-next-line grim/character-display -- a file's own drawing beside its artist, not the character
	return (read && iconUrl(read)) ?? FALLBACK_ICON_URL;
}

/** Every part that can be credited, with who is: what was said of it last, else what the file says. */
export function creditRows(
	{
		kind,
		file,
		name,
		pictures
	}: { kind: WorkshopKind; file: unknown; name: string; pictures: ChosenPictures },
	credits: readonly PartCredits[],
	/** An official character's name, for a picture of one in an art pack. */
	officialName: (id: string) => string | undefined
): CreditRow[] {
	const said = new Map(credits.map(({ place, people }) => [place, people]));
	const row = (place: string, named: string, picture?: string, inFile: Credit[] = []) => ({
		place,
		group: GROUP_OF[groupOf(place) ?? 'item'],
		name: named,
		...(picture ? { picture } : {}),
		people: said.get(place) ?? inFile
	});
	const own = [
		...(pictures.logo ? [{ ...pictures.logo, name: t('workshop.pictures.logo') }] : []),
		...pictures.pictures.map((picture, i) => ({
			...picture,
			name: t('workshop.pictures.one', { n: i + 1 })
		}))
	];
	const rows = [
		row(WHOLE_ITEM, name),
		...own.map((picture) => row(picturePlace(picture.hash), picture.name, picture.src)),
		...creditableParts(kind, file).map((part) => {
			const id = part.place.slice(part.place.indexOf('.') + 1);
			const clock = groupOf(part.place) === 'clock' ? CLOCK_PARTS[id] : undefined;
			const named =
				part.name ?? (clock ? t(clock) : (sideName(part.place) ?? officialName(id))) ?? id;
			return row(part.place, named, partPicture(part), part.people);
		})
	];
	// A picture that is the logo too is one part.
	return rows.filter(({ place }, i) => rows.findIndex((other) => other.place === place) === i);
}

/** What a publish says of the rows: the ones with someone on them. */
export const creditsOf = (rows: readonly CreditRow[]): PartCredits[] =>
	rows
		.filter(({ people }) => people.length > 0)
		.map(({ place, name, people }) =>
			place === WHOLE_ITEM ? { place, people } : { place, name, people }
		);

/** Everyone the rows name, once each, with their link. */
export function peopleOn(
	rows: readonly Pick<CreditRow, 'people'>[]
): { name: string; link?: string }[] {
	const people = new Map<string, { name: string; link?: string }>();
	for (const { name, link } of rows.flatMap((row) => row.people)) {
		if (!people.get(name)?.link) people.set(name, { name, ...(link ? { link } : {}) });
	}
	return [...people.values()];
}
