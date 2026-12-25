import { describe, expect, it } from 'vitest';
import type {
	GroupChangeResponse,
	GroupMembersResponse,
	GroupsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { signedIn, type Device } from '../testing/client.ts';

const groupsOf = async (device: Device) =>
	((await (await device.get('/api/friends/groups')).json()) as GroupsResponse).groups;
const post = (device: Device, action: string, body: object) =>
	device.post(`/api/friends/groups/${action}`, body);
const membersOf = async (device: Device, code: string) =>
	((await (await post(device, 'members', { code })).json()) as GroupMembersResponse).members.map(
		({ username }) => username
	);

/** A group of Ann's that Bob, then Cat, joined. */
async function group(name: string) {
	const [ann, bob, cat] = [
		await signedIn(`ann-${name}@example.com`, `ann-${name}`),
		await signedIn(`bob-${name}@example.com`, `bob-${name}`),
		await signedIn(`cat-${name}@example.com`, `cat-${name}`)
	];
	const { code } = (await (await post(ann, 'create', { name })).json()) as Extract<
		GroupChangeResponse,
		{ ok: true }
	>;
	for (const other of [bob, cat]) {
		await post(other, 'join', { code });
		await post(ann, 'approve', { code, id: other.id });
		// Members joined at the same millisecond have no order to test.
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	return { ann, bob, cat, code };
}

// Trevor, 2026-12-22: "new group owners" instead of a group that goes with its owner.
describe('a group whose owner goes', () => {
	it('passes to the member in it longest when the owner leaves', async () => {
		const { ann, bob, cat, code } = await group('leaves');
		await post(ann, 'leave', { code });
		expect(await groupsOf(ann)).toEqual([]);
		expect((await groupsOf(bob))[0]).toMatchObject({ code, owner: true, members: 2 });
		expect((await groupsOf(cat))[0]).toMatchObject({ code, owner: false, members: 2 });
		expect(await membersOf(bob, code)).toEqual(['bob-leaves', 'cat-leaves']);
	});

	it('passes on when the owner deletes their account', async () => {
		const { ann, bob, cat, code } = await group('deletes');
		expect((await ann.delete('/api/account')).ok).toBe(true);
		expect((await groupsOf(bob))[0]).toMatchObject({ code, owner: true, members: 2 });
		expect(await groupsOf(cat)).toHaveLength(1);
	});

	it('goes to the member the owner chose, who alone may then change it', async () => {
		const { ann, bob, cat, code } = await group('chosen');
		expect((await post(ann, 'owner', { code, id: cat.id })).status).toBe(200);
		expect((await groupsOf(cat))[0]).toMatchObject({ owner: true, members: 3 });
		expect((await groupsOf(ann))[0]).toMatchObject({ owner: false });
		expect((await post(ann, 'members', { code })).status).toBe(404);
		expect((await post(ann, 'delete', { code })).status).toBe(404);
		expect(await groupsOf(bob)).toHaveLength(1);
	});

	it('is deleted with nobody left in it, and for everyone when its owner says so', async () => {
		const alone = await signedIn('alone@example.com', 'alone-owner');
		const { code } = (await (await post(alone, 'create', { name: 'Alone' })).json()) as Extract<
			GroupChangeResponse,
			{ ok: true }
		>;
		await post(alone, 'leave', { code });
		expect(await (await post(alone, 'join', { code })).json()).toMatchObject({
			ok: false,
			reason: 'not-found'
		});

		const { ann, bob, code: shared } = await group('deleted');
		expect((await post(ann, 'delete', { code: shared })).status).toBe(200);
		expect(await groupsOf(bob)).toEqual([]);
	});

	it('only its owner can hand over, and only to a member', async () => {
		const { ann, bob, cat, code } = await group('refused');
		const dan = await signedIn('dan-refused@example.com', 'dan-refused');
		expect((await post(bob, 'owner', { code, id: cat.id })).status).toBe(404);
		expect((await post(ann, 'owner', { code, id: dan.id })).status).toBe(404);
		expect((await post(ann, 'owner', { code, id: ann.id })).status).toBe(404);
		expect((await post(bob, 'delete', { code })).status).toBe(404);
		expect((await groupsOf(ann))[0]).toMatchObject({ owner: true, members: 3 });
	});
});

// Trevor, 2026-12-24: who runs a group shows before asking to join, and owners can rename it.
describe('looking up a group and renaming it', () => {
	it('shows its owner and size to someone with the code, and asks nothing of it', async () => {
		const { ann, code } = await group('looked');
		const dan = await signedIn('dan-looked@example.com', 'dan-looked');
		expect(await (await post(dan, 'preview', { code })).json()).toEqual({
			ok: true,
			group: { name: 'looked', owner: 'ann-looked', members: 3 }
		});
		expect(await groupsOf(dan)).toEqual([]);
		expect((await groupsOf(ann))[0].requests).toBeUndefined();
		expect(await (await post(dan, 'preview', { code: 'ZZZZZZZZ' })).json()).toEqual({
			ok: false,
			reason: 'not-found'
		});
	});

	it('takes a new name from its owner alone', async () => {
		const { ann, bob, code } = await group('renamed');
		expect((await post(bob, 'rename', { code, name: 'Mine now' })).status).toBe(404);
		expect((await post(ann, 'rename', { code, name: '   ' })).status).toBe(404);
		expect((await post(ann, 'rename', { code, name: '  Lantern   Street ' })).status).toBe(200);
		expect((await groupsOf(bob))[0].name).toBe('Lantern Street');
	});
});
