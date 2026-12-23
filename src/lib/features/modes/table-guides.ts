/**
 * The guide's sections on whole games the app runs itself, one for each kind, as the dialog and
 * the download show them. `id` is the section a Game designer setting opens.
 */
import { ASK_EXAMPLE, ASK_GUIDE, ASK_GUIDE_INTRO } from '#lib/core/modes/ask-guide.ts';
import { PLACE_EXAMPLE, PLACE_GUIDE, PLACE_GUIDE_INTRO } from '#lib/core/modes/place-guide.ts';
import {
	ELECTION_EXAMPLE,
	ELECTION_GUIDE,
	ELECTION_GUIDE_INTRO,
	NIGHT_EXAMPLE,
	NIGHT_GUIDE,
	NIGHT_GUIDE_INTRO,
	WORD_EXAMPLE,
	WORD_GUIDE,
	WORD_GUIDE_INTRO
} from '#lib/core/modes/format-guide.ts';

export const TABLE_GUIDES = [
	{
		id: 'election',
		title: 'modes.guide.election',
		intro: ELECTION_GUIDE_INTRO,
		objects: ELECTION_GUIDE,
		exampleTitle: 'modes.guide.electionExample',
		example: ELECTION_EXAMPLE
	},
	{
		id: 'one-night',
		title: 'modes.guide.oneNight',
		intro: NIGHT_GUIDE_INTRO,
		objects: NIGHT_GUIDE,
		exampleTitle: 'modes.guide.oneNightExample',
		example: NIGHT_EXAMPLE
	},
	{
		id: 'word',
		title: 'modes.guide.word',
		intro: WORD_GUIDE_INTRO,
		objects: WORD_GUIDE,
		exampleTitle: 'modes.guide.wordExample',
		example: WORD_EXAMPLE
	},
	{
		id: 'ask',
		title: 'modes.guide.ask',
		intro: ASK_GUIDE_INTRO,
		objects: ASK_GUIDE,
		exampleTitle: 'modes.guide.askExample',
		example: ASK_EXAMPLE
	},
	{
		id: 'place',
		title: 'modes.guide.place',
		intro: PLACE_GUIDE_INTRO,
		objects: PLACE_GUIDE,
		exampleTitle: 'modes.guide.placeExample',
		example: PLACE_EXAMPLE
	}
] as const;
