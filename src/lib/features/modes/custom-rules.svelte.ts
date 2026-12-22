/**
 * Special rules people add themselves, as custom game modes are (custom-modes.svelte.ts): a
 * rule file pasted or uploaded in Import, checked with parseSpecialRule and kept on this
 * device. The key carries a version; a stored rule that no longer reads is dropped.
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
		return parsed.ok && !specialRuleById(parsed.rule.id) ? [parsed.rule] : [];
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
		if (specialRuleById(parsed.rule.id))
			return { ok: false as const, issues: ['id: is a built-in rule; give your rule its own id'] };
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

/** A built-in rule, one added on this device, or one a game of one's own comes with. */
export function findRule(id: string): SpecialRule | undefined {
	const own = specialRuleById(id) ?? list.find((r) => r.id === id);
	return own ?? heldRules().find((r) => r.id === id);
}

/** Built-in rules then this device's own, for New game's Special rules. */
export function allRules(): readonly SpecialRule[] {
	return [...SPECIAL_RULES, ...list];
}
