import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	closeTravellerPick,
	confirmTraveller,
	holdTraveller,
	hostView,
	join,
	newRoom,
	openTravellerPick,
	playerView,
	publish,
	seat,
	setName,
	setTravellerFor,
	travellerPickMessage,
	type RoomState
} from './room.ts';

// Trevor, 2026-10-31: Travellers choose on their phones. The player picks the Traveller and
// the Storyteller its alignment (Glossary, "Traveller");
// everyone choosing sees the same list, a tap holds one so no one else can take it, and
// Confirm locks it in.

const s = (id: string) => id as SeatId;
const c = (id: string) => id as CharacterId;
const OPTIONS = ['fallguy', 'quickdraw', 'panhandler', 'electionofficial', 'votesnatcher'];

function table(count: number): PublicGameState {
	return {
		seats: Array.from({ length: count }, (_, i) => ({
			seatId: s(`s${i + 1}`),
			seatNumber: i + 1,
			dead: false,
			...(i === 3 ? { playerName: 'Dee' } : {})
		}))
	} as PublicGameState;
}

/** Four seats: Sam in s1, Ana in s2, Bo (not choosing) in s3, Dee with no phone in s4. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table(4));
	for (const [id, name, seatId] of [
		['sam', 'Sam', 's1'],
		['ana', 'Ana', 's2'],
		['bo', 'Bo', 's3']
	]) {
		r = seat(setName(join(r, id)!, id, { name }), id, seatId);
	}
	return openTravellerPick(r, 'g1', 'p1', OPTIONS, ['s1', 's2', 's4']);
}

describe('Travellers choose on their phones', () => {
	it('shows the choice only to the seats choosing', () => {
		const r = room();
		expect(playerView(r, 'sam').travellerPick).toEqual({
			pickId: 'p1',
			options: OPTIONS,
			held: {}
		});
		expect(playerView(r, 'bo').travellerPick).toBeUndefined();
		expect(hostView(r).travellerPick?.seats.map((x) => x.seatId)).toEqual(['s1', 's2', 's4']);
	});

	it('holds a tapped Traveller so no other phone can take it', () => {
		let r = holdTraveller(room(), 'sam', 'p1', 'fallguy');
		// Ana taps the same one a moment later: the first tap holds it.
		r = holdTraveller(r, 'ana', 'p1', 'fallguy');
		expect(playerView(r, 'sam').travellerPick?.mine).toBe('fallguy');
		expect(playerView(r, 'ana').travellerPick?.mine).toBeUndefined();
		expect(playerView(r, 'ana').travellerPick?.held).toEqual({ fallguy: 'Sam' });
	});

	it('lets a phone change its mind until it confirms', () => {
		let r = holdTraveller(room(), 'sam', 'p1', 'fallguy');
		r = holdTraveller(r, 'sam', 'p1', 'votesnatcher');
		expect(playerView(r, 'ana').travellerPick?.held).toEqual({ votesnatcher: 'Sam' });
		r = holdTraveller(r, 'ana', 'p1', 'fallguy');
		expect(playerView(r, 'ana').travellerPick?.mine).toBe('fallguy');
		r = confirmTraveller(r, 'sam', 'p1');
		expect(playerView(r, 'sam').travellerPick).toMatchObject({
			mine: 'votesnatcher',
			confirmed: true
		});
		// Locked: a later tap or a let-go changes nothing.
		expect(holdTraveller(r, 'sam', 'p1', 'panhandler')).toBe(r);
		expect(holdTraveller(r, 'sam', 'p1', null)).toBe(r);
		expect(hostView(r).travellerPick?.seats[0]).toEqual({
			seatId: 's1',
			characterId: 'votesnatcher',
			confirmed: true
		});
	});

	it('ignores taps outside the choice', () => {
		const r = room();
		expect(holdTraveller(r, 'bo', 'p1', 'fallguy')).toBe(r);
		expect(holdTraveller(r, 'sam', 'old', 'fallguy')).toBe(r);
		expect(holdTraveller(r, 'sam', 'p1', 'latecaller')).toBe(r);
		expect(confirmTraveller(r, 'sam', 'p1')).toBe(r);
	});

	it('lets the Storyteller pick for a player without a phone, and let a hold go', () => {
		let r = holdTraveller(room(), 'sam', 'p1', 'fallguy');
		// Not a Traveller another seat holds.
		expect(setTravellerFor(r, 's4', 'fallguy')).toBe(r);
		r = setTravellerFor(r, 's4', 'panhandler');
		expect(playerView(r, 'ana').travellerPick?.held).toEqual({ fallguy: 'Sam', panhandler: 'Dee' });
		expect(hostView(r).travellerPick?.seats[2]).toEqual({
			seatId: 's4',
			characterId: 'panhandler',
			confirmed: true
		});
		r = setTravellerFor(r, 's1', null);
		expect(playerView(r, 'sam').travellerPick?.mine).toBeUndefined();
	});

	it('keeps holds that still fit when sent again, and closes with a new game', () => {
		let r = holdTraveller(room(), 'sam', 'p1', 'fallguy');
		r = holdTraveller(r, 'ana', 'p1', 'votesnatcher');
		r = openTravellerPick(r, 'g1', 'p2', ['fallguy', 'latecaller'], ['s1', 's2', 's3']);
		expect(playerView(r, 'sam').travellerPick?.mine).toBe('fallguy');
		expect(playerView(r, 'ana').travellerPick?.mine).toBeUndefined();
		expect(playerView(r, 'bo').travellerPick?.options).toEqual(['fallguy', 'latecaller']);
		expect(closeTravellerPick(r).travellerPick).toBeUndefined();
		expect(publish(r, 'g2', table(4)).travellerPick).toBeUndefined();
	});

	it('opens nothing for another game, no seats or no Travellers', () => {
		const r = publish(newRoom('hash'), 'g1', table(2));
		expect(openTravellerPick(r, 'g0', 'p', OPTIONS, ['s1'])).toBe(r);
		expect(openTravellerPick(r, 'g1', 'p', OPTIONS, ['nope'])).toBe(r);
		expect(openTravellerPick(r, 'g1', 'p', [], ['s1'])).toBe(r);
		expect(openTravellerPick(r, 'g1', 'p', [c('fallguy')], ['s1']).travellerPick?.seats).toEqual([
			's1'
		]);
	});

	it('takes the room messages: a phone needs its member, the Storyteller does not', () => {
		let r = travellerPickMessage(room(), {
			type: 'hold-traveller',
			pickId: 'p1',
			characterId: c('votesnatcher')
		});
		expect(r.travellerPick?.holds).toEqual({});
		r = travellerPickMessage(
			r,
			{ type: 'hold-traveller', pickId: 'p1', characterId: c('votesnatcher') },
			'sam'
		);
		r = travellerPickMessage(r, { type: 'confirm-traveller', pickId: 'p1' }, 'sam');
		r = travellerPickMessage(r, {
			type: 'traveller-for',
			seatId: s('s4'),
			characterId: c('panhandler')
		});
		expect(hostView(r).travellerPick?.seats.filter((x) => x.confirmed).length).toBe(2);
		expect(travellerPickMessage(r, { type: 'close-traveller-pick' }).travellerPick).toBeUndefined();
	});
});
