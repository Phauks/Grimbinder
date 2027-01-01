import { describe, expect, it } from 'vitest';
import type {
	AskRequest,
	FriendsResponse
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import type {
	GroupChangeResponse,
	GroupsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { mayNotifyGroups } from '../schedule-routes.ts';
import { MAX_GAME_NOTICES_A_DAY } from '../schedule.ts';
import { openRoom, signedIn, testEnv, type Device } from '../testing/client.ts';
import { friendBook } from './routes.ts';
import { pushAddress } from '../testing/push-address.ts';

// Asking for more players (plan M242), through the real routes.
const ask = (who: Device, body: AskRequest) => who.post('/api/friends/ask', body);
const invitesOf = async (who: Device) =>
	((await (await who.get('/api/friends')).json()) as FriendsResponse).invites ?? [];
const gamesOf = async (who: Device) =>
	((await (await who.get('/api/friends/groups')).json()) as GroupsResponse).groups[0].games;

let rooms = 0;
/** Ann's room and group: Fay her friend, Gil a member of the group. */
async function setUp() {
	const n = ++rooms;
	const [ann, fay, gil] = await Promise.all(
		['ann', 'fay', 'gil'].map((name) =>
			signedIn(`ask-${name}-${n}@example.com`, `ask-${name}-${n}`)
		)
	);
	await ann.post('/api/friends/requests', { username: `ask-fay-${n}` });
	await fay.post('/api/friends/accept', { id: ann.id });
	const { code: group } = (await (
		await ann.post('/api/friends/groups/create', { name: `Cafe ${n}` })
	).json()) as Extract<GroupChangeResponse, { ok: true }>;
	await gil.post('/api/friends/groups/join', { code: group });
	await ann.post('/api/friends/groups/approve', { code: group, id: gil.id });
	const { code } = await openRoom(ann);
	return { ann, fay, gil, group, code };
}

describe('asking for more players', () => {
	it('invites friends and shows the group the room needs them', async () => {
		const { ann, fay, gil, group, code } = await setUp();
		const body = { code, title: 'Last Orders', friends: true, groups: [group] };
		expect(await (await ask(ann, body)).json()).toEqual({ ok: true });
		expect(await invitesOf(fay)).toMatchObject([{ code, title: 'Last Orders' }]);
		expect(await gamesOf(gil)).toMatchObject([{ room: code, needsPlayers: true }]);
		// Not again for ten minutes.
		expect(await (await ask(ann, body)).json()).toEqual({ ok: false, reason: 'soon' });
	});

	/** Gil turns the group's news on, on a device; returns when it was last sent any. */
	async function listening(gil: Awaited<ReturnType<typeof setUp>>['gil'], group: string) {
		const address = await pushAddress(gil.id);
		await gil.put('/api/friends/push', { on: true, kind: 'groups', address });
		await gil.post('/api/friends/groups/notify', { code: group, notify: true });
		return async () =>
			(await friendBook(testEnv, gil.id).pushDevice(address.endpoint, 'groups')).pushedAt;
	}

	it('tells members who turned the group’s news on', async () => {
		const { ann, gil, group, code } = await setUp();
		const heard = await listening(gil, group);
		await ask(ann, { code, title: '', friends: false, groups: [group] });
		expect(await heard()).toBeDefined();
	});

	it('only shows in the group once the day’s notifications are used up', async () => {
		const { ann, gil, group, code } = await setUp();
		const heard = await listening(gil, group);
		for (let n = 0; n < MAX_GAME_NOTICES_A_DAY; n++)
			expect(await mayNotifyGroups(testEnv, ann.id)).toBe(true);
		await ask(ann, { code, title: '', friends: false, groups: [group] });
		expect(await gamesOf(gil)).toMatchObject([{ needsPlayers: true }]);
		expect(await heard()).toBeUndefined();
	});

	it('asks only those chosen', async () => {
		const { ann, fay, gil, group, code } = await setUp();
		await ask(ann, { code, title: '', friends: false, groups: [group] });
		expect(await invitesOf(fay)).toEqual([]);
		expect(await gamesOf(gil)).toHaveLength(1);
	});

	it('is only for whoever runs the room, and their own groups', async () => {
		const { ann, fay, gil, group, code } = await setUp();
		const theirs = { code, title: '', friends: true, groups: [group] };
		expect(await (await ask(gil, theirs)).json()).toEqual({ ok: false, reason: 'unavailable' });
		expect((await ask(ann, { ...theirs, friends: false, groups: ['ZZZZZZZZ'] })).status).toBe(400);
		expect(await invitesOf(fay)).toEqual([]);
		expect(await gamesOf(gil)).toEqual([]);
	});
});
