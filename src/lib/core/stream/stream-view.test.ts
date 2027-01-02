import { describe, expect, it } from 'vitest';
import type { AvatarId } from '../avatars/index.ts';
import type { PlayerName } from '../data/index.ts';
import type { SeatId } from '../model/index.ts';
import type { PublicGameState } from '../sync/public-projection.ts';
import { join, newRoom, publish, seat, setName, type RoomState } from '../sync/room.ts';
import { openParty, startParty } from '../sync/room-party.ts';
import { STORYTELLER, switchCall } from '../sync/room-voice.ts';
import { CROOKED_COUNCIL } from '#lib/core/testing/games/game-files.test-support.ts';
import {
	allowStreaming,
	chooseStreamed,
	followRoom,
	newStreamState,
	startStream,
	type StreamState
} from './stream-rules.ts';
import { streamView } from './stream-view.ts';
import { streamGame } from './stream-chat.ts';

const call = switchCall(undefined, true)!;
const YES = { voice: true, camera: false, adult: true };
const NAMES = ['Ana', 'Bo', 'Cy'];
const IDS = ['id-ana', 'id-bo', 'id-cy'];

/** Three people at a board whose every private-looking field is filled in. */
function board(): RoomState {
	const state: PublicGameState = {
		storytellerName: 'Sam',
		storyteller: { picture: 'pic-sam', pronouns: 'they-sam' } as PublicGameState['storyteller'],
		seats: NAMES.map((name, i) => ({
			seatId: `s${i + 1}` as SeatId,
			seatNumber: i + 1,
			playerName: name as PlayerName,
			dead: i === 1,
			...(i === 1 && { ghostVote: 'unused' as const }),
			avatar: `avatar-${name}` as AvatarId
		})),
		now: { kind: 'day', number: 2 },
		corner: { rules: [], watchers: 1 }
	};
	let room = publish(newRoom('host-hash'), 'g1', state);
	IDS.forEach((id, i) => {
		room = seat(setName(join(room, id)!, id, { name: NAMES[i] }), id, `s${i + 1}` as SeatId);
	});
	return {
		...room,
		members: room.members.map((m, i) => ({
			...m,
			picture: `pic-${NAMES[i]}`,
			pronouns: `they-${NAMES[i]}`,
			tagline: `line-${NAMES[i]}`
		}))
	};
}

const streaming = (gameId: string): StreamState =>
	startStream(
		allowStreaming(followRoom(newStreamState(), { gameId, over: false }), true),
		IDS[2],
		{ hash: 'secret-hash', agreed: true, adult: true, layout: 'rows' },
		1
	);

describe('what the page is sent', () => {
	it('is seat numbers and what the table sees of them, before anyone says yes', () => {
		const view = streamView(streaming('g1'), board(), call, 0)!;
		expect(view).toMatchObject({ layout: 'rows', call: true, asleep: false, storyteller: {} });
		expect(view.seats).toEqual([
			{ seatId: 's1', number: 1, dead: false },
			{ seatId: 's2', number: 2, dead: true, ghostVote: 'unused' },
			{ seatId: 's3', number: 3, dead: false }
		]);
		const sent = JSON.stringify(view);
		for (const secret of [...NAMES, ...IDS, 'Sam', 'pic-', 'avatar-', 'they-', 'line-', '-hash'])
			expect(sent).not.toContain(secret);
	});

	it('names and pictures only those who said yes, with no profile of theirs', () => {
		let state = chooseStreamed(streaming('g1'), IDS[0], YES, 2);
		state = chooseStreamed(state, STORYTELLER, YES, 3);
		const view = streamView(state, board(), call, 0)!;
		expect(view.seats[0].person).toEqual({ speaker: IDS[0], name: 'Ana', picture: 'pic-Ana' });
		expect(view.storyteller).toEqual({
			person: { speaker: STORYTELLER, name: 'Sam', picture: 'pic-sam' }
		});
		const sent = JSON.stringify(view);
		for (const secret of ['Bo', 'Cy', IDS[1], IDS[2], 'they-', 'line-', 'joinCode'])
			expect(sent).not.toContain(secret);
	});

	it('is nothing with no stream, and asleep at night', () => {
		expect(streamView(newStreamState(), board(), call, 0)).toBeUndefined();
		expect(streamView(streaming('g1'), board(), { ...call, phase: 'night' }, 0)!.asleep).toBe(true);
		expect(streamView(streaming('g1'), board(), undefined, 0)!.call).toBe(false);
	});

	it('works in a game with no Storyteller, without the names its table carries', () => {
		const ids = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];
		let room = openParty(newRoom('host-hash'), CROOKED_COUNCIL);
		ids.forEach((id, i) => (room = setName(join(room, id)!, id, { name: `Name${i}` })));
		room = startParty(
			room,
			{ setup: { game: CROOKED_COUNCIL.id }, members: ids },
			'p1',
			() => 0.5,
			0
		);
		const state = chooseStreamed(
			startStream(
				allowStreaming(followRoom(newStreamState(), { gameId: 'p1', over: false }), true),
				'm5',
				{ hash: 'secret-hash', agreed: true, adult: true, layout: 'table' },
				1
			),
			'm0',
			YES,
			2
		);
		const view = streamView(state, room, call, 0)!;
		expect(view.seats).toHaveLength(6);
		expect(view.seats[0]).toEqual({
			seatId: '0',
			number: 1,
			dead: false,
			person: { speaker: 'm0', name: 'Name0' }
		});
		expect(view.storyteller).toBeUndefined();
		expect(view.election).toMatchObject({ round: 1, failed: 0 });
		expect(JSON.stringify(view)).not.toMatch(/Name[1-5]/);
		// Nor to Twitch, which is told what game it is and that it has no script.
		const told = streamGame(view);
		expect(told).toMatchObject({ party: CROOKED_COUNCIL.name });
		expect(told.script).toBeUndefined();
		expect(JSON.stringify(told)).not.toMatch(/Name[1-5]/);
	});

	it('shows an open table’s people by number until they say yes, and never their ids', () => {
		const room = {
			...board(),
			gameId: undefined,
			public: undefined,
			lobby: { open: true, table: 'table-one' }
		} as RoomState;
		let state = followRoom(newStreamState(), { gameId: 'table-one', over: false });
		state = allowStreaming(state, true);
		state = startStream(
			state,
			IDS[0],
			{ hash: 'h', agreed: true, adult: true, layout: 'table' },
			1
		);
		state = chooseStreamed(state, IDS[1], YES, 2);
		const view = streamView(state, room, call, 3, 'Harbour market')!;
		expect(view.table).toEqual({ name: 'Harbour market' });
		expect(view.seats.map(({ number, person }) => [number, person?.name])).toEqual([
			[1, undefined],
			[2, 'Bo'],
			[3, undefined]
		]);
		expect(JSON.stringify(view)).not.toMatch(/id-ana|id-cy|Ana|Cy/);
		expect(view.script).toBeUndefined();
		expect(streamGame(view)).toMatchObject({ party: 'Harbour market' });
		expect(streamGame(streamView(state, room, call, 3)!)).toMatchObject({ party: '' });
	});
});
