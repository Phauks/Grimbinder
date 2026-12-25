import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { pickHistory } from './pick-history.ts';

const know = { characterId: 'censustaker', label: 'Know' };
const cast = ['censustaker', 'cardcounter', 'pianoplayer', 'hiredhand', 'outlaw'];
const seatsAndNights = (picks: readonly { seatId: string; night: number }[]) =>
	picks.map((p) => ({ seatId: p.seatId, night: p.night }));

describe('pickHistory', () => {
	it('lists each pick in the order made, with its night', () => {
		const s = scenario(cast)
			.reminder('cardcounter', 'censustaker', 'Know')
			.newDay()
			.dusk()
			.moves('censustaker', 'Know', 'hiredhand')
			.newDay()
			.dusk();
		const past = s.pastPicks();
		expect(past.tonight).toBe(3);
		expect(seatsAndNights(past.of(know))).toEqual([
			{ seatId: s.seat('cardcounter'), night: 1 },
			{ seatId: s.seat('hiredhand'), night: 2 }
		]);
	});

	it('leaves out tonight’s picks', () => {
		const s = scenario(cast)
			.reminder('cardcounter', 'censustaker', 'Know')
			.newDay()
			.dusk()
			.moves('censustaker', 'Know', 'hiredhand');
		expect(seatsAndNights(s.pastPicks().of(know))).toEqual([
			{ seatId: s.seat('cardcounter'), night: 1 }
		]);
	});

	it('counts a copy moved twice in one night once, where it ended up', () => {
		const s = scenario(cast)
			.reminder('cardcounter', 'censustaker', 'Know')
			.moves('censustaker', 'Know', 'pianoplayer')
			.newDay()
			.dusk();
		expect(
			s
				.pastPicks()
				.of(know)
				.map((p) => p.seatId)
		).toEqual([s.seat('pianoplayer')]);
	});

	it('keeps each copy of a character apart when the token names its owner', () => {
		const s = scenario(cast).reminder('cardcounter', 'censustaker', 'Know').newDay().dusk();
		expect(s.pastPicks().of({ ...know, ownerSeatId: s.seat('pianoplayer') })).toEqual([]);
		expect(s.pastPicks().of(know)).toHaveLength(1);
	});

	it('ignores undone picks', () => {
		const s = scenario(cast).reminder('cardcounter', 'censustaker', 'Know').newDay();
		const undone = { ...s.session.log, cursor: 1 };
		expect(pickHistory(undone).of(know)).toEqual([]);
	});

	it('keeps the character a picked player had then', () => {
		const s = scenario(cast)
			.reminder('cardcounter', 'censustaker', 'Know')
			.newDay()
			.becomes('cardcounter', 'outlaw')
			.dusk();
		const [pick] = s.pastPicks().of(know);
		expect(pick.game.seats[pick.seatId].characterId).toBe('cardcounter');
	});
});
