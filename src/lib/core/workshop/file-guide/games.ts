/** Games, game modes and special rules: one format, told apart by the parts a file sets. */
import werewolf from '#lib/core/data/ruleset/werewolf.json' with { type: 'json' };
import { WEREWOLF } from '#lib/core/data/ruleset/werewolf.ts';
import { GAME_PARTS } from '#lib/core/data/ruleset/parts/index.ts';
import { ASK_GUIDE } from '#lib/core/modes/ask-guide.ts';
import { BLUFF_GUIDE } from '#lib/core/modes/bluff-guide.ts';
import { ELECTION_GUIDE } from '#lib/core/modes/election-guide.ts';
import { specObjects } from '#lib/core/modes/guide-objects.ts';
import { NIGHT_GUIDE } from '#lib/core/modes/night-guide.ts';
import { WORD_GUIDE } from '#lib/core/modes/word-guide.ts';
import { PLACE_GUIDE } from '#lib/core/modes/place-guide.ts';
import { QUICK_GUIDE } from '#lib/core/modes/quick-guide.ts';
import { ROOMS_GUIDE } from '#lib/core/modes/rooms-guide.ts';
import { currentGame } from '#lib/core/modes/games.ts';
import {
	CITE,
	GAME_MODE_REVISION,
	INSTRUCTIONS,
	KEPT_FROM_REVISION
} from '#lib/core/modes/guide-fields.ts';
import { GUIDE_TOP, SWITCH_FIELDS } from '#lib/core/modes/mode-guide.ts';
import { SETUP_SPECS } from '#lib/core/modes/setup-spec.ts';
import {
	FILE_SECTIONS,
	GAME_MODE_FORMAT,
	WHOLE_GAME_SECTIONS,
	type FileSection
} from '#lib/core/modes/types.ts';
import { rulesObjects } from './characters.ts';
import { many, one, type FileGuide, type GuideField, type GuideObject } from './guide.ts';

/** Fields of the file only some kinds have; every kind has the rest of `GUIDE_TOP`. */
const ONLY: Readonly<Record<string, readonly ('game' | 'game-mode' | 'special-rule')[]>> = {
	games: ['game-mode', 'special-rule'],
	conflictsWith: ['game-mode', 'special-rule'],
	version: ['game'],
	fitsFrom: ['game'],
	categories: ['game'],
	characters: ['game'],
	scripts: ['game'],
	infoTokens: ['game'],
	modesAndRules: ['game'],
	game: ['game', 'game-mode'],
	group: ['special-rule'],
	token: ['special-rule'],
	switches: ['special-rule']
};
/** Required in a game alone, where the shared guide can only say optional. */
const GAME_NEEDS = ['version', 'game'];

/** The shared guide says whose a field is; on one kind's own page that goes without saying. */
const WHOSE = /^A (?:game of your own|special rule) only: |^A special rule with a group only: /;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const top = (kind: 'game' | 'game-mode' | 'special-rule'): GuideField[] =>
	GUIDE_TOP.filter((f) => ONLY[f.name]?.includes(kind) ?? true).map((f) => ({
		...f,
		required: f.required || (kind === 'game' && GAME_NEEDS.includes(f.name)),
		about: capital(f.about.replace(WHOSE, ''))
	}));

/** Small objects whose section says what they are for, but not each field. */
const FIELD_WORDS: Readonly<Record<string, string>> = {
	min: 'The fewest.',
	max: 'The most.',
	title: 'What the link is called.',
	url: 'The page’s https link.',
	afterDay: 'The day the towns are compared after.',
	together: 'The characters who must be in one town.',
	winner: 'The team that wins when they are.',
	characterId: 'The character.',
	first: 'The first night’s heading.',
	other: 'Every later night’s heading.',
	inPerson: 'At a table.',
	online: 'In an online game.',
	townsfolk: 'How many Townsfolk.',
	outsider: 'How many Outsiders.',
	minion: 'How many Minions.',
	demon: 'How many Demons.',
	type: 'The character type.'
};

/** Fields every setup section has, which the notes describe once (`SECTION_NOTE`). */
const SHARED = [CITE, INSTRUCTIONS];
const SECTION_NOTE = `Every setup section may also have ${SHARED.map((f) => `${f.name} (${f.type})`).join(' and ')}. ${SHARED.map((f) => `${f.name}: ${f.about}`).join(' ')}`;

const wordedFields = (fields: readonly GuideField[]): GuideField[] =>
	fields
		.filter((f) => !SHARED.some((shared) => shared.name === f.name))
		.map((f) => (f.about ? f : { ...f, about: FIELD_WORDS[f.name] ?? '' }));

/** A guide's objects with a line for every field that has none in its spec. */
const worded = (objects: GuideObject[]): GuideObject[] =>
	objects.map((o) => ({
		...o,
		fields: wordedFields(o.fields),
		kinds: o.kinds.map((k) => ({ ...k, fields: wordedFields(k.fields) }))
	}));

/** The parts more than one kind of game writes: every board game's, and those of several others. */
const SHARED_PARTS = new Set([
	...Object.keys(GAME_PARTS),
	'vote',
	'word',
	'questions',
	'points',
	'turns'
]);

/** Parts a game the app runs itself writes its own way, named for it beside the others'. */
const written = (objects: readonly GuideObject[], by: string): GuideObject[] =>
	objects.map((o) => ({
		...o,
		path: o.path.replace(/^game\.(\w+)/, (path, part: string) =>
			SHARED_PARTS.has(part) ? `${path} (${by})` : path
		)
	}));

/** Written in a saved game, though the app tells a file's kind by its parts (`fileKind`). */
const KIND: GuideField = {
	name: 'kind',
	type: 'text',
	required: false,
	about: '"game", for people reading the file. The app goes by the file’s parts.'
};

const setupObjects = (sections: readonly FileSection[]): GuideObject[] =>
	worded(sections.flatMap((section) => specObjects(`setup.${section}`, SETUP_SPECS[section])));
const PART_OBJECTS: GuideObject[] = worded(
	Object.entries(GAME_PARTS).flatMap(([part, { spec }]) => specObjects(`game.${part}`, spec))
);

const KEPT = `This is revision ${GAME_MODE_REVISION} of the format. A file from revision ${KEPT_FROM_REVISION} on is brought up to date as it is read, so it keeps working in every later version.`;
const SAME =
	'Games, game modes and special rules share one format. The app tells them apart by the parts a file sets, so a file never has to say which it is.';
const header = {
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION
};
const HOUSE_RULES = [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }];

const { terms, types, alignments, setup, day, nominations, death, night } = werewolf;

export const GAME_GUIDE: FileGuide = {
	about: 'A whole game of its own: its teams, character types, days, nights and how it is won.',
	notes: [
		SAME,
		'A part that isn’t required can be left out, and then plays as its default.',
		'The app runs eight kinds of game itself: a game of elections, which sets game.election, a one night game, which sets night.cards or night.dice, a secret word game of clues, which sets game.clues, one of questions, which sets game.ending, one of places, which sets game.places, a game of made-up answers, which sets game.answers, a quick guessing game, which sets game.words, and a game of two rooms, which sets game.rooms. Parts marked (elections), (one night), (secret word), (questions), (places), (made-up answers), (quick guessing) or (two rooms) are how those write them, and they have no setup, rules, characters, scripts or info tokens.',
		'The Workshop also keeps a game’s own tests beside it, and Publish sends them.',
		SECTION_NOTE,
		KEPT
	],
	limits: [],
	objects: [
		one('', 'The game itself.', [KIND, ...top('game')]),
		...PART_OBJECTS,
		...setupObjects(FILE_SECTIONS),
		...rulesObjects('rules'),
		...written(ELECTION_GUIDE, 'elections'),
		...written(NIGHT_GUIDE, 'one night'),
		...written(WORD_GUIDE, 'secret word'),
		...written(ASK_GUIDE, 'questions'),
		...written(PLACE_GUIDE, 'places'),
		...written(BLUFF_GUIDE, 'made-up answers'),
		...written(QUICK_GUIDE, 'quick guessing'),
		...written(ROOMS_GUIDE, 'two rooms')
	],
	example: {
		kind: 'game',
		...header,
		id: 'my-werewolf',
		name: 'My Werewolf',
		version: 1,
		sources: [],
		game: { terms, types, alignments, setup, day, nominations, death, night },
		setup: {}
	}
};

export const GAME_MODE_GUIDE: FileGuide = {
	about: 'Another way to set up and play a game the app has.',
	notes: [
		SAME,
		`A file is a game mode when it sets ${WHOLE_GAME_SECTIONS.join(', ')}, a pool of its own or parts of its game. A game has one mode.`,
		'A setup section left out leaves the game’s own rule. One the app can’t run yet needs instructions, which the host reads.',
		SECTION_NOTE,
		KEPT
	],
	limits: [],
	objects: [
		one('', 'The mode itself.', top('game-mode')),
		...setupObjects(FILE_SECTIONS),
		...rulesObjects('rules'),
		...PART_OBJECTS
	],
	example: {
		...header,
		id: 'small-table',
		name: 'Small table',
		games: [currentGame(WEREWOLF)],
		sources: HOUSE_RULES,
		setup: {},
		game: { death }
	}
};

const RULE_SECTIONS_ONLY = FILE_SECTIONS.filter(
	(s) => !(WHOLE_GAME_SECTIONS as readonly string[]).includes(s)
);

export const SPECIAL_RULE_GUIDE: FileGuide = {
	about: 'One rule added to a game, on its own or with others.',
	notes: [
		SAME,
		`A rule only adds to a game. One that sets ${WHOLE_GAME_SECTIONS.join(', ')} or parts of the game is a game mode instead.`,
		'A game can have any number of rules. When two answer the same question differently, New game warns and the host decides.',
		SECTION_NOTE,
		KEPT
	],
	limits: [],
	objects: [
		one('', 'The rule itself.', top('special-rule')),
		many(
			'switches',
			'A choice about the rule, shown as a switch under it wherever rules are turned on.',
			SWITCH_FIELDS
		),
		...setupObjects(RULE_SECTIONS_ONLY),
		...rulesObjects('rules')
	],
	example: {
		...header,
		id: 'house-rule',
		name: 'House rule',
		games: [currentGame(WEREWOLF)],
		sources: HOUSE_RULES,
		setup: { text: ['Votes are cast with eyes closed.'] }
	}
};
