/**
 * Special rules people add themselves, as custom game modes are (custom-modes.svelte.ts): a
 * rule file pasted or uploaded in Import, checked with parseSpecialRule and kept on this
 * device. The key carries a version; a stored rule that no longer reads is dropped.
 *
 * The app's own rules are moving to the Workshop (Trevor, 2026-12-23), so a rule added here may
 * have a built-in one's id: it takes that rule's place until it is deleted.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { readSpecialRuleFile, stampRevision } from '#lib/core/modes/kept-files.ts';
import { SPECIAL_RULES, specialRuleById, type SpecialRule } from '#lib/core/modes/index.ts';
import { heldRules } from './held-picks.ts';
import { itemTests } from './item-tests.svelte.ts';

const KEY = 'grim-games:custom-rules:v1';

function read(): SpecialRule[] {
	const raw = readStored(KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((r) => {
		const parsed = readSpecialRuleFile(r);
		return parsed.ok ? [parsed.rule] : [];
	});
}

let list = $state.raw<SpecialRule[]>(read());

/** Account sync's hook (game-files-sync.svelte.ts): told of every change made here. */
let onChange: ((before: readonly SpecialRule[], next: readonly SpecialRule[]) => void) | undefined;

function write(next: SpecialRule[], { fromAccount = false } = {}) {
	const before = list;
	list = next;
	if (!fromAccount) onChange?.(before, next);
	// Storage blocked: the rule stays for this visit only.
	// The stored copy carries the format revision; the list holds what was read.
	writeStored(KEY, next.map(stampRevision));
}

export const customRules = {
	get list(): readonly SpecialRule[] {
		return list;
	},
	/** Saves a checked rule file, replacing one of the same id. */
	add(value: unknown, known?: ReadonlySet<CharacterId>) {
		const parsed = readSpecialRuleFile(value, known);
		if (!parsed.ok) return parsed;
		write([...list.filter((r) => r.id !== parsed.rule.id), parsed.rule]);
		return parsed;
	},
	remove(id: string): void {
		write(list.filter((r) => r.id !== id));
		itemTests.set(id, undefined);
	},
	/** Shows the account's rules here (account sync); never sent back. */
	show(next: SpecialRule[]): void {
		write(next, { fromAccount: true });
	},
	/** Account sync follows every change made here. */
	onChange(listener: (before: readonly SpecialRule[], next: readonly SpecialRule[]) => void): void {
		onChange = listener;
	}
};

/** The app's own rules, less those a rule added on this device takes the place of. */
export function builtInRules(): readonly SpecialRule[] {
	return SPECIAL_RULES.filter((rule) => !list.some((own) => own.id === rule.id));
}

/** One added on this device, a built-in rule, or one a game of one's own comes with. */
export function findRule(id: string): SpecialRule | undefined {
	const own = list.find((r) => r.id === id) ?? specialRuleById(id);
	return own ?? heldRules().find((r) => r.id === id);
}

/** Built-in rules then this device's own, for New game's Special rules. */
export function allRules(): readonly SpecialRule[] {
	return [...builtInRules(), ...list];
}
