/**
 * The first night's team info steps (G2, Dec 19 2026 game-agnosticism review): one step for each
 * group of dealt characters whose alignment learns its own players at the start (`informed` in
 * the game file), in the game's type order. Blood on the Clocktower's evil team gives its two,
 * Minion info and Demon info; Werewolf's Werewolves wake together in one; Ultimate Werewolf's
 * Vampires have a step of their own. A step's id is its type's id and `info`, which for
 * Clocktower is the night sheet's own `minioninfo` and `demoninfo`, so those keep TPI's place on
 * the sheet and their own text. Another game's step goes where Minion info would.
 */
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import {
	shownGroups,
	startingAlignment,
	typeRole,
	typeWord
} from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

export interface TeamInfoStep {
	/** `<type>info`: Clocktower's `minioninfo` and `demoninfo`. */
	id: string;
	/** The types whose players wake for it: the group's own and those shown with it. */
	types: string[];
	/** The alignment that learns itself. */
	alignment: string;
	name: string;
	first: string;
	other: string;
}

/** The step id for a group's team info. */
export const teamInfoId = (type: string): string => `${type}info`;

/**
 * Clocktower's own words for its two steps (one sentence per thing to do, each card on its own
 * line: Trevor, 2026-11-06), which no generated text replaces; the types are the game's to name.
 */
const OWN_TEXT: Readonly<Record<string, Pick<TeamInfoStep, 'name' | 'first' | 'other'>>> = {
	minioninfo: {
		name: '{minion_one} info',
		first:
			'Wake the {minion_many} together. Show them the {demon_one}. Show them the other {minion_many}.',
		other:
			'Wake the {minion_many} together. Show them the {demon_one}. Show them the other {minion_many}.'
	},
	demoninfo: {
		name: '{demon_one} info',
		first: 'Wake the {demon_one}. Show them their {minion_many}.',
		other: 'Wake the {demon_one}. Show them their {minion_many}.'
	}
};

/** What Demon info says of the Demon's bluffs, on the first night. */
const bluffLine = (count: number): string =>
	count === 0
		? ''
		: count === 1
			? ' Show them 1 good character not in play as a bluff.'
			: ` Show them ${count} good characters not in play as bluffs.`;

/**
 * The game's team info steps, in its type order; none in a game where no team learns itself.
 * `bluffs` is how many the Demon learns, when a mode or rule sets its own number.
 */
export function teamInfoSteps(
	ruleset: Ruleset = MAIN_GAME,
	bluffs: number = ruleset.night.bluffs ?? 0
): TeamInfoStep[] {
	const informed = new Set(ruleset.alignments.filter((a) => a.informed).map((a) => a.id));
	return shownGroups(ruleset).flatMap(({ type, members }) => {
		const alignment = startingAlignment(ruleset, type);
		if (alignment === undefined || !informed.has(alignment)) return [];
		if ((typeRole(ruleset, type) ?? 'dealt') !== 'dealt') return [];
		const id = teamInfoId(type);
		const word = typeWord(ruleset, type);
		const text = `Wake the ${word.many} together. Show them who is on their team.`;
		const own = OWN_TEXT[id] ?? { name: `${word.one} info`, first: text, other: text };
		return [
			{
				id,
				types: members,
				alignment,
				name: inTypeWords(own.name, ruleset),
				first: inTypeWords(own.first, ruleset) + (id === 'demoninfo' ? bluffLine(bluffs) : ''),
				other: inTypeWords(own.other, ruleset)
			}
		];
	});
}

/** The main game's own steps: Clocktower's Minion info, then Demon info. */
export const MAIN_TEAM_INFO: readonly TeamInfoStep[] = teamInfoSteps(MAIN_GAME);

/** One of the game's team info steps, by id. */
export function teamInfoStep(steps: readonly TeamInfoStep[], id: string): TeamInfoStep | undefined {
	return steps.find((s) => s.id === id);
}

/**
 * "Minion or Demon info", for a reason none are tonight: the steps' names with " info" said once.
 */
export function teamInfoWords(steps: readonly TeamInfoStep[]): string {
	const names = steps.map((s) => s.name.replace(/ info$/, ''));
	return names.length ? `${names.join(' or ')} info` : 'team info';
}
