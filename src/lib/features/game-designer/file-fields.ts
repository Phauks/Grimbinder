import { topFields } from '#lib/core/modes/builder.ts';
import type { GuideField } from '#lib/core/modes/format-guide.ts';
import type { Designer } from './designer.svelte.ts';

/** Fields only a game of one's own has. */
const GAME_ONLY = new Set(['version', 'fitsFrom', 'categories']);
/**
 * A rule's group and token make it a Fabled or Loric (M103), and its switches are its own choices
 * on New game; a mode or game has none of them.
 */
const RULE_ONLY = new Set(['group', 'token', 'switches']);
/** Fields only a game a host runs has. */
const HOSTED_ONLY = new Set(['rules', 'unconfirmed']);
/** What everyone fills in, under Details; the rest is for someone writing files, under Advanced. */
const DETAILS = new Set(['name', 'about', 'categories', 'sources', 'authors', 'group']);

/** The file's own fields as its kind has them; the game it is for has a drop-down of its own. */
export function fileFields(d: Pick<Designer, 'kind' | 'tableKind'>): {
	details: GuideField[];
	advanced: GuideField[];
} {
	const fields = topFields().filter(
		({ name }) =>
			name !== 'games' &&
			(!d.tableKind || !HOSTED_ONLY.has(name)) &&
			(!GAME_ONLY.has(name) || d.kind === 'game') &&
			(!RULE_ONLY.has(name) || d.kind === 'special-rule')
	);
	return {
		details: fields.filter((f) => DETAILS.has(f.name)),
		advanced: fields.filter((f) => !DETAILS.has(f.name))
	};
}
