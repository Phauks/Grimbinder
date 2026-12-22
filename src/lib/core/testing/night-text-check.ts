import { OFFICIAL_RULES } from '#lib/core/data/rules/index.ts';
import type { Character, CharacterId } from '#lib/core/data/types.ts';
import type { PlaceholderKey } from '#lib/core/rules/night/night-text.ts';

const keyOf = (id: CharacterId, night: 'first' | 'other'): PlaceholderKey => `${id}:${night}`;

/**
 * Problems with the `:reminder:` mapping against TPI's data: a night text whose
 * `:reminder:`s are not all mapped, a mapping for text that has a different number (or
 * none), and a token that is not one of the character's own. Empty when all is well; the
 * rules coverage check (`npm run check:rules-coverage`) fails otherwise.
 */
export function placeholderProblems(
	characters: readonly Pick<
		Character,
		'id' | 'reminders' | 'remindersGlobal' | 'firstNightReminder' | 'otherNightReminder'
	>[]
): string[] {
	const problems: string[] = [];
	const seen = new Set<string>();
	for (const c of characters) {
		const own = new Set([...c.reminders, ...c.remindersGlobal]);
		for (const night of ['first', 'other'] as const) {
			const text = night === 'first' ? c.firstNightReminder : c.otherNightReminder;
			const count = text?.match(/:reminder:/g)?.length ?? 0;
			const key = keyOf(c.id, night);
			const mapped = OFFICIAL_RULES.get(c.id)?.reminderPlaceholders?.[night];
			if (mapped) seen.add(key);
			if ((mapped?.length ?? 0) !== count)
				problems.push(
					`${key}: ${count} :reminder: in TPI's text, ${mapped?.length ?? 0} in its rules file`
				);
			for (const p of mapped ?? [])
				for (const t of p.tokens)
					if (!own.has(t.label)) problems.push(`${key}: "${t.label}" is not one of its tokens`);
		}
	}
	for (const [id, rules] of OFFICIAL_RULES)
		for (const night of ['first', 'other'] as const) {
			const key = keyOf(id, night);
			if (rules.reminderPlaceholders?.[night] && !seen.has(key))
				problems.push(`${key}: mapped, but no such character in TPI's data`);
		}
	return problems;
}
