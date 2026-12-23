/**
 * What the Game designer's sections for each kind of game the app runs share: the settings of
 * the file's objects as its reader lists them, and its teams and roles as choices.
 */
import { splitIssue } from '#lib/core/modes/builder.ts';
import type { AlignmentRule } from '#lib/core/data/ruleset/types.ts';
import type { GuideField } from '#lib/core/modes/format-guide.ts';
import type { GuideObject } from '#lib/core/modes/guide-objects.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';

/** Whether a problem at `path` is about the setting at `at`, or something in it. */
export const isWithin = (path: string, at: string): boolean =>
	path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);

/** Makes a kind's sections, each with the problems its `sectionOf` says are shown in it. */
export const sectionsBy =
	<Id extends string>(designer: Designer, sectionOf: (path: string) => Id | undefined) =>
	(id: Id, label: string, icon: IconSlot): DesignerSection => ({
		id,
		label,
		icon,
		problems: designer.shownIssues.filter((i) => sectionOf(splitIssue(i).path) === id).length
	});

/** The settings of one of the file's objects. */
export const fieldsAt = (guide: readonly GuideObject[], path: string): readonly GuideField[] =>
	guide.find((object) => object.path === path)?.fields ?? [];

/** One setting of one of the file's objects; a name the format doesn't have is a bug here. */
export function fieldAt(guide: readonly GuideObject[], path: string, name: string): GuideField {
	const field = fieldsAt(guide, path).find((f) => f.name === name);
	if (!field) throw new Error(`no setting ${path}.${name}`);
	return field;
}

/** The teams and roles of any game the app runs, by id. */
export interface TeamsAndRoles {
	readonly alignments: readonly {
		readonly id: string;
		readonly name: string;
		readonly colour?: AlignmentRule['colour'];
	}[];
	readonly types: readonly {
		readonly id: string;
		readonly one: string;
		readonly many: string;
		readonly alignment?: string;
	}[];
}

/** The game's teams or roles as a drop-down lists them. */
export const teamChoices = ({ alignments }: TeamsAndRoles) =>
	alignments.map(({ id, name }) => ({ value: id, label: name || id }));
export const roleChoices = ({ types }: TeamsAndRoles) =>
	types.map(({ id, one }) => ({ value: id, label: one || id }));
