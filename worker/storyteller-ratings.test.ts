import { beforeAll, describe, expect, it } from 'vitest';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { PublicGame } from '../src/lib/core/sync/public-games.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import type { ProfileResponse } from '../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import { emptyFeedback, type RatingProgress } from '../src/lib/core/feedback/index.ts';
import { runInDurableObject } from 'cloudflare:test';
import { VOTE_MS } from '../src/lib/core/feedback/index.ts';
import type { AccountEnv } from './account/objects.ts';
import { Device, memberId, openRoom, RoomPhone, signedIn, testEnv } from './testing/client.ts';

type Person = Device & { id: string };
const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;

const pageOf = async (username: string): Promise<ProfileResponse> =>
	(await new Device().get(`/api/profiles/${username}`)).json();
const progress = async (device: Device): Promise<RatingProgress> =>
	(await device.get('/api/account/storyteller-rating')).json();

/** Keeps the switch on the account, as a signed-in device's sync does. */
async function share(device: Device, shareRating: boolean, baseRev: number): Promise<void> {
	const body = { store: 'player', item: { avatar: 'initials', shareRating } };
	const answer = await device.put('/api/account/docs/profile/player', { baseRev, body });
	expect(answer.status).toBe(200);
}

const listing = {
	name: 'Lantern night',
	description: '',
	tags: [],
	players: 'everyone' as const,
	language: 'en' as const,
	talk: 'voice' as const
};

/** Tells `game` to `players`, who each give the Storyteller `stars` once it ends. */
async function tell(host: Person, game: string, players: Device[], stars: number) {
	const room = await openRoom(host);
	const seats = players.map((_, i) => `s${i + 1}` as SeatId);
	const state = {
		seats: seats.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }))
	} as unknown as PublicGameState;
	const phones = await Promise.all(
		players.map((device) => RoomPhone.connect(room.code, 'player', undefined, device))
	);
	await Promise.all(phones.map((p) => p.until(() => view(p), 'joining')));
	room.host.send({ type: 'publish', gameId: game, state });
	for (const [i, phone] of phones.entries()) {
		phone.send({ type: 'request', name: `Player ${i + 1}` });
		await phone.until(() => view(phone)?.me.name, 'its name');
		room.host.send({ type: 'seat', memberId: await memberId(phone.key), seatId: seats[i] });
		await phone.until(() => view(phone)?.me.seatId === seats[i], 'a seat');
	}
	room.host.send({ type: 'game-over', gameId: game });
	for (const phone of phones) {
		await phone.until(() => view(phone)?.endedGameId === game, 'the end');
		phone.send({
			type: 'feedback',
			gameId: game,
			feedback: { ...emptyFeedback(), rating: 1, storyteller: stars, accolades: ['pacing'] }
		});
		await phone.until(() => view(phone)?.feedback, 'its feedback');
	}
	return room;
}

describe("a Storyteller's public rating", () => {
	let host: Person;
	let players: Person[];
	let code: string;
	const listed = async (): Promise<PublicGame> =>
		(await new Device().get(`/api/public-games/${code}`)).json();

	beforeAll(async () => {
		host = await signedIn('rated-host@example.com', 'RatedHost');
		players = await Promise.all(
			[1, 2, 3, 4, 5].map((n) => signedIn(`rated-player-${n}@example.com`))
		);
		await host.put('/api/account/adult', { adult: true });
	});

	it('counts signed-in players in a seat, never the Storyteller’s own phone', async () => {
		await tell(host, 'rated-1', [...players, new Device(), host], 5);
		await expect.poll(() => progress(host)).toEqual({ ratings: 5, players: 5, games: 1 });
	});

	it('shows once it is turned on and enough people have rated', async () => {
		await share(host, true, 0);
		await tell(host, 'rated-2', players, 5);
		await expect.poll(async () => (await progress(host)).games).toBe(2);
		expect((await pageOf('RatedHost')).rating).toBeUndefined();

		const room = await tell(host, 'rated-3', players, 4.5);
		code = room.code;
		await expect.poll(() => progress(host)).toEqual({ ratings: 15, players: 5, games: 3 });
		// Each player's latest, and the Storyteller's stars rather than the game's.
		expect((await pageOf('RatedHost')).rating).toEqual({
			rating: 4.5,
			players: 5,
			games: 3,
			accolades: [{ id: 'pacing', count: 15 }]
		});
		room.host.send({ type: 'listing', listing });
		await room.host.until(() => room.host.last('listing'), 'its listing');
		expect((await listed()).hostRating).toEqual({ rating: 4.5, players: 5 });
	});

	it('says nothing about who gave which, in a download either', async () => {
		const file = (await (await host.get('/api/account/export')).json()) as {
			storytellerRatings: object[];
		};
		expect(file.storytellerRatings).toHaveLength(15);
		for (const kept of file.storytellerRatings)
			expect(Object.keys(kept).sort()).toEqual(['accolades', 'at', 'game', 'rating']);
	});

	it('is gone at once when turned off, or without the yes to being 18', async () => {
		await share(host, false, 1);
		expect((await pageOf('RatedHost')).rating).toBeUndefined();
		expect((await listed()).hostRating).toBeUndefined();
		await share(host, true, 2);
		expect((await pageOf('RatedHost')).rating).toBeDefined();
		await host.put('/api/account/adult', { adult: false });
		expect((await pageOf('RatedHost')).rating).toBeUndefined();
		expect((await listed()).hostRating).toBeUndefined();
	});

	it('ends after two years, in the nightly job for an account nobody opens', async () => {
		const users = (testEnv as unknown as AccountEnv).ACCOUNT_USERS;
		const user = users.get(users.idFromName(host.id));
		const kept = () =>
			runInDurableObject(
				user,
				(_object, state) =>
					state.storage.sql.exec('SELECT 1 FROM storyteller_vote').toArray().length
			);
		await user.use(Date.now());
		expect(await kept()).toBe(15);
		await user.use(Date.now() + VOTE_MS + 1000);
		expect(await kept()).toBe(0);
	});
});
