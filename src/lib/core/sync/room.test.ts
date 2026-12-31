import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	canCallTown,
	CALL_TOWN_GAP_MS,
	canReveal,
	castVote,
	closeVote,
	gameOver,
	hostView,
	isScript,
	isSharedGrimoire,
	join,
	markHere,
	MIN_ROOM_PROTOCOL,
	newRoom,
	openVote,
	parseClientMessage,
	playerView,
	publish,
	receiveFeedback,
	relayedScript,
	reopenGame,
	scriptToSend,
	MAX_SCRIPT_BYTES,
	messageFits,
	seat,
	ROOM_PROTOCOL,
	roomPreview,
	setLook,
	setChoosing,
	setName,
	setGrimViewers,
	supportsProtocol,
	townView,
	unseat,
	type RoomState
} from './room.ts';
import { MAX_MEMBERS } from './room-presence.ts';

const s = (id: string) => id as SeatId;

function table(...ids: string[]): PublicGameState {
	return {
		seats: ids.map((id, i) => ({
			seatId: s(id),
			seatNumber: i + 1,
			dead: false
		}))
	};
}

function roomWith(...members: string[]): RoomState {
	let room = publish(newRoom('hash'), 'g1', table('a', 'b', 'c'));
	for (const m of members) room = join(room, m)!;
	return room;
}

function seated(room: RoomState, memberId: string, name: string, seatId: string): RoomState {
	return seat(setName(room, memberId, { name }), memberId, seatId);
}

describe('the live room', () => {
	it('names a phone straight away, and only the Storyteller seats it', () => {
		// No approval step (Trevor, 2026-10-26: "we don't approve anymore").
		let room = roomWith('alex');
		room = setName(room, 'alex', { name: '  Alex   K ' });
		expect(room.members).toEqual([{ memberId: 'alex', name: 'Alex K' }]);
		expect(playerView(room, 'alex').me).toEqual({ memberId: 'alex', name: 'Alex K' });

		room = seat(room, 'alex', 'b');
		expect(playerView(room, 'alex').me).toEqual({ memberId: 'alex', name: 'Alex K', seatId: 'b' });
		expect(playerView(room, 'alex').takenSeats).toEqual(['b']);
		// Who is connected, for the candles beside Setup (Trevor, 2026-10-28).
		expect(playerView(room, 'alex', new Set()).presence).toEqual({
			here: [],
			away: ['b'],
			unseated: 0
		});
		expect(playerView(room, 'alex', new Set(['alex'])).presence?.here).toEqual(['b']);
		// Renaming keeps the seat, and a seat an older app asks for is ignored.
		room = setName(room, 'alex', { name: 'Alex', seatId: 'c' } as { name: string });
		expect(room.members).toEqual([{ memberId: 'alex', name: 'Alex', seatId: 'b' }]);
	});

	it('counts a phone with no seat in the +1 while its screen is locked, if it was in this game', () => {
		// Trevor, 2026-10-29: "they show up as player in the room, but not in the +1".
		let room = roomWith('sam', 'old');
		room = markHere(room, 'sam');
		room = {
			...room,
			members: room.members.map((m) => (m.memberId === 'old' ? { ...m, game: 'g0' } : m))
		};
		expect(playerView(room, 'sam', new Set()).presence?.unseated).toBe(1);
		expect(playerView(room, 'sam', new Set(['old'])).presence?.unseated).toBe(2);
	});

	it('ignores empty names, unknown seats, unnamed phones and strangers', () => {
		const room = roomWith('alex');
		expect(setName(room, 'alex', { name: '   ' })).toBe(room);
		expect(setName(room, 'alex', { name: 42 })).toBe(room);
		expect(setName(room, 'nobody', { name: 'Eve' })).toBe(room);
		expect(seat(room, 'alex', 'a')).toBe(room);
		const named = setName(room, 'alex', { name: 'Alex' });
		expect(setName(named, 'alex', { name: 'Alex' })).toBe(named);
		expect(seat(named, 'alex', 'zz')).toBe(named);
		expect(seat(named, 'alex', 7)).toBe(named);
		expect(seat(named, 'nobody', 'a')).toBe(named);
	});

	it('moves an earlier phone out of a seat the Storyteller gives to someone else', () => {
		let room = seated(roomWith('alex', 'sam'), 'alex', 'Alex', 'a');
		room = seated(room, 'sam', 'Sam', 'a');
		expect(room.members).toEqual([
			{ memberId: 'alex', name: 'Alex' },
			{ memberId: 'sam', name: 'Sam', seatId: 'a' }
		]);
	});

	it('unseats a player but keeps their name', () => {
		let room = seated(roomWith('alex'), 'alex', 'Alex', 'a');
		room = unseat(room, 'alex');
		expect(room.members).toEqual([{ memberId: 'alex', name: 'Alex' }]);
	});

	it('clears seats for a removed seat or a new game, keeping names', () => {
		const room = seated(roomWith('alex'), 'alex', 'Alex', 'a');
		expect(publish(room, 'g1', table('a', 'b')).members[0].seatId).toBe('a');

		const removed = publish(room, 'g1', table('b', 'c'));
		expect(removed.members).toEqual([{ memberId: 'alex', name: 'Alex' }]);

		const next = publish(room, 'g2', table('a', 'b'));
		expect(next.members).toEqual([{ memberId: 'alex', name: 'Alex' }]);
		expect(next.gameId).toBe('g2');
	});

	it("keeps each phone's avatar and frame, without asking, through seat changes (plan R6)", () => {
		let room = roomWith('alex', 'sam');
		room = setLook(room, 'alex', { avatar: 'initials', frame: 'ring-accent' });
		expect(room.members[0]).toEqual({ memberId: 'alex', avatar: 'initials', frame: 'ring-accent' });
		expect(hostView(room).members[0]).toMatchObject({ avatar: 'initials', frame: 'ring-accent' });
		expect(setLook(room, 'alex', { avatar: 'initials', frame: 'ring-accent' })).toBe(room);
		expect(setLook(room, 'nobody', { avatar: 'initials' })).toBe(room);
		// Unknown pictures and frames are dropped, as if none were picked.
		expect(setLook(room, 'alex', { avatar: 'skull', frame: 3 }).members[0]).toEqual({
			memberId: 'alex'
		});

		room = seated(room, 'alex', 'Alex', 'a');
		room = seated(room, 'sam', 'Sam', 'a');
		expect(room.members[0]).toEqual({
			memberId: 'alex',
			name: 'Alex',
			avatar: 'initials',
			frame: 'ring-accent'
		});
		room = seat(room, 'alex', 'b');
		expect(publish(room, 'g2', table('a', 'b')).members[0]).toEqual({
			memberId: 'alex',
			name: 'Alex',
			avatar: 'initials',
			frame: 'ring-accent'
		});
		expect(parseClientMessage('{"type":"look","avatar":"initials"}')).toEqual({
			type: 'look',
			avatar: 'initials'
		});
	});

	it("shares each seated player's tag-line and details, cleaned, with every grim (2026-11-01)", () => {
		let room = roomWith('alex', 'sam');
		room = setLook(room, 'alex', {
			avatar: 'initials',
			tagline: '  Always   the Piano Player ',
			details: [
				{ label: 'Favorite script', text: 'First Round' },
				{ label: 'No text', text: ' ' },
				'nonsense'
			]
		});
		expect(room.members[0]).toEqual({
			memberId: 'alex',
			avatar: 'initials',
			tagline: 'Always the Piano Player',
			details: [{ label: 'Favorite script', text: 'First Round' }]
		});
		// The same words again change nothing; new ones replace the old.
		expect(
			setLook(room, 'alex', {
				avatar: 'initials',
				tagline: 'Always the Piano Player',
				details: [{ label: 'Favorite script', text: 'First Round' }]
			})
		).toBe(room);
		expect(setLook(room, 'alex', { avatar: 'initials' }).members[0]).toEqual({
			memberId: 'alex',
			avatar: 'initials'
		});

		// Only seated players' words go out, by seat; a player with none sends nothing.
		expect(playerView(room, 'sam').profiles).toBeUndefined();
		room = seated(room, 'alex', 'Alex', 'a');
		room = seated(room, 'sam', 'Sam', 'b');
		const words = {
			tagline: 'Always the Piano Player',
			details: [{ label: 'Favorite script', text: 'First Round' }]
		};
		expect(playerView(room, 'sam').profiles).toEqual({ a: words });
		expect(townView(room).profiles).toEqual({ a: words });
		// A seat change keeps them, as it keeps the avatar.
		expect(seat(room, 'alex', 'c').members[0]).toMatchObject(words);
	});

	it('shares pronouns with the table, and takes them away when they are cleared (2026-12-22)', () => {
		let room = roomWith('alex', 'sam');
		room = setLook(room, 'alex', { avatar: 'initials', pronouns: '  they /  them ' });
		room = seated(room, 'alex', 'Alex', 'a');
		expect(playerView(room, 'sam').profiles).toEqual({ a: { pronouns: 'they / them' } });
		expect(townView(room).profiles).toEqual({ a: { pronouns: 'they / them' } });
		room = setLook(room, 'alex', { avatar: 'initials', pronouns: ' ' });
		expect(playerView(room, 'sam').profiles).toBeUndefined();
	});

	it('shares the achievements a seated player shows on their profile (2026-12-18)', () => {
		const shown = { name: 'Good listener', set: 'Firsts', game: 'botc', character: 'pianoplayer' };
		let room = roomWith('alex', 'sam');
		room = setLook(room, 'alex', { avatar: 'initials', achievements: [shown, { name: 'x' }] });
		expect(room.members[0]).toEqual({
			memberId: 'alex',
			avatar: 'initials',
			achievements: [shown]
		});
		expect(setLook(room, 'alex', { avatar: 'initials', achievements: [shown] })).toBe(room);
		room = seated(room, 'alex', 'Alex', 'a');
		expect(townView(room).profiles).toEqual({ a: { achievements: [shown] } });
		// Hiding them all clears them.
		expect(setLook(room, 'alex', { avatar: 'initials' }).members[0]).not.toHaveProperty(
			'achievements'
		);
	});

	it('turns phones away once the room is full', () => {
		let room = newRoom('hash');
		for (let i = 0; i < MAX_MEMBERS; i++) room = join(room, `m${i}`)!;
		expect(join(room, 'one-more')).toBeNull();
		expect(join(room, 'm0')).toBe(room);
	});

	it('lets a full room take a new phone by dropping phones from earlier games', () => {
		// The room keeps every phone that ever joined (2026-10-25). Once full, members with no
		// seat and no phone connected make way; seated and present stay.
		let room = publish(newRoom('hash'), 'g1', table('a', 'b'));
		for (let i = 0; i < MAX_MEMBERS; i++) room = join(room, `m${i}`)!;
		room = seated(room, 'm0', 'Sam', 'a');
		room = setName(room, 'm1', { name: 'Ash' });
		const present = new Set(['m2']);
		const joined = join(room, 'new', present)!;
		expect(joined.members.map((m) => m.memberId)).toEqual(['m0', 'm2', 'new']);
		// With everyone here, a full room still says so.
		const everyone = new Set(room.members.map((m) => m.memberId));
		expect(join(room, 'new', everyone)).toBeNull();
	});

	it('tells the Storyteller who is here now, and counts only them', () => {
		let room = roomWith('here', 'gone', 'voted');
		room = openVote(room, 'v1', ['a']);
		room = castVote(room, 'voted', 'v1', 'a');
		const view = hostView(room, new Set(['here']));
		expect(view.present).toEqual(['here']);
		// A phone that left after voting still counts; one that just left does not.
		expect(view.vote).toMatchObject({ voted: 1, spectators: 2 });
		// From a room with nobody known to be here, the list is empty, not absent.
		expect(hostView(room, new Set()).present).toEqual([]);
		expect(hostView(room).present).toBeUndefined();
	});

	it('keeps a phone that sleeps during this game as away, not gone (bug report #3)', () => {
		// A screen turning off or the app going to the background closes its connection; the
		// player is still at the table, so name lists keep them until a new game.
		let room = publish(newRoom('hash'), 'g1', table('a'));
		room = markHere(setName(join(room, 'ana')!, 'ana', { name: 'Ana' }), 'ana');
		room = join(room, 'old')!;
		expect(hostView(room, new Set()).away).toEqual(['ana']);
		expect(hostView(room, new Set(['ana'])).away).toEqual([]);
		// A new game takes the phones connected then; one asleep from the last game is gone.
		room = markHere(join(room, 'ben')!, 'ben');
		const next = publish(room, 'g2', table('a'), new Set(['ben']));
		expect(hostView(next, new Set()).away).toEqual(['ben']);
		// Changes to the same game take nobody new in.
		expect(hostView(publish(next, 'g2', table('a'), new Set(['ana'])), new Set()).away).toEqual([
			'ben'
		]);
		// Coming back marks the phone as part of the game again.
		expect(hostView(markHere(next, 'ana'), new Set()).away).toEqual(['ana', 'ben']);
		expect(markHere(next, 'ben')).toBe(next);
	});

	it('counts every phone that joined before the first game as part of it', () => {
		let room = join(join(newRoom('hash'), 'ana')!, 'ben')!;
		expect(hostView(room, new Set(['ben'])).away).toEqual(['ana']);
		room = publish(room, 'g1', table('a'), new Set(['ben']));
		expect(hostView(room, new Set()).away).toEqual(['ana', 'ben']);
	});

	it('keeps away phones of this game when a full room makes way', () => {
		let room = publish(newRoom('hash'), 'g1', table('a'));
		for (let i = 0; i < MAX_MEMBERS; i++) room = join(room, `m${i}`)!;
		room = markHere(room, 'm1');
		expect(join(room, 'new', new Set())!.members.map((m) => m.memberId)).toEqual(['m1', 'new']);
	});

	it('ignores malformed messages', () => {
		expect(parseClientMessage('not json')).toBeNull();
		expect(parseClientMessage('[1]')).toBeNull();
		expect(parseClientMessage('{"type":1}')).toBeNull();
		expect(parseClientMessage('{"type":"leave-seat"}')).toEqual({ type: 'leave-seat' });
	});

	it('tells apps older than the room speaks to update, and still accepts this build', () => {
		expect(supportsProtocol(ROOM_PROTOCOL)).toBe(true);
		// Apps from before the protocol number existed speak protocol 1.
		expect(supportsProtocol(undefined)).toBe(MIN_ROOM_PROTOCOL <= 1);
		expect(supportsProtocol(MIN_ROOM_PROTOCOL - 1)).toBe(false);
		expect(supportsProtocol('1')).toBe(false);
		expect(supportsProtocol(1.5)).toBe(false);
	});
});

describe('the end of a game', () => {
	it('tells each phone which game is on the table, so its notes are kept per game', () => {
		expect(playerView(roomWith('alex'), 'alex').gameId).toBe('g1');
		expect(playerView(publish(roomWith('alex'), 'g2', table('a')), 'alex').gameId).toBe('g2');
	});

	it('tells every phone the game is over, with who won and how', () => {
		const room = gameOver(roomWith('alex'), 'g1', 'evil', 'two-alive');
		expect(playerView(room, 'alex').ended).toEqual({ winner: 'evil', reason: 'two-alive' });
		// The table stays as it was, for what comes after.
		expect(playerView(room, 'alex').public).toEqual(table('a', 'b', 'c'));
	});

	it('names a team of the game other than good and evil, such as a third team', () => {
		const room = gameOver(roomWith('alex'), 'g1', 'vampires', 'their-win');
		expect(playerView(room, 'alex').ended).toEqual({ winner: 'vampires', reason: 'their-win' });
	});

	it('keeps only what it can trust', () => {
		const room = roomWith('alex');
		expect(gameOver(room, 'g2', 'good')).toBe(room);
		expect(gameOver(room, 7)).toBe(room);
		expect(playerView(gameOver(room, 'g1', 'not a team!', 'demon-dead'), 'alex').ended).toEqual({});
		expect(playerView(gameOver(room, 'g1', 7, 'demon-dead'), 'alex').ended).toEqual({});
		// How it ended means nothing without a winner, and a reason is short.
		expect(playerView(gameOver(room, 'g1', undefined, 'other'), 'alex').ended).toEqual({});
		expect(playerView(gameOver(room, 'g1', 'good', 'x'.repeat(200)), 'alex').ended).toEqual({
			winner: 'good'
		});
	});

	it("passes on the game's shared result page, and nothing that isn't one", () => {
		const id = 'AbC_-123456789abcdefgh';
		const room = gameOver(roomWith('alex'), 'g1', 'good', undefined, id);
		expect(playerView(room, 'alex').ended).toEqual({ winner: 'good', result: id });
		for (const bad of ['../x', 'short', 7, `${id}x`])
			expect(playerView(gameOver(room, 'g1', 'good', undefined, bad), 'alex').ended).toEqual({
				winner: 'good'
			});
	});

	it('ends when the game is reopened, or a new game starts', () => {
		const over = gameOver(roomWith('alex'), 'g1', 'good');
		expect(reopenGame(over, 'g2')).toBe(over);
		expect(playerView(reopenGame(over, 'g1'), 'alex').ended).toBeUndefined();
		// The same game published again is still over.
		expect(playerView(publish(over, 'g1', table('a', 'b')), 'alex').ended).toEqual({
			winner: 'good'
		});
		const next = publish(over, 'g2', table('a', 'b', 'c'));
		expect(next.ended).toBeUndefined();
		expect(playerView(next, 'alex').ended).toBeUndefined();
	});

	it('lets the Storyteller share the finished grimoire only for the game that ended', () => {
		const room = roomWith('alex');
		expect(canReveal(room, 'g1')).toBe(false);
		const over = gameOver(room, 'g1', 'good');
		expect(canReveal(over, 'g1')).toBe(true);
		expect(canReveal(over, 'g2')).toBe(false);
		expect(canReveal(over, 7)).toBe(false);
		// Reopened, or a new game: the grimoire is private again.
		expect(canReveal(reopenGame(over, 'g1'), 'g1')).toBe(false);
		expect(canReveal(publish(over, 'g2', table('a')), 'g1')).toBe(false);
	});

	it('needs protocol 2, so an older app is told to update rather than miss the end', () => {
		expect(ROOM_PROTOCOL).toBeGreaterThanOrEqual(2);
		expect(supportsProtocol(1)).toBe(false);
	});
});

describe('a Public Town display', () => {
	it('sees the public table and the game, and nothing about any member or vote', () => {
		let room = seated(roomWith('alex', 'sam'), 'alex', 'Alex', 'b');
		room = openVote(room, 'v1', ['a', 'b']);
		room = gameOver(room, 'g1', 'good');
		expect(townView(room)).toEqual({
			type: 'town-view',
			public: room.public,
			gameId: 'g1',
			ended: { winner: 'good' }
		});
	});

	it('sees an empty table before the Storyteller publishes one', () => {
		expect(townView(newRoom('hash'))).toEqual({ type: 'town-view' });
	});
});

describe('feedback after a game', () => {
	const rated = { version: 1, rating: 4.5, accolades: ['pacing'], anonymous: false };
	const anonymous = { version: 1, comment: 'Great night', accolades: [], anonymous: true };
	function ended(): RoomState {
		let room = roomWith('alex', 'sam');
		room = seated(room, 'alex', 'Alex', 'a');
		return gameOver(room, 'g1', 'good');
	}

	it('passes it to the Storyteller, with the name only when the player gave it', () => {
		let room = receiveFeedback(ended(), 'alex', 'g1', rated, 'f1');
		room = receiveFeedback(room, 'sam', 'g1', anonymous, 'f2');
		expect(hostView(room).feedback).toEqual([
			{ id: 'f1', name: 'Alex', seatId: 'a', feedback: rated },
			{ id: 'f2', feedback: anonymous }
		]);
		// Named with its game, so the Storyteller's device saves it with that game.
		expect(hostView(room).feedbackGameId).toBe('g1');
		// Anonymous feedback carries a room-made id, never the member id.
		expect(JSON.stringify(hostView(room).feedback)).not.toContain('sam');
		expect(playerView(room, 'sam').feedback).toEqual(anonymous);
		// The phone sends feedback for the game that ended.
		expect(playerView(room, 'sam').endedGameId).toBe('g1');
		expect(playerView(roomWith('sam'), 'sam').endedGameId).toBeUndefined();
		// Still while the Storyteller chooses the next script (Trevor, 2026-12-03).
		expect(playerView(setChoosing(room, true), 'sam').endedGameId).toBe('g1');
		expect(playerView(room, 'alex').feedback).toEqual(rated);
	});

	it('keeps one per player, the latest', () => {
		let room = receiveFeedback(ended(), 'alex', 'g1', rated, 'f1');
		room = receiveFeedback(room, 'alex', 'g1', { ...rated, rating: 2 }, 'f9');
		expect(hostView(room).feedback).toEqual([
			{ id: 'f1', name: 'Alex', seatId: 'a', feedback: { ...rated, rating: 2 } }
		]);
	});

	it('takes it only for the game that ended, from someone in the room', () => {
		const room = ended();
		expect(receiveFeedback(roomWith('alex'), 'alex', 'g1', rated, 'f1').feedback).toBeUndefined();
		expect(receiveFeedback(room, 'alex', 'g2', rated, 'f1')).toBe(room);
		expect(receiveFeedback(room, 'stranger', 'g1', rated, 'f1')).toBe(room);
		expect(receiveFeedback(room, 'alex', 'g1', { version: 1, accolades: [] }, 'f1')).toBe(room);
		expect(receiveFeedback(room, 'alex', 'g1', 'five stars', 'f1')).toBe(room);
	});

	it('goes with the ended game when it is reopened or a new game starts', () => {
		const room = receiveFeedback(ended(), 'alex', 'g1', rated, 'f1');
		expect(hostView(reopenGame(room, 'g1')).feedback).toBeUndefined();
		expect(hostView(publish(room, 'g2', table('a'))).feedback).toBeUndefined();
	});
});

describe('the script a room relays', () => {
	it('accepts official and custom entries', () => {
		expect(isScript({ entries: [] })).toBe(true);
		expect(
			isScript({
				meta: { name: 'Mine' },
				entries: [
					{ kind: 'official', id: 'barkeep' },
					{ kind: 'custom', character: { id: 'x' } }
				]
			})
		).toBe(true);
	});

	it('refuses anything else', () => {
		expect(isScript(null)).toBe(false);
		expect(isScript(['barkeep'])).toBe(false);
		expect(isScript({ entries: [{ kind: 'official' }] })).toBe(false);
		expect(isScript({ entries: [{ kind: 'custom', character: null }] })).toBe(false);
		expect(isScript({ entries: ['barkeep'] })).toBe(false);
	});
});

describe('what a phone sees before it joins', () => {
	it('says only that there is no room when there is none', () => {
		expect(roomPreview(undefined, { entries: [] })).toEqual({ open: false });
	});

	it('shows an open room before the Storyteller has sent anything', () => {
		expect(roomPreview(newRoom('hash'))).toEqual({ open: true });
	});

	it("shows the script's name, author and logo, and the table's size", () => {
		let room = roomWith('m1', 'm2');
		room = seated(room, 'm1', 'Ana', 'b');
		expect(
			roomPreview(room, {
				meta: { name: 'Storm Front', author: 'Kim', logo: 'https://logo.example/s.png' },
				entries: [
					{ kind: 'official', id: 'barkeep' },
					{ kind: 'custom', character: { id: 'x' } as never }
				]
			})
		).toEqual({
			open: true,
			script: {
				name: 'Storm Front',
				author: 'Kim',
				logo: 'https://logo.example/s.png',
				official: false
			},
			seats: 3,
			seated: 1
		});
	});

	it('names the game the script plays, so its teams can be named', () => {
		const preview = roomPreview(newRoom('hash'), {
			meta: { name: 'Village', ruleset: 'werewolf' },
			entries: [{ kind: 'official', id: 'barkeep' }]
		});
		expect(preview.script?.ruleset).toBe('werewolf');
	});

	it("shows the Storyteller's name once the game has one", () => {
		const room = publish(roomWith('m1'), 'g1', { ...table('a'), storytellerName: 'Sam' });
		expect(roomPreview(room).storyteller).toBe('Sam');
		expect('storyteller' in roomPreview(publish(room, 'g1', table('a')))).toBe(false);
	});

	it('marks a script with no characters of its own as official', () => {
		expect(
			roomPreview(newRoom('hash'), {
				meta: { name: 'First Round' },
				entries: [{ kind: 'official', id: 'barkeep' }]
			}).script
		).toEqual({ name: 'First Round', official: true });
	});
});

/** Specters: spectators share one ability and vote on how it is used (https://www.youtube.com/watch?v=-R34QbIgDh8). */
describe('a spectators’ vote', () => {
	const seatedAs = (room: RoomState, memberId: string, seatId: string) =>
		seated(room, memberId, memberId, seatId);

	it('counts only spectators, one choice each, and shows the vote to spectators only', () => {
		let room = seatedAs(roomWith('p', 'x', 'y'), 'p', 'a');
		room = openVote(room, 'v1', ['a', 'b', 'b', 'nope']);
		expect(room.vote?.options).toEqual(['a', 'b']);
		room = castVote(room, 'x', 'v1', 'b');
		room = castVote(room, 'y', 'v1', 'a');
		room = castVote(room, 'y', 'v1', 'b');
		// A seated player and a stale vote change nothing.
		room = castVote(room, 'p', 'v1', 'a');
		room = castVote(room, 'x', 'v0', 'a');
		expect(hostView(room).vote).toEqual({
			voteId: 'v1',
			options: ['a', 'b'],
			counts: { a: 0, b: 2 },
			voted: 2,
			spectators: 2
		});
		expect(playerView(room, 'x').vote).toEqual({ voteId: 'v1', options: ['a', 'b'], choice: 'b' });
		expect(playerView(room, 'p').vote).toBeUndefined();
	});

	it('carries what the vote is for to spectators, trimmed and capped', () => {
		let room = roomWith('x');
		room = openVote(room, 'v1', ['a'], '  Gains the Wish Seller ability  ');
		expect(playerView(room, 'x').vote?.ability).toBe('Gains the Wish Seller ability');
		expect(openVote(room, 'v2', ['a'], 'z'.repeat(900)).vote?.ability).toHaveLength(500);
		expect(openVote(room, 'v3', ['a'], 7).vote?.ability).toBeUndefined();
	});

	it('does not open without options, and closes for everyone', () => {
		const room = roomWith('x');
		expect(openVote(room, 'v1', ['nope']).vote).toBeUndefined();
		const open = openVote(room, 'v1', ['a']);
		expect(closeVote(open).vote).toBeUndefined();
		expect(hostView(closeVote(open)).vote).toBeUndefined();
	});

	it('closes when a different game is published', () => {
		const open = openVote(roomWith('x'), 'v1', ['a']);
		expect(publish(open, 'g1', table('a', 'b')).vote).toBeDefined();
		expect(publish(open, 'g2', table('a', 'b')).vote).toBeUndefined();
	});
});

// Trevor (2026-11-16, option A): Grim view is a switch per person on Players, no password.
describe('Grim view', () => {
	it('goes to exactly the members the Storyteller names', () => {
		const room = setGrimViewers(roomWith('alex', 'sam'), ['sam', 'nobody', 'sam']);
		expect(room.grimViewers).toEqual(['sam']);
		expect(hostView(room).grimViewers).toEqual(['sam']);
		expect(playerView(room, 'sam').grimView).toBe(true);
		expect(playerView(room, 'alex').grimView).toBeUndefined();
	});

	it('is taken away with an empty list, and ignores anything not a list', () => {
		const on = setGrimViewers(roomWith('alex'), ['alex']);
		expect('grimViewers' in setGrimViewers(on, [])).toBe(false);
		expect(setGrimViewers(on, 'alex')).toBe(on);
		expect(setGrimViewers(on, undefined)).toBe(on);
	});

	it('never shows before joining', () => {
		const room = setGrimViewers(roomWith('alex'), ['alex']);
		expect(JSON.stringify(roomPreview(room))).not.toContain('alex');
	});

	it('relays a grimoire only when it carries a saved game', () => {
		expect(isSharedGrimoire({ saved: { schemaVersion: 11 } })).toBe(true);
		expect(isSharedGrimoire({ saved: [] })).toBe(false);
		expect(isSharedGrimoire({})).toBe(false);
		expect(isSharedGrimoire(null)).toBe(false);
	});
});

// Plan U2 (Trevor, 2026-10-26): Back to town makes every phone sound; repeated taps don't.
describe('Back to town', () => {
	it('goes out the first time and again once the gap has passed', () => {
		expect(canCallTown(undefined, 1000)).toBe(true);
		expect(canCallTown(1000, 1000 + CALL_TOWN_GAP_MS - 1)).toBe(false);
		expect(canCallTown(1000, 1000 + CALL_TOWN_GAP_MS)).toBe(true);
	});
});

describe('how much a message may hold', () => {
	const fits = (type: string, length: number, host = true) => messageFits(length, type, host);

	it('is 4 MB for the script and a whole game, and 1 MB for a grimoire sent on every change', () => {
		for (const type of ['script', 'grimoire']) {
			expect(fits(type, 4_000_000)).toBe(true);
			expect(fits(type, 4_000_001)).toBe(false);
			expect(fits(type, 100_000, false)).toBe(false);
		}
		expect(fits('grim-view', 1024 * 1024)).toBe(true);
		expect(fits('grim-view', 1024 * 1024 + 1)).toBe(false);
		expect(fits('publish', 256 * 1024 + 1)).toBe(false);
	});
});

describe('a script’s languages in a room', () => {
	const script = {
		meta: { name: 'Dusk' },
		entries: [{ kind: 'official' as const, id: 'cardcounter' }]
	};
	const word = { text: 'Ocaso', of: '0a1b2c3d' };
	const languages = { original: 'en', words: { es: { name: word } } };

	it('are passed on whole, and left out when any part of them is wrong', () => {
		expect(relayedScript({ ...script, languages })).toEqual({ ...script, languages });
		expect(relayedScript(script)).toEqual(script);
		const wrong = { original: 'en', words: { es: { name: { text: 3 } } } };
		expect(relayedScript({ ...script, languages: wrong as never })).toEqual(script);
	});

	it('stay behind when the script would be too large to send with them', () => {
		expect(scriptToSend({ ...script, languages })).toEqual({ ...script, languages });
		const long = { text: 'a'.repeat(MAX_SCRIPT_BYTES), of: word.of };
		const big = { original: 'en', words: { es: { name: long } } };
		expect(scriptToSend({ ...script, languages: big })).toEqual(script);
	});

	it('are followed by its pictures, so the script itself always goes', () => {
		const character = { id: 'lamp', name: 'Lamp', team: 'townsfolk' as const, ability: 'Shines.' };
		const custom = (image?: string) => ({
			...script,
			entries: [{ kind: 'custom' as const, character: { ...character, ...(image && { image }) } }]
		});
		const large = `data:image/png;base64,${'A'.repeat(MAX_SCRIPT_BYTES)}`;
		expect(scriptToSend(custom(large) as never)).toEqual(custom());
	});
});
