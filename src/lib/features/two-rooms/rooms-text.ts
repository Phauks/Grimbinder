/**
 * A game of two rooms in words: its cards and sides as its file names them, and why a game can't
 * start yet.
 */
import { NEITHER, ROUND_SECONDS } from '#lib/core/data/ruleset/read-rooms.ts';
import {
	cardOf,
	planFrom,
	planOf,
	type RoomsParts,
	type RoomsRules
} from '#lib/core/two-rooms/rules.ts';
import { setupProblem, type TwoRoomsSetup } from '#lib/core/two-rooms/two-rooms.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export const cardName = (rules: RoomsParts, id: string): string => cardOf(rules, id)?.one ?? id;

/** A side's name, or the answer that no side won. */
export const sideName = ({ alignments }: RoomsParts, id: string): string =>
	id === NEITHER ? t('two-rooms.neither') : (alignments.find((side) => side.id === id)?.name ?? id);

/** Why `setup` can't start with `players` players, in words; none when it can. */
export function setupProblemText(
	rules: RoomsRules,
	players: number,
	setup: TwoRoomsSetup
): string | undefined {
	switch (setupProblem(rules, players, setup)) {
		case 'players':
			return t('two-rooms.problem.players', {
				game: rules.name,
				least: rules.setup.min,
				most: rules.setup.max
			});
		case 'rounds': {
			const plan = planOf(rules, setup.rounds);
			return t('two-rooms.problem.rounds', {
				rounds: setup.rounds,
				count: plan ? planFrom(rules, plan) : rules.setup.min
			});
		}
		case 'clock':
			return t('two-rooms.problem.clock', {
				least: ROUND_SECONDS.min,
				most: ROUND_SECONDS.max / 60
			});
		case 'extras':
			return t('two-rooms.problem.extras');
		default:
			return undefined;
	}
}
