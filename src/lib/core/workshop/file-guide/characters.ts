/** Scripts, characters and character collections: the kinds written with character entries. */
import { ALMANAC_SECTION_MAX } from '#lib/core/data/character-about.ts';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import {
	SPECIAL_GLOBALS,
	SPECIAL_NAMES,
	SPECIAL_TIMES,
	SPECIAL_TYPES,
	type Character,
	type ScriptMeta,
	type Special
} from '#lib/core/data/types.ts';
import * as PARTS from '#lib/core/data/parts/index.ts';
import { RULE_GROUPS, type RuleGroup } from '#lib/core/data/parts/part.ts';
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import { typeText } from '#lib/core/modes/setup-guide.ts';
import {
	ID_ROW,
	many,
	one,
	rows,
	type FileGuide,
	type GuideField,
	type GuideObject
} from './guide.ts';

/** A character as a file writes it: `team` for its type, and only two fields it must have. */
type Entry = Pick<Character, 'id'> &
	Partial<Omit<Character, 'id' | 'type' | 'edition' | 'game'>> & {
		team: string;
		jinxes?: unknown[];
	};

const ENTRY = rows<Entry>({
	id: { type: 'character id', about: 'Lower-case letters and digits, its own on the script.' },
	name: {
		type: 'text',
		optional: true,
		about: 'The character’s name. Left out, its id shows instead.'
	},
	team: {
		type: 'character type id',
		about: 'Its type: one of the types of the game it is for, such as villager or werewolf.'
	},
	ability: {
		type: 'text',
		optional: true,
		about: 'What the player reads, blank when left out. Put a change to setup in [brackets].'
	},
	image: {
		type: 'https link, or a list of them',
		optional: true,
		about: 'Its picture, or one each for its own team and the other.'
	},
	imageColour: {
		type: '{ colour, strength, noTeam, teams }',
		optional: true,
		about: `A colour to show its picture in. colour is "team" for its player’s team’s, or one such as "${ICON_COLOURS.blue}". strength is 0.1 to 1, or left out for all of it. noTeam is for a player with no team, or a team with no colour, which are purple and grey otherwise: "original" to keep the picture’s own colours, or a colour. teams sets some teams apart, each by its id: "team", "original" or a colour, such as { "evil": "${ICON_COLOURS.purple}" }.`
	},
	flavor: { type: 'text', optional: true, about: 'A line of story, shown with its details.' },
	setup: {
		type: 'true or false',
		optional: true,
		about: 'Whether it changes setup. Left out, an ability with [brackets] does.'
	},
	reminders: {
		type: 'list of text',
		optional: true,
		about: 'Its reminder tokens. List one twice for two of it.'
	},
	remindersGlobal: {
		type: 'list of text',
		optional: true,
		about: 'Reminder tokens there whenever it is on the script, even when it is not in play.'
	},
	firstNight: {
		type: 'number',
		optional: true,
		about: 'Its place in the first night’s order. 0, or left out, it doesn’t wake.'
	},
	firstNightReminder: {
		type: 'text',
		optional: true,
		about: 'What the host does for it on the first night.'
	},
	otherNight: { type: 'number', optional: true, about: 'Its place in every later night’s order.' },
	otherNightReminder: {
		type: 'text',
		optional: true,
		about: 'What the host does for it on later nights.'
	},
	jinxes: {
		type: 'list of { id, reason }',
		optional: true,
		about: 'Characters it plays differently with, each with the rule for the pair.'
	},
	special: {
		type: 'list of objects',
		optional: true,
		about: 'App features other script tools also know, below.'
	},
	rules: {
		type: 'rules block',
		optional: true,
		about: 'What the app does for it in play, below. Left out, the host runs it by hand.'
	},
	almanac: {
		type: '{ overview, howToRun, examples, tips }',
		optional: true,
		about: `What its maker wrote about it, shown with its details. Each section is plain text of up to ${ALMANAC_SECTION_MAX} characters, a new line for each paragraph, and may be left out.`
	},
	credit: {
		type: '{ by, art, page, people }',
		optional: true,
		about:
			'Who made it (by), whose art it uses (art) and the https page it came from (page), shown with its details. A download also has everyone its Workshop item credits for it (people), which Publish takes from Credits and never from the file.'
	}
});

const special = (path: string) =>
	many(
		path,
		'One app feature.',
		rows<Special>({
			type: { type: 'text', about: 'What it is about.', values: SPECIAL_TYPES },
			name: { type: 'text', about: 'The feature.', values: SPECIAL_NAMES },
			value: { type: 'text or number', optional: true, about: 'Its setting, when it has one.' },
			time: { type: 'text', optional: true, about: 'When it applies.', values: SPECIAL_TIMES },
			global: { type: 'text', optional: true, about: 'Who it is for.', values: SPECIAL_GLOBALS }
		})
	);

const GROUP_ABOUT: Record<RuleGroup, string> = {
	setup: 'Parts about setting up.',
	night: 'Parts about the night.',
	day: 'Parts about the day.',
	deaths: 'Parts about dying.',
	abilities: 'Parts about abilities.',
	tokens: 'Parts about reminder tokens.'
};

const ruleField = ([key, part]: [string, (typeof PARTS)[keyof typeof PARTS]]): GuideField => ({
	name: key,
	type: typeText(part.field),
	required: false,
	about: inTypeWords(part.description),
	...('values' in part.field ? { values: part.field.values } : {})
});

/** Every part a rules block may have, by where it belongs in a game, from the parts themselves. */
export const rulesObjects = (path: string): GuideObject[] =>
	RULE_GROUPS.map((group) =>
		one(
			`${path} (${group})`,
			`${GROUP_ABOUT[group]} Each may be left out.`,
			Object.entries(PARTS)
				.filter(([, part]) => part.group === group)
				.map(ruleField)
		)
	);

/** A character and everything inside it, at `path`. */
const entryObjects = (path: string, about: string, list: boolean): GuideObject[] => {
	const inside = (key: string) => (path ? `${path}.${key}` : key);
	return [
		(list ? many : one)(path, about, ENTRY),
		special(inside('special')),
		...rulesObjects(inside('rules'))
	];
};

const RULES_NOTE =
	'The rules block is what the app does for a character in play. Each part says one thing, and the Character builder lists them all by name.';

const SEER = {
	id: 'seer',
	name: 'Seer',
	team: 'townsfolk',
	ability: 'Each night, choose a player: you learn if they are a Werewolf.',
	firstNight: 2,
	firstNightReminder: 'The Seer chooses a player. Nod or shake your head.',
	otherNight: 2,
	otherNightReminder: 'The Seer chooses a player. Nod or shake your head.'
};

export const CHARACTER_GUIDE: FileGuide = {
	about: 'One character of your own, for any script of its game.',
	notes: [
		'The format is the one other script tools write, so a character made elsewhere usually reads as it is. The rules block is this app’s own, and other tools pass over it.',
		RULES_NOTE
	],
	limits: [],
	objects: entryObjects('', 'The character itself.', false),
	example: SEER
};

export const COLLECTION_GUIDE: FileGuide = {
	about: 'A set of characters under one name, to add to scripts together.',
	notes: ['Each entry is the id of a character the app has, or a character written out whole.'],
	limits: [{ name: 'Characters', value: '1 or more' }],
	objects: [
		one(
			'',
			'The collection itself.',
			rows<{ id: string; name: string; characters: unknown[] }>({
				id: { ...ID_ROW, type: 'text', about: 'Its own among your collections.' },
				name: { type: 'text', about: 'What people see it called.' },
				characters: {
					type: 'list of character ids and characters',
					about: 'The characters, in the order they are listed.'
				}
			})
		),
		...entryObjects('characters', 'A character of its own, written out.', true)
	],
	example: {
		id: 'night-watch',
		name: 'Night watch',
		characters: [SEER]
	}
};

const META = rows<Omit<ScriptMeta, 'textOff'> & { id: string }>({
	id: { type: 'text', about: 'Always "_meta".' },
	name: { type: 'text', about: 'The script’s name.' },
	author: { type: 'text', optional: true, about: 'Who made it.' },
	version: { type: 'text', optional: true, about: 'Its own version, such as 1.2.' },
	description: { type: 'text', optional: true, about: 'What the script is about.' },
	ruleset: {
		type: 'game id',
		optional: true,
		about: 'The id of the game it plays, for a game that comes with the app.'
	},
	game: {
		type: 'object',
		optional: true,
		about: 'A whole game of your own that the script plays, written out as a Game file’s parts.'
	},
	logo: { type: 'https link', optional: true, about: 'A picture shown in place of the name.' },
	hideTitle: {
		type: 'true or false',
		optional: true,
		about: 'Leaves the name out where the logo already says it.'
	},
	background: { type: 'https link', optional: true, about: 'A picture behind the script sheet.' },
	almanac: { type: 'https link', optional: true, about: 'A page with more about the script.' },
	bootlegger: {
		type: 'list of text',
		optional: true,
		about: 'House rules shown on the script, one line each.'
	},
	bootleggerRules: {
		type: 'rules block',
		optional: true,
		about: 'What those lines do in play, written as a character’s rules block.'
	},
	specialRules: {
		type: 'list of special rules',
		optional: true,
		about: 'Whole special rule files the script brings, switched on with it.'
	},
	fonts: {
		type: '{ heading, character, ability }',
		optional: true,
		about: 'The app’s fonts for its titles, character names and abilities, each by id.'
	},
	firstNight: {
		type: 'list of character ids',
		optional: true,
		about:
			'The first night’s order, in place of the usual one. It may also name dusk, minioninfo, demoninfo and dawn.'
	},
	otherNight: {
		type: 'list of character ids',
		optional: true,
		about: 'Every later night’s order, written the same way.'
	}
});

export const SCRIPT_GUIDE: FileGuide = {
	about: 'The characters a game is played with, and how the script looks.',
	notes: [
		'A script is a list. One entry says what the script is, with the id _meta. Every other entry is the id of a character the app has, or a character written out whole.',
		'The format is the one other script tools write, so a script made elsewhere usually reads as it is.',
		RULES_NOTE
	],
	limits: [{ name: 'Characters', value: '1 or more' }],
	objects: [
		one('_meta', 'What the script is. Left out, it has no name.', META),
		...entryObjects('<character>', 'A character of its own, written out.', true)
	],
	example: [
		{ id: '_meta', name: 'First hunt', author: 'You' },
		SEER,
		{
			id: 'werewolf',
			name: 'Werewolf',
			team: 'demon',
			ability: 'Each night, choose a player: they die.'
		}
	]
};
