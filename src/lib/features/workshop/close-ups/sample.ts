/** Who sits at the table in a close-up, and what they were dealt where the item doesn't say. */
import {
	READY_MADE_COLOURS,
	readyMadeSvg,
	type ReadyMadePicture
} from '#lib/core/avatars/ready-made.ts';
import type { CloseUpSeat } from '#lib/core/workshop/close-up-kinds.ts';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export const PLAYERS = ['Eve', 'Dev', 'Ana', 'Hal'] as const;

/** The profile pictures of players wearing a laurel. */
const FACES: readonly (readonly [picture: ReadyMadePicture, colour: string])[] = [
	['butterfly', 'pink'],
	['cactus', 'green'],
	['horse', 'brown'],
	['moon-stars', 'purple'],
	['sailboat', 'teal'],
	['paw-print', 'blue']
];

/** Always the same one for the same item, so a page of laurels shows several players. */
export function faceFor(id: string): { name: string; draw: () => Promise<string> } {
	const sum = [...id].reduce((total, letter) => total + letter.charCodeAt(0), 0);
	const [picture, colour] = FACES[sum % FACES.length];
	const disc = READY_MADE_COLOURS.find((c) => c.id === colour)?.hex ?? '';
	return {
		name: PLAYERS[sum % PLAYERS.length],
		draw: async () => {
			const { default: drawings } = await import('#lib/ui/icons/generated/ready-made.ts');
			return `data:image/svg+xml,${encodeURIComponent(readyMadeSvg(disc, drawings[picture]))}`;
		}
	};
}

const emoji = (name: string) => `${ICONS_PATH}/emoji/${name}.svg`;
const good = (name: string) => ({ src: emoji(name), colour: ICON_COLOURS.blue });
const evil = (name: string) => ({ src: emoji(name), colour: ICON_COLOURS.red });

/** The seats on a background or in a theme, which belong to no game. */
export const sampleSeats = (): CloseUpSeat[] => [
	{
		name: t('workshop.closeUp.villager'),
		picture: good('house-with-garden'),
		reminders: [
			{ label: t('workshop.closeUp.dead'), picture: evil('wolf'), side: 'evil' },
			{ label: t('workshop.closeUp.seen'), picture: good('crystal-ball'), side: 'good' }
		]
	},
	{ name: t('workshop.closeUp.werewolf'), picture: evil('wolf'), reminders: [] }
];

/** A word and its list, by the list a game deals from; the first for any other. */
export function sampleWords(list: string | undefined): {
	list: string;
	word: string;
	near: string;
} {
	const id = LISTS.find((l) => l === list) ?? LISTS[0];
	return {
		list: t(`workshop.closeUp.list.${id}`),
		word: t(`workshop.closeUp.word.${id}`),
		near: t(`workshop.closeUp.near.${id}`)
	};
}
const LISTS = ['places', 'animals', 'food', 'movies'] as const;
