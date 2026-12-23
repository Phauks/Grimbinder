import { describe, expect, it } from 'vitest';
import { lobbyHostMessage } from './room-lobby.ts';
import { hostView, join, newRoom, setLook, setName, type RoomState } from './room.ts';
import {
	blockWaiting,
	changeWaiting,
	dropWaiting,
	isWaiting,
	letIn,
	mustWait,
	putWaiting,
	setListed,
	setWaitingHost,
	setWaitingRoom,
	waitingCall,
	waitingHostView,
	waitingOn,
	waitingView
} from './room-waiting.ts';

const all = (...ids: string[]) => new Set(ids);

/** A room with Ann in it, its waiting room on, and these people waiting. */
function room(...waiting: string[]): RoomState {
	let state = setName(join(newRoom('host'), 'ann')!, 'ann', { name: 'Ann' });
	state = setWaitingRoom(state, true);
	for (const name of waiting) {
		const id = name.toLowerCase();
		state = changeWaiting(putWaiting(state, id, all())!, (as) => setName(as, id, { name }));
	}
	return state;
}

const names = (state: RoomState, ...present: string[]) =>
	waitingHostView(state, all(...present), false).people.map((p) => p.name);

describe('whether the waiting room is on', () => {
	it('follows Public games until the Storyteller says otherwise', () => {
		let state = newRoom('host');
		expect(waitingOn(state)).toBe(false);
		state = setListed(state, true);
		expect(waitingOn(state)).toBe(true);
		expect(waitingOn(setListed(state, false))).toBe(false);
		state = setWaitingRoom(state, false);
		expect(waitingOn(state)).toBe(false);
		expect(waitingOn(setListed(setWaitingRoom(state, true), false))).toBe(true);
	});

	it('makes only people new to the room wait', () => {
		expect(mustWait(room(), 'bob')).toBe(true);
		expect(mustWait(room(), 'ann')).toBe(false);
		expect(mustWait(setWaitingRoom(room(), false), 'bob')).toBe(false);
	});
});

describe('the people waiting', () => {
	it('are not members of the room', () => {
		const state = room('Bob');
		expect(state.members.map((m) => m.memberId)).toEqual(['ann']);
		expect(isWaiting(state, 'bob')).toBe(true);
	});

	it('are listed while their phone is here, the same name numbered', () => {
		let state = room('Bob', 'Cat');
		state = changeWaiting(putWaiting(state, 'b2', all())!, (as) =>
			setName(as, 'b2', { name: 'Bob' })
		);
		expect(names(state, 'bob', 'b2')).toEqual(['Bob', 'Bob 2']);
	});

	it('let go of those who are gone once it is full', () => {
		const many = Array.from({ length: 40 }, (_, i) => `P${i}`);
		const state = room(...many);
		expect(putWaiting(state, 'bob', all(...many.map((n) => n.toLowerCase())))).toBeNull();
		expect(putWaiting(state, 'bob', all('p1'))!.waiting!.people!.map((m) => m.memberId)).toEqual([
			'p1',
			'bob'
		]);
	});

	it('come in with the name they gave, and are members then', () => {
		const { room: state, joined } = letIn(room('Bob', 'Cat'), ['bob'], all());
		expect(joined).toEqual(['bob']);
		expect(state.members.map((m) => m.name)).toEqual(['Ann', 'Bob']);
		expect(names(state, 'bob', 'cat')).toEqual(['Cat']);
	});

	it('can be turned away, or blocked until unblocked', () => {
		expect(names(dropWaiting(room('Bob'), 'bob'), 'bob')).toEqual([]);
		const state = blockWaiting(room('Bob'), 'bob');
		expect(isWaiting(state, 'bob')).toBe(false);
		expect(state.removed).toEqual([{ memberId: 'bob', name: 'Bob' }]);
		expect(blockWaiting(state, 'ann')).toBe(state);
	});

	it('go on waiting when the game is put away', () => {
		const played = { ...room('Bob'), gameId: 'g1' };
		const lobby = lobbyHostMessage(played, { type: 'lobby', place: 'online', clear: true });
		expect(names(lobby, 'bob')).toEqual(['Bob']);
	});
});

describe('what someone waiting sees', () => {
	it('is each other, who runs the room, its game and how many are in it', () => {
		const state = setWaitingHost(room('Bob', 'Cat'), 'ann');
		expect(
			waitingView(state, 'bob', all('bob', 'cat'), all('ann'), false, { name: 'Trouble Brewing' })
		).toEqual({
			type: 'waiting-view',
			me: { memberId: 'bob', name: 'Bob' },
			people: [
				{ id: 'bob', name: 'Bob' },
				{ id: 'cat', name: 'Cat' }
			],
			here: 1,
			storyteller: { name: 'Ann' },
			game: { name: 'Trouble Brewing' }
		});
	});

	it('is never anyone’s flags, which they keep for the people they play with', () => {
		const flags = { ids: ['pride'], place: 'name' } as const;
		const state = changeWaiting(room('Bob', 'Cat'), (as) => setLook(as, 'bob', { flags }));
		const here = all('bob', 'cat');
		const seen = [
			waitingView(state, 'cat', here, all('ann'), false),
			waitingHostView(state, here, false)
		];
		expect(JSON.stringify(seen)).not.toContain('pride');
		const { room: after } = letIn(state, ['bob'], here);
		expect(hostView(after).members.find((m) => m.memberId === 'bob')?.flags).toEqual(flags);
	});
});

describe('the waiting room’s call', () => {
	it('has voice and cameras only while the Storyteller is in it', () => {
		expect(waitingCall(false)).toMatchObject({ noVoice: true, noVideo: true });
		expect(waitingCall(true).noVoice).toBeUndefined();
		expect(waitingCall(true).noVideo).toBeUndefined();
		expect(waitingCall(false).noChat).toBeUndefined();
	});
});
