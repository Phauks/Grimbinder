/**
 * Which games the Game designer has parts for, for the screens that open one in it. A kind the
 * app runs that isn't there yet is listed here, and comes off once its designer is built.
 */
import { tableKindOf, type TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import type { AnyGameFile, GameMode, SpecialRule } from '#lib/core/modes/index.ts';

const NOT_YET = ['rooms'] as const satisfies readonly TableKindId[];
export type NotYetDesigned = (typeof NOT_YET)[number];

/** Whether the Game designer can open this game, mode or special rule. */
export function inDesigner(file: AnyGameFile | GameMode | SpecialRule): boolean {
	const kind = file.kind === 'game' ? tableKindOf(file.game) : undefined;
	return !kind || !NOT_YET.some((one) => one === kind);
}
