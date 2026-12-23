/**
 * A special rule's own switches (Trevor, 2026-10-22: "add setting for +1"): choices the
 * Storyteller makes about one rule, listed under it wherever rules are switched on. They are
 * part of the rule's file, so a rule from the Workshop brings its own (Trevor, 2026-12-23,
 * special rules as Workshop items). A switch says what the file becomes with it on: `set`
 * replaces fields, `add` puts entries at the end of lists. It is data, never code, and the
 * rule with any mix of its switches on must still read as a rule (`parseSpecialRule`).
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { RuleSwitch, SpecialRule } from './types.ts';

/** The Storyteller's switch choices, by `ruleId:switchId`; a missing one is its default. */
export type SwitchChoices = Readonly<Record<string, boolean>>;

/**
 * The most switches one rule may have: every mix of them is checked when a file is read, and
 * tried when a kept rule's choices are read back (`choicesOf`).
 */
export const MAX_SWITCHES = 6;

/** The parts of a file a switch may change. */
const CHANGED = ['setup', 'rules'] as const;

type Fields = Record<string, unknown>;

/** `into` with every field of `set`: an object's fields one by one, anything else whole. */
function merged(into: unknown, set: Fields): Fields {
	const out: Fields = isObject(into) ? { ...into } : {};
	for (const [key, value] of Object.entries(set))
		out[key] = isObject(value) ? merged(out[key], value) : value;
	return out;
}

/** `into` with each list of `add` at the end of its own. */
function appended(into: unknown, add: Fields): Fields {
	const out: Fields = isObject(into) ? { ...into } : {};
	for (const [key, value] of Object.entries(add)) {
		const now = out[key];
		if (Array.isArray(value))
			out[key] = [...(Array.isArray(now) ? (now as unknown[]) : []), ...(value as unknown[])];
		else if (isObject(value)) out[key] = appended(now, value);
	}
	return out;
}

/** The file with these switches on, in the file's order: a later one has the last word. */
export function withSwitches(file: Fields, on: readonly Pick<RuleSwitch, 'set' | 'add'>[]): Fields {
	const out = { ...file };
	for (const { set, add } of on)
		for (const part of CHANGED) {
			if (set?.[part]) out[part] = merged(out[part], set[part] as Fields);
			if (add?.[part]) out[part] = appended(out[part], add[part] as Fields);
		}
	return out;
}

/** Every mix of a list's switches, none first. */
export const mixesOf = <T>(switches: readonly T[]): T[][] =>
	Array.from({ length: 1 << switches.length }, (_, bits) =>
		switches.filter((_sw, i) => (bits & (1 << i)) !== 0)
	);

/** Whether a rule's switch is on. */
export const switchOn = (choices: SwitchChoices, ruleId: string, sw: RuleSwitch): boolean =>
	choices[`${ruleId}:${sw.id}`] ?? sw.default ?? false;

/** A rule with its switches settled one way: the copy a game keeps has none left to flip. */
function settled({ switches, ...rule }: SpecialRule, on: readonly RuleSwitch[]): SpecialRule {
	return switches ? (withSwitches(rule, on) as unknown as SpecialRule) : rule;
}

/** The rule as the game plays it, with its switches applied. */
export const switched = (rule: SpecialRule, choices: SwitchChoices): SpecialRule =>
	settled(
		rule,
		(rule.switches ?? []).filter((sw) => switchOn(choices, rule.id, sw))
	);

/** The rule's file with its switches standing as chosen, for a script to bring it that way. */
export function withDefaults(rule: SpecialRule, choices: SwitchChoices): SpecialRule {
	if (!rule.switches) return rule;
	const switches = rule.switches.map((sw) => ({ ...sw, default: switchOn(choices, rule.id, sw) }));
	return { ...rule, switches };
}

/** How each rule's file has its own switches: a script's copy keeps what its author chose. */
export const defaultsOf = (rules: readonly SpecialRule[]): SwitchChoices =>
	Object.fromEntries(
		rules.flatMap((rule) =>
			(rule.switches ?? []).map((sw) => [`${rule.id}:${sw.id}`, sw.default ?? false])
		)
	);

/**
 * The switch choices a game's kept rules were made with, read back from the rules themselves
 * (a game keeps each rule as switched), so Character selection's Special rules shows them as
 * they were set. A rule whose file is gone keeps its defaults.
 */
export function choicesOf(
	rules: readonly SpecialRule[],
	find: (id: string) => SpecialRule | undefined
): SwitchChoices {
	const out: Record<string, boolean> = {};
	for (const rule of rules) {
		const base = find(rule.id);
		const switches = base?.switches ?? [];
		if (!base || !switches.length) continue;
		const kept = JSON.stringify(rule);
		const on = mixesOf(switches).find((mix) => JSON.stringify(settled(base, mix)) === kept);
		if (!on) continue;
		for (const sw of switches) {
			const now = on.includes(sw);
			if (now !== (sw.default ?? false)) out[`${rule.id}:${sw.id}`] = now;
		}
	}
	return out;
}
