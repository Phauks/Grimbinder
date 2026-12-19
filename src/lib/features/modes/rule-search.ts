import type { RuleConflict, StackedPick } from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { modeLabel } from './labels.ts';
import { shownAbout } from './own-wording.svelte.ts';

/** Modes and rules whose name, other names or description hold the search term. */
export function matchingRules<T extends StackedPick>(
	rules: readonly T[],
	term: string
): readonly T[] {
	const q = term.trim().toLocaleLowerCase();
	if (!q) return rules;
	return rules.filter((rule) =>
		[rule.name, ...(rule.aliases ?? []), shownAbout(rule) ?? rule.setup.text?.join(' ') ?? '']
			.join(' ')
			.toLocaleLowerCase()
			.includes(q)
	);
}

/** A conflict in plain words: the part both set, or the two that aren't meant to go together. */
export function conflictText(c: RuleConflict, nameOf: (id: string) => string): string {
	const [first, second] = c.ids.map(nameOf);
	return c.part
		? t('modes.conflict', { part: modeLabel('part', c.part) })
		: t('modes.conflictListed', { first, second });
}
