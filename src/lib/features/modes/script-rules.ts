/**
 * The rules a script brings, as Modes and rules lists them under From this script (Trevor,
 * 2026-12-22: "On with the script"): its own lines as one rule, then each special rule file in
 * it. They are on while the script is chosen; only the ones switched off are remembered, and
 * only for that script, so choosing another starts with all of its own on.
 */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { ownScriptText } from '#lib/core/data/script-rules.ts';
import type { ScriptMeta } from '#lib/core/data/types.ts';
import {
	currentGame,
	SPECIAL_RULE_FORMAT,
	specialRuleById,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { scriptSpecialRules } from '#lib/core/modes/script-files.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { choicesOf, type SwitchChoices } from './rule-switches.ts';

/** The row for the script's own lines, which are the script's and never a rule file. */
export const SCRIPT_TEXT = 'script-text';

/** The script's own lines as a rule: listed and switched like one, never kept in the game. */
export const scriptTextRule = (lines: readonly string[], ruleset: Ruleset): SpecialRule => ({
	kind: 'special-rule',
	format: SPECIAL_RULE_FORMAT,
	id: SCRIPT_TEXT,
	name: t('modes.scriptText'),
	games: [currentGame(ruleset)],
	sources: [],
	setup: { text: [...lines] }
});

/**
 * Everything the scripts bring, once each (a game of several towns has several scripts).
 * `added`: the lines modes and rules put among the script's own. A rule the app has built in is
 * the app's copy, which has its switches.
 */
export function rulesFromScripts(
	metas: readonly (ScriptMeta | undefined)[],
	ruleset: Ruleset,
	added: readonly string[] = []
): SpecialRule[] {
	const lines = [...new Set(metas.flatMap((meta) => ownScriptText(meta, added).lines))];
	const files = new Map(
		metas
			.flatMap(scriptSpecialRules)
			.filter((rule) => rule.id !== SCRIPT_TEXT)
			.map((rule) => [rule.id, specialRuleById(rule.id) ?? rule])
	);
	return [...(lines.length ? [scriptTextRule(lines, ruleset)] : []), ...files.values()];
}

/** How the scripts set the switches of the built-in rules they bring. */
export const scriptSwitches = (metas: readonly (ScriptMeta | undefined)[]): SwitchChoices =>
	choicesOf(metas.flatMap(scriptSpecialRules), specialRuleById);

/** The rules of one script (or set of scripts) that were switched off. */
export interface RulesOff {
	/** Which script: its name and what it brings (`rulesKey`). */
	key: string;
	ids: readonly string[];
}

export const rulesKey = (names: readonly string[], brought: readonly SpecialRule[]): string =>
	JSON.stringify([names, brought.map((r) => r.id)]);

/** Of the rules a script brings, the ids that are on. */
export const broughtOn = (
	brought: readonly SpecialRule[],
	key: string,
	off: RulesOff | undefined
): string[] => brought.map((r) => r.id).filter((id) => off?.key !== key || !off.ids.includes(id));
