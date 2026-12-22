/**
 * The special rules inside a script (`_meta.specialRules`, Trevor 2026-12-22: "On with the
 * script"): whole rule files, read as any shared file is, so one that no longer reads is left
 * out and said so, never the whole script.
 */
import type { ScriptProblem } from '#lib/core/data/script.ts';
import type { ScriptMeta } from '#lib/core/data/types.ts';
import { anyGames } from './games.ts';
import { readSpecialRuleFile, stampRevision } from './kept-files.ts';
import type { SpecialRule } from './types.ts';

/** The script's rule files that read, once each, and what is wrong with the others. */
export function readScriptRules(meta: Pick<ScriptMeta, 'specialRules'> | undefined): {
	rules: SpecialRule[];
	problems: ScriptProblem[];
} {
	const rules: SpecialRule[] = [];
	const problems: ScriptProblem[] = [];
	for (const [i, file] of (meta?.specialRules ?? []).entries()) {
		const read = readSpecialRuleFile(file, undefined, anyGames);
		const name = typeof file.name === 'string' && file.name ? file.name : `${i + 1}`;
		if (!read.ok)
			problems.push({
				severity: 'warning',
				where: `Special rule ${name}`,
				message: `Ignored this rule: ${read.issues.join('; ')}.`
			});
		else if (!rules.some((r) => r.id === read.rule.id)) rules.push(read.rule);
	}
	return { rules, problems };
}

/** The special rules inside a script, for a game played with it. */
export const scriptSpecialRules = (
	meta: Pick<ScriptMeta, 'specialRules'> | undefined
): SpecialRule[] => readScriptRules(meta).rules;

/** Rules as a script carries them: whole files, stamped with the format's revision. */
export const scriptRuleFiles = (rules: readonly SpecialRule[]): Record<string, unknown>[] =>
	rules.map((rule) => ({ ...stampRevision(rule) }));
