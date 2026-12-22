import type { CharacterId, CharacterType } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { isRuleType, typeOrder, typeWord } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

/** Which corner stack a rule character sits in: one of the game's rule types. */
export type RuleKind = CharacterType;

export interface RuleStack {
	kind: RuleKind;
	/** The stack's name, as the game names the character type. */
	label: string;
	ids: CharacterId[];
}

/** The game's rule types in its order: Clocktower's Fabled, then Loric. */
export const ruleKinds = (ruleset: Ruleset = MAIN_GAME): RuleKind[] =>
	typeOrder(ruleset).filter((type) => isRuleType(ruleset, type));

/**
 * One stack for each of the game's rule types, side by side in the board's corner (Trevor,
 * 2026-10-31: "stack lorics and fabled separately next to each other"), each in the order they
 * were added. An empty stack is left out.
 */
export function ruleStacks(
	ids: readonly CharacterId[],
	characters: CharacterLookup,
	ruleset: Ruleset = MAIN_GAME
): RuleStack[] {
	return ruleKinds(ruleset)
		.map((kind) => ({
			kind,
			label: typeWord(ruleset, kind).many,
			ids: ids.filter((id) => kindOf(id, characters, ruleset) === kind)
		}))
		.filter((stack) => stack.ids.length > 0);
}

/** A rule character's stack; one of no rule type of the game goes in the first. */
export function kindOf(
	id: CharacterId,
	characters: CharacterLookup,
	ruleset: Ruleset = MAIN_GAME
): RuleKind {
	const kinds = ruleKinds(ruleset);
	const type = characters.get(id)?.type;
	return type !== undefined && kinds.includes(type) ? type : (kinds[0] ?? 'fabled');
}
