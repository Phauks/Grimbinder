import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import type { CloseUp } from './close-up-kinds.ts';

/**
 * The first game's close-up, for Home's tile, which shows before its file has loaded.
 * `close-up.test.ts` checks it against the file and prints what it should be.
 */
export const FIRST_GAME_CLOSE_UP: CloseUp = {
	show: 'board',
	seats: [
		{
			name: 'Card Counter',
			picture: { src: '/data/icons/emoji/abacus.svg', colour: ICON_COLOURS.blue },
			reminders: [
				{
					label: 'Dead',
					picture: { src: '/data/icons/emoji/cowboy-hat-face.svg', colour: ICON_COLOURS.red },
					side: 'evil'
				},
				{
					label: 'Red Herring',
					picture: { src: '/data/icons/emoji/crystal-ball.svg', colour: ICON_COLOURS.blue },
					side: 'good'
				}
			]
		},
		{
			name: 'Outlaw',
			picture: { src: '/data/icons/emoji/cowboy-hat-face.svg', colour: ICON_COLOURS.red },
			reminders: []
		},
		{
			name: 'Card Reader',
			picture: { src: '/data/icons/emoji/crystal-ball.svg', colour: ICON_COLOURS.blue },
			reminders: []
		}
	]
};
