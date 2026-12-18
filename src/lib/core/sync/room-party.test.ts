import { describe, expect, it } from 'vitest';
import { hostView, join, newRoom, playerView, setName, type RoomState } from './room.ts';
import { closeParty, openParty, partyAct, partyHostMessage, startParty } from './room-party.ts';

// A game with no Storyteller keeps its hidden state on the room server (Trevor, 2026-12-17):
// each phone is sent its own seat's card and the table, never another seat's card.

const IDS = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];
const random = () => 0.5;

function lobby(): RoomState {
	let r = openParty(newRoom('hash'), 'two-rooms');
	IDS.forEach((id, i) => (r = setName(join(r, id)!, id, { name: `P${i}` })));
	return r;
}

const started = () =>
	startParty(
		lobby(),
		{ setup: { rounds: 3, extras: [], seconds: [180, 120, 60] }, members: IDS },
		'g1',
		random,
		0
	);

describe('party games in the room', () => {
	it('opens a lobby that lists the named phones', () => {
		const r = lobby();
		expect(playerView(r, 'm0').party).toEqual({
			kind: 'two-rooms',
			lobby: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5']
		});
		expect(hostView(r).party?.lobby?.[0]).toEqual({ memberId: 'm0', name: 'P0' });
		expect(openParty(r, 'no-such-game')).toBe(r);
	});

	it('starts only with named phones, in the game’s player range', () => {
		const r = lobby();
		const setup = { rounds: 3, extras: [], seconds: [180, 120, 60] };
		expect(startParty(r, { setup, members: IDS.slice(0, 5) }, 'g', random, 0)).toBe(r);
		expect(
			startParty(r, { setup, members: [...IDS.slice(0, 5), 'stranger'] }, 'g', random, 0)
		).toBe(r);
		expect(startParty(r, { setup, members: [...IDS.slice(0, 5), 'm0'] }, 'g', random, 0)).toBe(r);
		expect(startParty(r, { setup: { rounds: 7 }, members: IDS }, 'g', random, 0)).toBe(r);
		expect(started().party?.game?.members).toEqual(IDS);
	});

	it('sends each phone its own card and no one else’s', () => {
		const r = started();
		const state = r.party?.game?.state as { cards: string[] };
		const view = playerView(r, 'm2').party;
		expect(view?.seat).toBe(2);
		expect(view?.mine).toMatchObject({ card: state.cards[2] });
		// The table names no card until the game is done.
		const table = JSON.stringify(view?.table);
		for (const card of ['president', 'bomber', 'gambler']) expect(table).not.toContain(card);
		expect(JSON.stringify(hostView(r).party)).not.toContain('"president"');
	});

	it('takes moves from seated phones and the host, and drops the rest', () => {
		const r = started();
		const begun = partyAct(r, 'host', { type: 'begin' }, random, 10);
		expect((begun.party?.game?.state as { phase: string }).phase).toBe('round');
		expect(partyAct(begun, { memberId: 'stranger' }, { type: 'time-up' }, random, 1e9)).toBe(begun);
		expect(partyAct(begun, { memberId: 'm0' }, { type: 'nonsense' }, random, 1e9)).toBe(begun);
		const over = partyAct(begun, { memberId: 'm0' }, { type: 'time-up' }, random, 1e9);
		expect((over.party?.game?.state as { phase: string }).phase).toBe('pick');
	});

	it('closes, leaving the room as it was', () => {
		const r = partyHostMessage(started(), { type: 'party-close' }, () => 'g2', random, 0);
		expect(r.party).toBeUndefined();
		expect(playerView(r, 'm0').party).toBeUndefined();
		expect(closeParty(r)).toBe(r);
	});
});
