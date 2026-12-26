/**
 * How to write a game mode or special rule file, part by part: the guide on New game's Add
 * mode dialog and the Game designer (format-guide.ts). One format for both since 2026-11-01
 * (Trevor: "One format, auto-labelled").
 */
import { MAX_SWITCHES } from './switches.ts';
import { FONT_IDS } from '#lib/core/data/fonts.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { currentGame } from './games.ts';
import { FILE_SECTIONS, GAME_MODE_FORMAT, MODE_SECTIONS, WHOLE_GAME_SECTIONS } from './types.ts';
import { guideSection } from './setup-guide.ts';
import {
	GAME_MODE_REVISION,
	KEPT_FROM_REVISION,
	type GuideField,
	type GuideSection
} from './guide-fields.ts';

export const GUIDE_INTRO = [
	'A game mode and a special rule are written the same way: one JSON object. Paste it, or open a .json file, in Import, or make one in the Game designer. Every problem is listed with where it is (for example setup.assignment.offers), so a file can be fixed in one go.',
	`The app labels each file from its setup. A file that sets ${WHOLE_GAME_SECTIONS.join(', ')}, or a pool other than script or script-plus-hidden, sets up the whole game, so it is a game mode: a game has one, picked on New game. Any other file only adds to a game, so it is a special rule: a game can have any number.`,
	'When the mode and its rules, or two rules, set the same one-answer section differently, New game warns and the Storyteller decides. Lists are joined and count changes add up.',
	'Start from a mode or rule you’ve added: Inspect shows its whole file.',
	'Character ids are the official ones, lower case with no spaces or dashes (pithag, bountyhunter). Unknown ids are refused.',
	'Every setup section is optional. A section left out leaves the game’s own rule. A section the app can’t run yet is shown in Inspect as run by the Storyteller.',
	'Links must start with https://. A mode names its sources, if a page describes it, and an author only with a link to a page that names them.'
];

/** The fields of the mode object itself. */
export const GUIDE_TOP: GuideField[] = [
	{
		name: 'format',
		type: 'number',
		required: false,
		about: `Leave it out: revision says how to read the file. Files that have it say ${GAME_MODE_FORMAT}.`
	},
	{
		name: 'revision',
		type: 'whole number',
		required: false,
		about: `The revision of this guide the file was written for (now ${GAME_MODE_REVISION}). A file from revision ${KEPT_FROM_REVISION} on is upgraded as it is read; an older one is read as it is. It goes up only when older files must be converted, so a new optional field doesn’t change it.`
	},
	{
		name: 'id',
		type: 'text',
		required: true,
		about:
			'Lower-case letters, digits and dashes (my-mode). It must not be a built-in mode’s id. Adding a file with the id of one of yours replaces it.'
	},
	{ name: 'name', type: 'text', required: true, about: 'The name the mode is known by.' },
	{
		name: 'games',
		type: 'list of games',
		required: true,
		about: `The games the file is written for, each { "id": …, "version": … }: the game's id (${ALL_RULESETS.map((r) => `${r.id} for ${r.name}`).join(', ')}, or the id in a Workshop game’s file) and the version of its rules the file was checked against (now ${ALL_RULESETS.map((r) => `${r.id} ${r.version}`).join(', ')}). New game offers the file only for these games, and marks it when the game’s rules have changed since.`
	},
	{
		name: 'aliases',
		type: 'list of text',
		required: false,
		about: 'Other names it goes by. Shown in Inspect.'
	},
	{
		name: 'about',
		type: 'text',
		required: false,
		about:
			'A short description of how it plays. A rule with text of its own doesn’t need one: its text is shown instead.'
	},
	{
		name: 'sources',
		type: 'list of links',
		required: true,
		about:
			'Where the rules come from, the rules page first: each { "title": "…", "url": "https://…" }. May be [] for a mode of your own that no page describes.'
	},
	{
		name: 'authors',
		type: 'list of links',
		required: false,
		about:
			'Who made the mode: each { "title": name, "url": a page that names them as its author }. Leave it out when no page says who made it. People only thanked are not authors.'
	},
	{
		name: 'unconfirmed',
		type: 'list of setup section names',
		required: false,
		about: 'Setup sections no source confirms. Inspect marks them.',
		values: FILE_SECTIONS
	},
	{
		name: 'conflictsWith',
		type: 'object',
		required: false,
		about:
			'{ "modes": [ids], "rules": [ids] }: modes and rules this one can’t sensibly be played with. Choosing both warns on New game.'
	},
	{
		name: 'setup',
		type: 'object',
		required: true,
		about:
			'What the file changes in the game’s setup, by section (below). Every section is optional.'
	},
	{
		name: 'version',
		type: 'whole number',
		required: false,
		about:
			'A game of your own only: its version, 1 or more. Raise it with every change, so a mode written for an older version can say so.'
	},
	{
		name: 'fitsFrom',
		type: 'whole number',
		required: false,
		about:
			'A game of your own only: the oldest version whose modes and special rules still play right, up to its own version. New game marks the ones written before it as for older rules. Raise it to the new version when a change could break them. Left out, only those written for this version fit.'
	},
	{
		name: 'categories',
		type: 'list of text',
		required: false,
		about:
			'A game of your own only: the kinds of game it is, in your own words, such as Execution games. New game lists the game under each one. Changing them needs no new version.'
	},
	{
		name: 'characters',
		type: 'list of characters',
		required: false,
		about:
			'A game of your own only: its characters, each written as a script writes one of its own (id, name, team, ability and the rest), its team one of the game’s character types.'
	},
	{
		name: 'scripts',
		type: 'list of scripts',
		required: false,
		about:
			'A game of your own only: the scripts it comes with, each { "id": …, "name": …, "author": …, "characters": [ids] }, the ids those of the game’s own characters. New game lists them under the game. A game with characters and no scripts plays with all of them.'
	},
	{
		name: 'infoTokens',
		type: 'list of info tokens',
		required: false,
		about:
			'A game of your own only: its info token cards, each written as in an info token set: { "id": …, "text": …, "group": "questions", "actions" or "info", "asks": … }.'
	},
	{
		name: 'modesAndRules',
		type: 'list of modes and rules',
		required: false,
		about:
			'A game of your own only: the game modes and special rules it comes with, each a file like this one without games, since it belongs to the game. New game lists them under the game.'
	},
	{
		name: 'fonts',
		type: 'object',
		required: false,
		about:
			'A game of your own only: the fonts it shows in, { "heading": …, "character": …, "ability": … } for titles, character names and rules text, each one of the app’s fonts by its id. Leave a part out for the reader’s own font, which wins wherever they picked one.',
		values: FONT_IDS
	},
	{
		name: 'background',
		type: 'object',
		required: false,
		about:
			'A game of your own only: the background its board shows, { "name": …, "layers": […] }, the layers written as in a background’s own file, 100 KB at most. It shows on boards whose owner hasn’t chosen a background, and to everyone in their room.'
	},
	{
		name: 'game',
		type: 'object',
		required: false,
		about:
			'The parts of a game, by part (below). A file that sets it and names no game it changes is a game of its own, and must set every required part; a part it leaves out plays as the part’s default. One that sets election is a game of elections, with parts of its own (A game of elections, at the end). In a mode or rule, each part it sets replaces that part of the game it changes, which makes the file a game mode.'
	},
	{
		name: 'group',
		type: 'text',
		required: false,
		about:
			'A special rule only: the rule type of its games it belongs with, such as fabled or loric in Blood on the Clocktower. Every game it names must run that type as a rule. Leave it out for a plain special rule.'
	},
	{
		name: 'token',
		type: 'object',
		required: false,
		about:
			'A special rule with a group only: how it shows as a token on the board, in the fields of a script’s own character (ability, flavor, setup, reminders, remindersGlobal, image, imageColour, firstNight, firstNightReminder, otherNight, otherNightReminder, special). Its id, name and type are the file’s.'
	},
	{
		name: 'switches',
		type: 'list of switches',
		required: false,
		about: `A special rule only: choices the Storyteller makes about it, up to ${MAX_SWITCHES}, each a switch under the rule: { "id": …, "name": what the switch says, "default": true to start on, "set": …, "add": … }. set replaces fields and add puts entries at the end of lists, both laid out as the file has them: { "setup": …, "rules": … }. They apply in the order listed, so a later one has the last word, and the rule must still read with any mix of them on.`
	},
	{
		name: 'rules',
		type: 'rules block',
		required: false,
		about:
			'What the file does in play, written as a character’s rules block: the same parts, read the same way, so a mode or rule works like a Fabled or Loric. Count changes are setupModifier, whom the Demon attacks is demonAttack with a target, who keeps an ability when dead is deadKeepAbilities, extra night wakes are nightWakes, and what a nomination sets off is onNominated.'
	}
];

/** The fields of one of a special rule's `switches` (`switches.ts`). */
export const SWITCH_FIELDS: GuideField[] = [
	{
		name: 'id',
		type: 'text',
		required: true,
		about: 'Lower-case letters, digits and dashes, different from the rule’s other switches.'
	},
	{ name: 'name', type: 'text', required: true, about: 'What the switch says beside it.' },
	{
		name: 'default',
		type: 'true or false',
		required: false,
		about: 'Whether it starts on. Left out, it starts off.'
	},
	{
		name: 'set',
		type: 'object',
		required: false,
		about:
			'What it replaces, laid out as the file has it: { "setup": …, "rules": … }. Only the fields named change, and a list is replaced whole.'
	},
	{
		name: 'add',
		type: 'object',
		required: false,
		about:
			'What it puts at the end of the file’s lists, laid out the same way. A switch sets something, adds something, or both.'
	}
];

/** Every game mode section, in Inspect's order, from its spec (`setup-guide.ts`). */
export const GUIDE_SECTIONS: GuideSection[] = MODE_SECTIONS.map(guideSection);

/** A file that is a standard game with one character banned: the least a mode needs. */
export const MINIMAL_EXAMPLE = {
	revision: GAME_MODE_REVISION,
	id: 'no-pit-hag',
	name: 'No Pit-Hag',
	games: [currentGame(BOTC)],
	sources: [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }],
	setup: { restricted: { banned: ['pithag'] } }
};

/** A mode of our own that uses several parts: the guide's long example. */
export const FULL_EXAMPLE = {
	revision: GAME_MODE_REVISION,
	id: 'pick-your-part',
	name: 'Pick your part',
	games: [currentGame(BOTC)],
	aliases: ['Draft night'],
	sources: [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }],
	authors: [{ title: 'Our group', url: 'https://example.com/about' }],
	about: 'Players take turns picking from a small offer, and the Demon gets two bluffs.',
	setup: {
		assignment: {
			kind: 'draft',
			offers: [3, 2],
			recycleUnchosen: true,
			oneTypePerOffer: false,
			instructions:
				'Offer each player three characters in turn. They keep one, or swap all three for two new ones.'
		},
		restricted: {
			banned: ['pithag'],
			instructions: 'Leave the Pit-Hag out, so no one changes character.'
		},
		bluffs: { count: 2, instructions: 'Show the Demon two bluffs.' }
	}
};
