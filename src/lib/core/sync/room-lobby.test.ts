import { DRY_COUNTY, TWO_CABINS } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import {
	becomeStoryteller,
	declineStoryteller,
	lobbyHostMessage,
	mayBecomeStoryteller
} from './room-lobby.ts';
import { openParty, partyHostMessage } from './room-party.ts';
import { leaveRoom, removeMember } from './room-removed.ts';
import { completeTransfer } from './room-transfer.ts';
import {
	gameOver,
	hostView,
	join,
	markHere,
	newRoom,
	playerView,
	publish,
	seat,
	setName,
	type RoomState
} from './room.ts';

const KEY = 'a'.repeat(64);
const table = (...ids: string[]) => ({
	seats: ids.map((id, i) => ({ seatId: id as SeatId, seatNumber: i + 1, dead: false }))
});

function room(...names: string[]): RoomState {
	let state = newRoom('host');
	for (const name of names) {
		const id = name.toLowerCase();
		state = setName(join(state, id)!, id, { name });
	}
	return state;
}
const lobby = (...names: string[]) =>
	lobbyHostMessage(room(...names), { type: 'lobby', place: 'online' });

describe('the room before a game', () => {
	it('opens where the host says, and shows everyone who is here', () => {
		const state = lobby('Ana', 'Ben', 'Cy');
		const view = playerView(state, 'ben', new Set(['ana', 'ben'])).lobby!;
		expect(view).toEqual({
			open: true,
			place: 'online',
			people: [
				{ id: 'ana', name: 'Ana' },
				{ id: 'ben', name: 'Ben' }
			]
		});
		expect(lobbyHostMessage(state, { type: 'lobby', place: 'moon' })).toBe(state);
	});

	it('says who chooses the game: who opened it, then the Storyteller, who may step down', () => {
		let state = lobbyHostMessage(room('Ana', 'Ben'), { type: 'lobby', place: 'online', by: 'ana' });
		expect(playerView(state, 'ben').lobby?.runner).toBe('ana');
		state = becomeStoryteller(state, 'ben', KEY)!;
		expect(playerView(state, 'ana').lobby?.runner).toBe('ben');
		state = lobbyHostMessage(state, { type: 'lobby-storyteller', memberId: null });
		expect(playerView(state, 'ana').lobby?.runner).toBe('ben');
		expect(leaveRoom(state, 'ben').lobby?.runner).toBeUndefined();
		const other = lobbyHostMessage(state, { type: 'lobby', place: 'phones', by: 'stranger' });
		expect(other.lobby?.runner).toBe('ben');
	});

	it('numbers a name two people share, and leaves out a phone with no name yet', () => {
		let state = lobby('Ana', 'Ben');
		state = join(state, 'new')!;
		state = setName(state, 'ben', { name: 'Ana' });
		expect(hostView(state).lobby!.people.map((p) => p.name)).toEqual(['Ana', 'Ana 2']);
	});

	it('has one open table while it is open, which everyone sees, and a game puts it away', () => {
		const put = (state: RoomState, table: unknown) =>
			lobbyHostMessage(state, { type: 'lobby-table', table });
		const state = put(lobby('Ana', 'Ben'), 'table-one');
		expect(playerView(state, 'ben').lobby?.table).toBe('table-one');
		expect(put(state, '../x')).toBe(state);
		expect(put(room('Ana'), 'table-one').lobby).toBeUndefined();
		expect(put(state, null).lobby).toEqual({ open: true, place: 'online' });
		expect(openParty(state, DRY_COUNTY).lobby?.table).toBeUndefined();
	});

	it('closes when a game starts, and the Storyteller stays known', () => {
		let state = lobby('Ana', 'Ben');
		state = lobbyHostMessage(state, { type: 'lobby-storyteller', memberId: 'ana' });
		state = publish(state, 'g1', table('a'));
		expect(playerView(state, 'ben').lobby).toEqual({
			place: 'online',
			people: [],
			runner: 'ana',
			storyteller: 'ana'
		});
		// The same game told again (a reconnect) after it is over changes nothing.
		state = lobbyHostMessage(gameOver(state, 'g1'), { type: 'lobby', place: 'online' });
		expect(state.lobby?.open).toBe(true);
		expect(publish(state, 'g1', table('a')).lobby?.open).toBe(true);
	});

	it('gives whoever runs the room no seat, though nobody said who the Storyteller is', () => {
		let state = lobbyHostMessage(room('Ana', 'Ben'), { type: 'lobby', place: 'online', by: 'ana' });
		state = publish(state, 'g1', table('a', 'b'));
		expect(state.lobby?.storyteller).toBeUndefined();
		expect(hostView(state).members.map((m) => m.memberId)).toEqual(['ben']);
		// Their name on a seat, as Keep seats may leave it, seats nobody.
		expect(seat(state, 'ana', 'a' as SeatId)).toBe(state);
		expect(seat(state, 'ben', 'b' as SeatId)).not.toBe(state);
		// In a game the app runs, they play too.
		const app = publish(state, 'g2', { ...table('a', 'b'), appRuns: true });
		expect(hostView(app).members.map((m) => m.memberId)).toEqual(['ana', 'ben']);
		expect(hostView(seat(app, 'ana', 'a' as SeatId)).members[0]?.seatId).toBe('a');
		// Handed to somebody else, whoever ran it may play.
		const handed = completeTransfer(state, KEY);
		expect(hostView(handed).members.map((m) => m.memberId)).toEqual(['ana', 'ben']);
		const mine = completeTransfer(state, KEY, { same: true });
		expect(hostView(mine).members.map((m) => m.memberId)).toEqual(['ben']);
	});

	it('closes when a game played from its own file opens', () => {
		const file = { ...structuredClone(DRY_COUNTY), id: 'my-quests', name: 'My quests' };
		const state = openParty(lobby(), file);
		expect(state.party?.kind).toBe('my-quests');
		expect(state.lobby?.open).toBeUndefined();
	});

	it('closes when a party game opens its own', () => {
		const state = partyHostMessage(
			lobby('Ana'),
			{ type: 'party', file: TWO_CABINS },
			() => 'g',
			() => 0,
			0
		);
		expect(state.party?.kind).toBe('two-cabins');
		expect(state.lobby?.open).toBeUndefined();
		const back = lobbyHostMessage(state, { type: 'lobby', place: 'online' });
		expect(back.party).toBeUndefined();
		expect(back.lobby?.open).toBe(true);
	});

	it('never opens over a game being played, unless the host clears it', () => {
		let state = seat(publish(room('Ana'), 'g1', table('a')), 'ana', 'a' as SeatId);
		expect(lobbyHostMessage(state, { type: 'lobby', place: 'phones' })).toBe(state);
		state = lobbyHostMessage(state, { type: 'lobby', place: 'phones', clear: true });
		expect(state.gameId).toBeUndefined();
		expect(state.public).toBeUndefined();
		expect(state.members).toEqual([{ memberId: 'ana', name: 'Ana' }]);
		expect(state.lobby?.open).toBe(true);
	});

	it("keeps phones from an earlier game out of the next one's names and seats", () => {
		// Trevor, 2026-12-23: a game opened from the Room had a seat named Jordan nobody typed.
		let state = publish(room('Ana', 'Jordan'), 'g1', table('a', 'b'));
		const here = new Set(['ana']);
		state = lobbyHostMessage(state, { type: 'lobby', place: 'online', clear: true }, here);
		// Ben joins the Room, and his phone locks before the game starts: he is still in it.
		state = setName(join(state, 'ben')!, 'ben', { name: 'Ben' });
		expect(hostView(state, here).away).toEqual(['ben']);
		state = publish(state, 'g2', table('c', 'd'), here);
		expect(hostView(state, here).away).toEqual(['ben']);
		// Jordan's phone, back in the Room, is in the next game even once it locks.
		state = lobbyHostMessage(state, { type: 'lobby', place: 'online', clear: true }, here);
		state = markHere(state, 'jordan');
		state = publish(state, 'g3', table('e', 'f'), here);
		expect(hostView(state, here).away).toEqual(['jordan']);
	});
});

describe('becoming the Storyteller', () => {
	it('lets anyone take it while nobody has it, and the room changes hands', () => {
		const state = lobby('Ana', 'Ben');
		const next = becomeStoryteller(state, 'ben', KEY)!;
		expect(next.hostKeyHash).toBe(KEY);
		expect(next.lobby).toEqual({
			open: true,
			place: 'online',
			storyteller: 'ben',
			runner: 'ben'
		});
		expect(becomeStoryteller(next, 'ana', KEY)).toBeUndefined();
	});

	it('needs a name, a real key and an open lobby', () => {
		const state = lobby('Ana');
		expect(becomeStoryteller(join(state, 'new')!, 'new', KEY)).toBeUndefined();
		expect(becomeStoryteller(state, 'ana', 'short')).toBeUndefined();
		expect(becomeStoryteller(state, 'stranger', KEY)).toBeUndefined();
		expect(becomeStoryteller(publish(state, 'g1', table('a')), 'ana', KEY)).toBeUndefined();
	});

	it('hands over only to the person asked, who can say no', () => {
		let state = lobby('Ana', 'Ben', 'Cy');
		state = lobbyHostMessage(state, { type: 'lobby-storyteller', memberId: 'ana' });
		state = lobbyHostMessage(state, { type: 'lobby-offer', memberId: 'ben' });
		expect(playerView(state, 'ben').lobby?.offered).toBe('ben');
		expect(playerView(state, 'cy').lobby?.offered).toBeUndefined();
		expect(hostView(state).lobby?.offered).toBe('ben');
		expect(mayBecomeStoryteller(state, 'cy')).toBe(false);
		expect(declineStoryteller(state, 'cy')).toBe(state);
		expect(declineStoryteller(state, 'ben').lobby?.offered).toBeUndefined();
		expect(becomeStoryteller(state, 'ben', KEY)?.lobby?.storyteller).toBe('ben');
	});

	it('steps down, and is given up by leaving or being removed', () => {
		let state = lobby('Ana', 'Ben');
		state = lobbyHostMessage(state, { type: 'lobby-storyteller', memberId: 'ana' });
		for (const next of [
			lobbyHostMessage(state, { type: 'lobby-storyteller', memberId: null }),
			leaveRoom(state, 'ana'),
			removeMember(state, 'ana')
		])
			expect(next.lobby?.storyteller).toBeUndefined();
		expect(leaveRoom(state, 'ben').lobby?.storyteller).toBe('ana');
	});
});
