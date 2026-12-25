/**
 * Abilities the Storyteller records on a seat without changing its character (`Seat.abilities`):
 * one the player's own `gainedFrom` character gave them, held while their own ability works,
 * and one given by hand (no `via`), which always counts. Both are listed by `abilityHolders`
 * and wake at the held character's place in the night order.
 *
 * Wiki: Jack of All Trades (once per game, at night, the
 * Jack of All Trades may pick a good character and gain its ability; drunk or poisoned, they have
 * no ability)
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import type { Game, HeldAbility, SeatId } from '#lib/core/model/types.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import {
	abilitiesOfSeat,
	abilityHolders,
	heldAbilitiesOf,
	withGainedSteps
} from './gained-abilities.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';

const script: Script = {
	meta: { name: 'Given' },
	entries: [
		'jackofalltrades',
		'hypnotist',
		'cardcounter',
		'matchmaker',
		'outlaw',
		'apothecary',
		'pianoplayer'
	].map((id) => ({ kind: 'official' as const, id }))
};

/** `game` with `held` recorded on `seatId`, as the Give ability picker writes it. */
const holding = (game: Game, seatId: SeatId, held: HeldAbility): Game => ({
	...game,
	seats: {
		...game.seats,
		[seatId]: { ...game.seats[seatId], abilities: [...(game.seats[seatId].abilities ?? []), held] }
	}
});

/** Tonight's (an other night's) steps with gained steps added, and the sheet order used. */
function otherNight(s: Scenario, game: Game) {
	const data = testGameData();
	const inPlay = game.seating.flatMap((id) => {
		const c = s.characters.get(game.seats[id].characterId ?? '');
		return c ? [c] : [];
	});
	const order = data.nightSheet.otherNight;
	const steps = nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 5 }).steps;
	return { order, steps: withGainedSteps(steps, game, s.characters, 'other', order) };
}

/** Whether the step for `characterId`'s ability sits at that character's place on the sheet. */
function atPlaceOf(
	steps: readonly { id: string }[],
	order: readonly string[],
	index: number,
	characterId: CharacterId
): boolean {
	const place = order.indexOf(characterId);
	const sheet = (i: number) => order.indexOf(steps[i]?.id ?? '');
	const before = steps.slice(0, index).every((_, i) => sheet(i) < place);
	const after = index + 1 >= steps.length || sheet(index + 1) > place || sheet(index + 1) < 0;
	return before && after;
}

describe('an ability given without changing the character', () => {
	// Seat 0 the Jack of All Trades, 1 the Card Counter, 2 the Piano Player, 3 the Outlaw, 4 the Apothecary.
	const s = scenario(['jackofalltrades', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'], {
		script
	}).newDay();
	const jackofalltrades = s.seat('jackofalltrades');
	const hypnotist = holding(s.game, jackofalltrades, {
		characterId: 'hypnotist',
		via: 'jackofalltrades'
	});

	it('lets a Jack of All Trades who chose the Hypnotist wake at its step', () => {
		// The Jack of All Trades's page: they gain the chosen good character's ability.
		expect(abilityHolders(hypnotist, 'hypnotist', s.characters)).toEqual([jackofalltrades]);
		expect(abilitiesOfSeat(hypnotist, jackofalltrades, s.characters)).toContainEqual({
			characterId: 'hypnotist',
			how: 'held',
			via: 'jackofalltrades'
		});
		expect(heldAbilitiesOf(hypnotist, jackofalltrades, s.characters)).toEqual([
			{ characterId: 'hypnotist', via: 'jackofalltrades', works: true }
		]);
		const { steps, order } = otherNight(s, hypnotist);
		const at = steps.findIndex((step) => step.gained?.characterId === 'hypnotist');
		expect(steps[at]).toMatchObject({
			character: { id: 'jackofalltrades' },
			gained: { seatId: jackofalltrades, via: 'jackofalltrades', status: 'has-ability' }
		});
		expect(atPlaceOf(steps, order, at, 'hypnotist')).toBe(true);
	});

	it('takes it away while that Jack of All Trades is poisoned, but they still wake for it', () => {
		// The Jack of All Trades's page: drunk or poisoned, they have no ability.
		const poisoned = holding(s.poisoned('jackofalltrades').game, jackofalltrades, {
			characterId: 'hypnotist',
			via: 'jackofalltrades'
		});
		expect(abilityHolders(poisoned, 'hypnotist', s.characters)).toEqual([]);
		expect(heldAbilitiesOf(poisoned, jackofalltrades, s.characters)[0]?.works).toBe(false);
		// The Storyteller acts like they have it (Trevor, 2026-11-19: "Even if drunk or poisoned").
		const { steps } = otherNight(s, poisoned);
		expect(steps.some((step) => step.gained?.characterId === 'hypnotist')).toBe(true);
	});

	it("doesn't count a Jack of All Trades entry on a seat that isn't the Jack of All Trades", () => {
		const cardcounter = s.seat('cardcounter');
		const wrong = holding(s.game, cardcounter, {
			characterId: 'hypnotist',
			via: 'jackofalltrades'
		});
		expect(abilityHolders(wrong, 'hypnotist', s.characters)).toEqual([]);
		expect(heldAbilitiesOf(wrong, cardcounter, s.characters)[0]?.works).toBe(false);
	});

	it("wakes a Card Counter the Storyteller gave the Matchmaker's ability at the Matchmaker's step", () => {
		const cardcounter = s.seat('cardcounter');
		const given = holding(s.game, cardcounter, { characterId: 'matchmaker' });
		expect(abilityHolders(given, 'matchmaker', s.characters)).toEqual([cardcounter]);
		expect(abilitiesOfSeat(given, cardcounter, s.characters)).toContainEqual({
			characterId: 'matchmaker',
			how: 'held'
		});
		const { steps, order } = otherNight(s, given);
		const at = steps.findIndex((step) => step.gained?.characterId === 'matchmaker');
		expect(steps[at]).toMatchObject({
			character: { id: 'cardcounter' },
			gained: { seatId: cardcounter, status: 'has-ability' }
		});
		expect(steps[at]?.gained?.via).toBeUndefined();
		expect(atPlaceOf(steps, order, at, 'matchmaker')).toBe(true);
	});

	it('gives and takes away abilities by command, one per giver', () => {
		const cardcounter = s.seat('cardcounter');
		const given = s.do(
			{ type: 'GiveAbility', seatId: cardcounter, ability: { characterId: 'matchmaker' } },
			{
				type: 'GiveAbility',
				seatId: jackofalltrades,
				ability: { characterId: 'hypnotist', via: 'jackofalltrades' }
			},
			{
				type: 'GiveAbility',
				seatId: jackofalltrades,
				ability: { characterId: 'pianoplayer', via: 'jackofalltrades' }
			}
		);
		expect(given.game.seats[cardcounter].abilities).toEqual([{ characterId: 'matchmaker' }]);
		expect(given.game.seats[jackofalltrades].abilities).toEqual([
			{ characterId: 'pianoplayer', via: 'jackofalltrades' }
		]);
		const taken = given.do({
			type: 'RemoveAbility',
			seatId: cardcounter,
			ability: { characterId: 'matchmaker' }
		});
		expect(taken.game.seats[cardcounter].abilities).toBeUndefined();
	});

	it('shows a custom ability text but never wakes or counts it', () => {
		const cardcounter = s.seat('cardcounter');
		const custom = s.do({
			type: 'GiveAbility',
			seatId: cardcounter,
			ability: { text: '  Learns one extra thing tonight ' }
		});
		expect(custom.game.seats[cardcounter].customAbilities).toEqual([
			'Learns one extra thing tonight'
		]);
		expect(abilitiesOfSeat(custom.game, cardcounter, s.characters)).toEqual([
			{ characterId: 'cardcounter', how: 'own' }
		]);
		expect(heldAbilitiesOf(custom.game, cardcounter, s.characters)).toEqual([]);
		const { steps } = otherNight(s, custom.game);
		expect(steps.some((step) => step.gained !== undefined)).toBe(false);
		expect(steps.length).toBe(otherNight(s, s.game).steps.length);
		const removed = custom.do({
			type: 'RemoveAbility',
			seatId: cardcounter,
			ability: { text: 'Learns one extra thing tonight' }
		});
		expect(removed.game.seats[cardcounter].customAbilities).toBeUndefined();
	});
});
