/**
 * The secret choices every game has, with nothing in its file (Trevor, 2027-01-01): a script's
 * character can name one whatever game it is played in, and the Storyteller can start any of
 * them. Their names are the app's own words (features/secret-choice/offered.ts), so none is here.
 */
import type { SecretChoiceRule } from './types.ts';

/** One of the ready choices; what it is called is said where it is shown. */
export type ReadyChoice = Omit<SecretChoiceRule, 'name' | 'options'> & {
	options?: readonly { id: string; icon: string; beats?: readonly string[] }[];
};

const SHOWN = { who: 'some', draw: 'nobody', seen: 'everyone' } as const;

export const READY_CHOICES = [
	{
		...SHOWN,
		id: 'rock-paper-scissors',
		from: 'list',
		options: [
			{ id: 'rock', icon: 'rock', beats: ['scissors'] },
			{ id: 'paper', icon: 'page-with-curl', beats: ['rock'] },
			{ id: 'scissors', icon: 'scissors', beats: ['paper'] }
		],
		who: 'two',
		wins: 'beats'
	},
	{ ...SHOWN, id: 'number', from: 'number', most: 10, wins: 'highest' },
	{
		...SHOWN,
		id: 'yes-no',
		from: 'list',
		options: [
			{ id: 'yes', icon: 'thumbs-up' },
			{ id: 'no', icon: 'cross-mark' }
		],
		wins: 'most'
	},
	{ ...SHOWN, id: 'player', from: 'player', wins: 'most' }
] as const satisfies readonly ReadyChoice[];

export type ReadyChoiceId = (typeof READY_CHOICES)[number]['id'];
