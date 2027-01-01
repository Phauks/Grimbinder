import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { addMessage } from './room-messages.ts';
import { setTwoWay } from './storyteller-chat.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	agreeToFollowers,
	chooseShare,
	follow,
	followedBy,
	followersOf,
	goesAlongWith,
	refuseFollower,
	setFollowing,
	settleFollowing,
	stopFollowing
} from './room-follow.ts';
import {
	completeTransfer,
	gameOver,
	hostView,
	join,
	leaveRoom,
	newRoom,
	playerView,
	publish,
	seat,
	setGrimViewers,
	setName,
	setRoles,
	townView,
	unseat,
	type RoomState
} from './room.ts';

const SEATS = ['s1', 's2', 's3'] as SeatId[];
const [S1, S2, S3] = SEATS;
const table = (): PublicGameState => ({
	seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
	now: { kind: 'night', number: 1 }
});

/** Ana and Ben play, Dana and Eli watch; the Storyteller allows following. */
function room(allow = true): RoomState {
	let r = publish(newRoom('hash'), 'g1', table());
	for (const id of ['ana', 'ben', 'dana', 'eli']) r = setName(join(r, id)!, id, { name: id });
	r = seat(seat(r, 'ana', S1), 'ben', S2);
	r = setRoles(r, {
		gameId: 'g1',
		show: true,
		roles: {
			[S1]: { characterId: 'sheriff' as CharacterId, alignment: 'good' },
			[S2]: { characterId: 'outlaw' as CharacterId, alignment: 'evil' }
		}
	});
	return allow ? setFollowing(r, true) : r;
}
const yes = (r: RoomState, ...ids: string[]) =>
	ids.reduce((all, id) => agreeToFollowers(all, id, true), r);
const danaFollowsAna = () => follow(yes(room(), 'ana', 'ben'), 'dana', S1, 5);

describe('following a player', () => {
	it('needs the Storyteller and the player to allow it', () => {
		const off = room(false);
		expect(playerView(off, 'ana').followers).toBeUndefined();
		expect(agreeToFollowers(off, 'ana', true)).toBe(off);

		const allowed = room();
		expect(playerView(allowed, 'ana').followers).toBe(false);
		expect(playerView(allowed, 'dana').mayFollow).toBeUndefined();
		expect(follow(allowed, 'dana', S1, 5)).toBe(allowed);

		const agreed = yes(allowed, 'ana');
		expect(playerView(agreed, 'ana').followers).toBe(true);
		expect(playerView(agreed, 'dana').mayFollow).toEqual([S1]);
		// Nobody without a seat can say yes, and nobody with one can follow.
		expect(agreeToFollowers(agreed, 'eli', true)).toBe(agreed);
		expect(follow(agreed, 'ben', S1, 5)).toBe(agreed);
	});

	it('sends the follower what that player sees, and nobody else’s', () => {
		const view = playerView(danaFollowsAna(), 'dana');
		expect(view.following).toMatchObject({
			memberId: 'ana',
			seatId: S1,
			name: 'ana',
			since: 5,
			role: { characterId: 'sheriff' }
		});
		expect(JSON.stringify(view)).not.toContain('outlaw');
		expect(JSON.stringify(playerView(danaFollowsAna(), 'eli'))).not.toContain('sheriff');
		// They stay who they are: no seat of their own.
		expect(view.me).toMatchObject({ memberId: 'dana' });
		expect(view.me.seatId).toBeUndefined();
	});

	it('is told to everyone by name, with when it started and ended', () => {
		const r = danaFollowsAna();
		const told = (at: RoomState) =>
			[hostView(at), ...['ana', 'ben', 'eli'].map((id) => playerView(at, id))].map(
				(view) => view.follows
			);
		const now = { follower: 'dana', name: 'dana', player: 'ana', since: 5 };
		const reads = [{ since: 5 }];
		for (const follows of told(r)) expect(follows).toEqual([{ ...now, reads, seatId: S1 }]);
		expect(townView(r).followed).toEqual([S1]);
		expect(followersOf(r, 'ana')).toEqual(['dana']);

		const over = leaveRoom(stopFollowing(r, 'dana', 8), 'dana');
		for (const follows of told(over))
			expect(follows).toEqual([{ ...now, until: 8, reads: [{ since: 5, until: 8 }] }]);
		expect(townView(over).followed).toBeUndefined();
	});

	it('sends no chat with the Storyteller from before it started', () => {
		let r = setTwoWay(yes(room(), 'ana'), true);
		r = addMessage(r, 'ana', 'Too early', 4, 'm1');
		r = addMessage(follow(r, 'dana', S1, 5), 'ana', 'Read along', 6, 'm2');
		expect(playerView(r, 'dana').following?.messages?.map((m) => m.text)).toEqual(['Read along']);
		expect(playerView(r, 'ana').messages).toHaveLength(2);
	});

	it('sends only what the player chose, and says when messages were read', () => {
		let r = setTwoWay(danaFollowsAna(), true);
		expect(playerView(r, 'ana').followerShares).toEqual(['messages']);
		expect(followersOf(r, 'ana', 'notes')).toEqual([]);
		for (const into of ['talks', 'rooms'] as const)
			expect(goesAlongWith(r, 'dana', into)).toBeUndefined();
		r = chooseShare(chooseShare(r, 'ana', 'notes', true), 'ana', 'talks', true);
		expect(playerView(r, 'dana').following?.shares).toEqual(['messages', 'notes', 'talks']);
		expect(followersOf(r, 'ana', 'notes')).toEqual(['dana']);
		expect(goesAlongWith(r, 'dana', 'talks')).toBe('ana');
		expect(goesAlongWith(r, 'dana', 'rooms')).toBeUndefined();
		expect(goesAlongWith(chooseShare(r, 'ana', 'rooms', true), 'dana', 'rooms')).toBe('ana');
		// Theirs alone to choose, and only what there is.
		expect(chooseShare(r, 'dana', 'notes', true)).toBe(r);
		expect(chooseShare(r, 'ana', 'role', true)).toBe(r);

		r = addMessage(r, 'ana', 'Read', 6, 'm1');
		r = settleFollowing(chooseShare(r, 'ana', 'messages', false), 7);
		expect(playerView(r, 'dana').following?.messages).toBeUndefined();
		r = addMessage(r, 'ana', 'For the Storyteller alone', 8, 'm2');
		r = settleFollowing(chooseShare(r, 'ana', 'messages', true), 9);
		r = addMessage(r, 'ana', 'Read again', 10, 'm3');
		const messages = playerView(r, 'dana').following?.messages;
		expect(messages?.map((m) => m.text)).toEqual(['Read', 'Read again']);
		expect(playerView(r, 'ben').follows).toMatchObject([
			{ since: 5, reads: [{ since: 5, until: 7 }, { since: 9 }] }
		]);
	});

	it('is not there in a slow game', () => {
		const slow = publish(room(false), 'g1', { ...table(), slow: { days: 1 } } as PublicGameState);
		expect(setFollowing(slow, true)).toBe(slow);
		const r = publish(danaFollowsAna(), 'g1', { ...table(), slow: { days: 1 } } as PublicGameState);
		expect(playerView(r, 'dana').following).toBeUndefined();
		expect(playerView(r, 'ana').followers).toBeUndefined();
	});

	it('ends for the whole game when the player sends the follower away', () => {
		const r = danaFollowsAna();
		expect(refuseFollower(r, 'ben', 'dana', 6)).toBe(r);
		const away = refuseFollower(r, 'ana', 'dana', 6);
		expect(followersOf(away, 'ana')).toEqual([]);
		expect(playerView(away, 'dana').mayFollow).toBeUndefined();
		expect(playerView(away, 'eli').mayFollow).toEqual([S1, S2]);
	});

	it('doesn’t start again by itself once it had to end', () => {
		const off = settleFollowing(agreeToFollowers(danaFollowsAna(), 'ana', false), 7);
		expect(hostView(off).follows).toMatchObject([{ until: 7 }]);
		const again = yes(off, 'ana');
		expect(playerView(again, 'dana').following).toBeUndefined();
		expect(playerView(again, 'dana').mayFollow).toEqual([S1]);
		expect(settleFollowing(again, 9)).toBe(again);
	});

	it('starts at most five times a game', () => {
		let r = danaFollowsAna();
		for (let i = 0; i < 4; i++) r = follow(stopFollowing(r, 'dana', 6), 'dana', S1, 7);
		expect(followersOf(r, 'ana')).toEqual(['dana']);
		expect(playerView(stopFollowing(r, 'dana', 8), 'dana').mayFollow).toBeUndefined();
	});

	it('never goes on to another player, after stopping or leaving', () => {
		let r = danaFollowsAna();
		expect(follow(r, 'dana', S2, 6)).toBe(r);
		r = stopFollowing(r, 'dana', 6);
		expect(playerView(r, 'dana')).toMatchObject({ mayFollow: [S1] });
		expect(playerView(r, 'dana').following).toBeUndefined();
		expect(follow(r, 'dana', S2, 6)).toBe(r);
		r = join(leaveRoom(r, 'dana'), 'dana')!;
		expect(playerView(r, 'dana').mayFollow).toEqual([S1]);
		expect(followedBy(follow(r, 'dana', S1, 9), 'dana')).toMatchObject({
			memberId: 'ana',
			since: 9
		});
		// The switch off and on again is no way round it either.
		r = setFollowing(setFollowing(r, false), true);
		expect(playerView(r, 'dana').mayFollow).toEqual([S1]);
	});

	it('goes with the player to another seat', () => {
		const r = seat(danaFollowsAna(), 'ana', S3);
		expect(playerView(r, 'dana').following?.seatId).toBe(S3);
	});

	it.each<[string, (r: RoomState) => RoomState]>([
		['the Storyteller stops allowing it', (r) => setFollowing(r, false)],
		['the player takes back their yes', (r) => agreeToFollowers(r, 'ana', false)],
		['the player has no seat', (r) => unseat(r, 'ana')],
		['the player leaves', (r) => leaveRoom(r, 'ana')],
		['the follower sits down', (r) => seat(r, 'dana', S3)],
		['the follower gets Grim view', (r) => setGrimViewers(r, ['dana'])],
		['the game is over', (r) => gameOver(r, 'g1')],
		['another game starts', (r) => publish(r, 'g2', table())],
		['someone else runs the game', (r) => completeTransfer(r, 'other')]
	])('stops when %s', (_when, change) => {
		const r = change(danaFollowsAna());
		expect(playerView(r, 'dana').following).toBeUndefined();
		expect(followersOf(r, 'ana')).toEqual([]);
		expect(townView(r).followed).toBeUndefined();
		expect(hostView(settleFollowing(r, 9)).follows?.every((f) => f.until === 9) ?? true).toBe(true);
	});

	it('goes on when the Storyteller only moves to their other device', () => {
		const next = completeTransfer(danaFollowsAna(), 'other', { same: true });
		expect(followersOf(settleFollowing(next, 9), 'ana')).toEqual(['dana']);
	});

	it('starts afresh with each game, off', () => {
		const next = settleFollowing(publish(danaFollowsAna(), 'g2', table()), 9);
		expect(next.following).toBeUndefined();
		expect(hostView(next).followingAllowed).toBeUndefined();
		const r = yes(setFollowing(seat(next, 'ben', S2), true), 'ben');
		expect(playerView(r, 'dana').mayFollow).toEqual([S2]);
	});
});
