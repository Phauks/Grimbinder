/**
 * The first night's team info steps (G2, Dec 19 2026 game-agnosticism review): one step for each
 * group of dealt characters whose alignment learns its own players at the start (`informed` in
 * the game file), in the game's type order. Blood on the Clocktower's evil team gives its two,
 * Minion info and Demon info; Werewolf's Werewolves wake together in one; Ultimate Werewolf's
 * Vampires have a step of their own. A step's id is its type's id and `info`, which for
 * Clocktower is the night sheet's own `minioninfo` and `demoninfo`, so those keep TPI's place on
 * the sheet and their own text. Another game's step goes where Minion info would.
 */
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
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
 * line: Trevor, 2026-11-06), which no generated text replaces.
 */
const OWN_TEXT: Readonly<Record<string, Pick<TeamInfoStep, 'name' | 'first' | 'other'>>> = {
	minioninfo: {
		name: 'Minion info',
		first: 'Wake the Minions together. Show them the Demon. Show them the other Minions.',
		other: 'Wake the Minions together. Show them the Demon. Show them the other Minions.'
	},
	demoninfo: {
		name: 'Demon info',
		first:
			'Wake the Demon. Show them their Minions. Show them 3 good characters not in play as bluffs.',
		other: 'Wake the Demon. Show them their Minions.'
	}
};

/** The game's team info steps, in its type order; none in a game where no team learns itself. */
export function teamInfoSteps(ruleset: Ruleset = MAIN_GAME): TeamInfoStep[] {
	const informed = new Set(ruleset.alignments.filter((a) => a.informed).map((a) => a.id));
	return shownGroups(ruleset).flatMap(({ type, members }) => {
		const alignment = startingAlignment(ruleset, type);
		if (alignment === undefined || !informed.has(alignment)) return [];
		if ((typeRole(ruleset, type) ?? 'dealt') !== 'dealt') return [];
		const id = teamInfoId(type);
		const word = typeWord(ruleset, type);
		const text = `Wake the ${word.many} together. Show them who is on their team.`;
		return [
			{
				id,
				types: members,
				alignment,
				...(OWN_TEXT[id] ?? { name: `${word.one} info`, first: text, other: text })
			}
		];
	});
}

/** Clocktower's two steps, Minion info then Demon info. */
export const CLOCKTOWER_TEAM_INFO: readonly TeamInfoStep[] = teamInfoSteps(BOTC);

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
