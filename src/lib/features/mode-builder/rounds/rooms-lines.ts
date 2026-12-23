/** The steps and checks of the tests of a game of two rooms, in words (`round-lines.ts`). */
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import type { RoomsFormId } from '#lib/core/item-tests/rooms-forms.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from '../test-table.ts';
import { countOf, probeLine, seatName, teamName } from '../test-words.ts';

export function roomsLine(
	id: RoomsFormId,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable,
	/** An answer of the game's own, by its name. */
	option: (id: unknown) => string
): string {
	const seat = seatName(v.seat ?? v[id], test);
	const seats = Array.isArray(v.seats) ? v.seats.map((ref) => seatName(ref, test)) : [];
	const team = teamName(v.team, table);
	switch (id) {
		case 'begins':
		case 'timeUp':
		case 'swaps':
		case 'ends':
			return t(`rooms-tests.step.${id}`);
		case 'inRoom1':
		case 'hostages':
			return t(`rooms-tests.step.${id}`, {
				seats: seats.length ? intl.list(seats) : t('common.none')
			});
		case 'leads':
			return t('rooms-tests.step.leads', { seat });
		case 'points':
			return t('rooms-tests.step.points', { seat, other: seatName(v.pointsTo, test) });
		case 'predicts':
			return t('rooms-tests.step.predicts', { seat, team });
		case 'sideWins':
			return t('rooms-tests.check.sideWins', { team });
		case 'seatWins':
			return t('rooms-tests.check.seatWins', { seats: seat });
		case 'inRoom':
			return t('rooms-tests.check.inRoom', { seat, room: String(v.room) });
		case 'leadsRoom1':
		case 'leadsRoom2':
			return t(`rooms-tests.check.${id}`, { seat });
		case 'isNow':
			return t('rooms-tests.check.isNow', { phase: option(v.phase) });
		case 'isRound':
			return t('rooms-tests.check.isRound', { round: String(v.round) });
		case 'isOnSide':
			return t('rooms-tests.check.isOnSide', { seat, team });
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'canPlay':
			return t(v.can ? 'rooms-tests.check.canPlay' : 'rooms-tests.check.cannotPlay', {
				count: String(v.players)
			});
		case 'probe':
			return probeLine(v, test);
	}
}
