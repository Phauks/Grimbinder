/**
 * How to write a game mode or special rule file, part by part: the guide on New game's Add
 * mode dialog and the Game designer (format-guide.ts). One format for both since 2026-11-01
 * (Trevor: "One format, auto-labelled").
 */
import { MAX_SWITCHES } from './switches.ts';
import { FONT_IDS } from '#lib/core/data/fonts.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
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
	'A game mode and a special rule are each one JSON object. Paste it or open its file in Import, which lists every problem and where it is.',
	`A file that sets ${WHOLE_GAME_SECTIONS.join(', ')}, or a pool other than script or script-plus-hidden, is a game mode. Any other is a special rule.`,
	'When the mode and its rules, or two rules, set the same one-answer section differently, New game warns and the Storyteller decides. Lists are joined and count changes add up.',
	'Start from a mode or rule you’ve added: Inspect shows its whole file.',
	'Character ids are the ones in the game’s file, lower case with no spaces or dashes (taxidermist). Unknown ids are refused.',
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
		about: `The revision of this guide the file was written for (now ${GAME_MODE_REVISION}). Files from revision ${KEPT_FROM_REVISION} on are upgraded as they’re read.`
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
		about: `The games it’s for, each { "id": …, "version": … }: the game’s id (${MAIN_GAME.id}, or the one in a Workshop game’s file) and version (now ${MAIN_GAME.version}).`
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
			'Where the rules come from, the rules page first: each { "title": "…", "url": "https://…" }. May be [].'
	},
	{
		name: 'authors',
		type: 'list of links',
		required: false,
		about:
			'Who made the mode: each { "title": name, "url": a page that names them as its author }. Leave it out when no page does.'
	},
	{
		name: 'ai',
		type: 'true or false',
		required: false,
		about: 'The app’s Helper wrote some of it, so Publish says AI helped.'
	},
	{
		name: 'imported',
		type: 'true or false',
		required: false,
		about: 'Made from a Tabletop Simulator table, so the app doesn’t offer to print it.'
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
		about: 'A game of your own only: its version, 1 or more. Raise it with every change.'
	},
	{
		name: 'fitsFrom',
		type: 'whole number',
		required: false,
		about:
			'A game of your own only: the oldest version whose modes and special rules still work. Raise it when a change could break them. Left out, only this version’s fit.'
	},
	{
		name: 'categories',
		type: 'list of text',
		required: false,
		about:
			'A game of your own only: the kinds of game it is, such as Execution games. New game lists it under each one.'
	},
	{
		name: 'characters',
		type: 'list of characters',
		required: false,
		about:
			'A game of your own only: its characters, each written as in a script. Its team is one of the game’s character types.'
	},
	{
		name: 'scripts',
		type: 'list of scripts',
		required: false,
		about:
			'A game of your own only: its scripts, each { "id": …, "name": …, "author": …, "characters": [ids] }. A game with no scripts plays with all its characters.'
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
			'A game of your own only: its game modes and special rules, each a file like this one without games.'
	},
	{
		name: 'fonts',
		type: 'object',
		required: false,
		about:
			'A game of your own only: its fonts, { "heading": …, "character": …, "ability": … }, each one of the app’s by its id. A font the reader picked always wins.',
		values: FONT_IDS
	},
	{
		name: 'background',
		type: 'object',
		required: false,
		about:
			'A game of your own only: its board’s background, { "name": …, "layers": […] }, 100 KB at most. It shows unless the board’s owner chose another.'
	},
	{
		name: 'game',
		type: 'object',
		required: false,
		about:
			'The parts of a game (below). A game of its own must set every required part. In a mode, each part it sets replaces that part of the game.'
	},
	{
		name: 'group',
		type: 'text',
		required: false,
		about:
			'A special rule only: the rule type it belongs with, such as fabled or loric. Every game it names must have that type.'
	},
	{
		name: 'token',
		type: 'object',
		required: false,
		about:
			'A special rule with a group only: its token on the board, with a script character’s fields, such as ability, image and reminders, but the file’s id, name and type.'
	},
	{
		name: 'switches',
		type: 'list of switches',
		required: false,
		about: `A special rule only: up to ${MAX_SWITCHES} switches under the rule, { "id": …, "name": …, "default": true, "set": …, "add": … }. The rule must work with any mix of them.`
	},
	{
		name: 'rules',
		type: 'rules block',
		required: false,
		about:
			'What the file does in play, written as a character’s rules block, such as setupModifier for count changes or nightWakes for extra wakes.'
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
	id: 'no-taxidermist',
	name: 'No Taxidermist',
	games: [currentGame(MAIN_GAME)],
	sources: [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }],
	setup: { restricted: { banned: ['taxidermist'] } }
};

/** A mode of our own that uses several parts: the guide's long example. */
export const FULL_EXAMPLE = {
	revision: GAME_MODE_REVISION,
	id: 'pick-your-part',
	name: 'Pick your part',
	games: [currentGame(MAIN_GAME)],
	aliases: ['Draft night'],
	sources: [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }],
	authors: [{ title: 'Our group', url: 'https://example.com/about' }],
	about: 'Players take turns picking from a small offer, and the Beast gets two bluffs.',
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
			banned: ['taxidermist'],
			instructions: 'Leave the Taxidermist out, so no one changes character.'
		},
		bluffs: { count: 2, instructions: 'Show the Beast two bluffs.' }
	}
};
