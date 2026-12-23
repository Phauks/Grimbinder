import type { CombinedSetup } from '#lib/core/modes/index.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { STANDARD, standardAbout } from '#lib/core/modes/index.ts';
import { customGames } from './custom-games.svelte.ts';

/**
 * Built-in mode descriptions Trevor has approved (2026-10-18: "You write game mode
 * descriptions, but I will verify them"). Each entry is the exact text he approved, so a
 * description shows to everyone only while it still matches; any later edit hides it behind
 * our own wording setting again until he approves the new text.
 */
export const APPROVED_ABOUT: Readonly<Record<string, string>> = {
	// Trevor's own wording, 2026-10-19.
	standard: 'Normal rules for Blood on the Clocktower',
	// Trevor's own wording, 2026-10-18.
	'sushi-buffet':
		'Each Player can select from three drafted characters, players can select their character, or mulligan into a new set of two drafted characters, where they once again can select their character, or mulligan into the final character. The demon gets no bluffs.',
	'two-towns-and-a-boomdandy':
		'Two towns play side by side, each with its own Storyteller and script. Each day some players move to the other town. The game ends if both demons are killed, or 5 days pass. If both demons have been killed, good wins; if both demons are alive, evil wins; if one demon is dead and one is alive, the evil team wins if the boomdandy is alive and in the same town as the living mayor.',
	// Approved 2026-10-24 ("Approved"), after reading the drafts in the World Cup thread.
	'flesh-and-bone':
		'A campaign of games with the Flesh and Bone Fabled. Characters executed in one game are out for the rest of the campaign and replaced on the next script.',
	'two-games-at-once':
		'The same players play two scripts at the same time, with a character in each game. No one may be the Demon in both.',
	'whale-buffet':
		'Every character is on the script. Each player draws only a character type, then chooses any character of that type to play.',
	// Approved 2026-12-19 ("It's fine").
	teensyville:
		'Smaller scripts for 5 or 6 players: six Townsfolk, two Outsiders, two Minions and two Demons.'
};

/** Whether a built-in mode's description is the text Trevor approved. */
export function aboutApproved(modeId: string, about: string | undefined): boolean {
	if (about === undefined) return false;
	// Standard's is the same wording for every game, naming the game (standardFor).
	if (
		modeId === STANDARD.id &&
		[...ALL_RULESETS, ...customGames.list].some((g) => standardAbout(g.name) === about)
	)
		return true;
	return APPROVED_ABOUT[modeId] === about;
}

/**
 * Built-in Storyteller instructions Trevor has approved, by mode id and the part's
 * path (`whale-buffet:setup.ruleChanges[0]`), each the exact text, as descriptions are.
 * Trevor reviewed the drafts of 2026-10-19 (game-modes/storyteller-instructions.md in the
 * project files) and sent them back the same day, rewording some. The line he took out
 * (Whale Buffet's information) stays hidden.
 */
export const APPROVED_INSTRUCTIONS: Readonly<Record<string, string>> = {
	'flesh-and-bone:setup.forced':
		'Put the Flesh and Bone Fabled in play. It is homebrew, so its ability is on its own page, not in the app.',
	'flesh-and-bone:setup.ruleChanges[0]':
		'The Choirboy and Huntsman work differently once the King or Damsel is out of the campaign. The rules page says how.',
	'sushi-buffet:setup.bluffs': 'The Demon receives no bluffs.',
	'sushi-buffet:setup.assignment':
		'Each player is offered 3 characters, of any types, and keeps one, or refuses them for 2 new ones, then for a last one. Characters not selected may be recycled; that is the Storyteller’s choice.',
	'two-towns-and-a-boomdandy:setup.ruleChanges[0]':
		'If the Leviathan and the Mayor are alive on day 5 and no execution occurs, good wins.',
	'two-towns-and-a-boomdandy:setup.information[0]':
		'When evil outnumber the living good in a town, a good player in that town learns it.',
	'two-towns-and-a-boomdandy:setup.daySteps[0]':
		'Each day the town nominates a representative, who decides which players to send to the other town: 3 after day 1, 2 after days 2 and 3, and 1 after days 4 and 5.',
	'two-towns-and-a-boomdandy:setup.winConditions':
		'The game ends when both Demons are dead, and good wins, or after day 5. Then evil wins if both Demons are alive, or if one is and the living Boomdandy is in the same town as the living Mayor; otherwise good wins.',
	'whale-buffet:setup.setupModifiers':
		'Only the Bounty Hunter’s setup effect applies; for example, a Baron adds no Outsiders.',
	'whale-buffet:setup.assignment':
		'The bag deals each player only a character type. On the first night each player chooses a character of that type. You may ask a player to reconsider their choice.',
	'whale-buffet:setup.duplicates':
		'Players may choose the same character. You may make the extra copies drunk.',
	'whale-buffet:setup.bluffs': 'The Demon receives no bluffs.'
};

/** Whether a built-in instruction is text Trevor approved for that part. */
export function instructionApproved(key: string, text: unknown): boolean {
	return APPROVED_INSTRUCTIONS[key] !== undefined && APPROVED_INSTRUCTIONS[key] === text;
}

/**
 * A mode's parts as Inspect shows them: Storyteller instructions Trevor hasn't approved are
 * left out (the whole file still has them). `ownWording` shows every one.
 */
export function shownParts(
	modeId: string,
	setup: CombinedSetup,
	ownWording: boolean
): CombinedSetup {
	if (ownWording) return setup;
	const shown = (path: string, item: unknown): unknown => {
		if (typeof item !== 'object' || item === null || !('instructions' in item)) return item;
		const { instructions, ...rest } = item as { instructions: unknown };
		return instructionApproved(`${modeId}:${path}`, instructions) ? item : rest;
	};
	return Object.fromEntries(
		Object.entries(setup).map(([part, value]) => [
			part,
			Array.isArray(value)
				? value.map((item, i) => shown(`setup.${part}[${i}]`, item))
				: shown(`setup.${part}`, value)
		])
	) as CombinedSetup;
}
