import { describe, expect, it } from 'vitest';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type AdminLog
} from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	ADMIN_GROUPS_API,
	type AdminGroups
} from '../../src/lib/core/protocol/admin/admin-groups-protocol.ts';
import type {
	GroupChangeResponse,
	GroupMembersResponse,
	GroupsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { friendGroup } from './groups.ts';
import { reportBox } from '../report-box.ts';
import { ADMIN_EMAIL, signedIn, testEnv, type Device } from '../testing/client.ts';
import { endOldData } from '../time-limits.ts';

// Trevor, 2026-12-24: "Player groups as well, but we can limit number of free licenses they have".

type Person = Device & { id: string };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Signed in once: an address gets only so many codes an hour. */
let admin: ReturnType<typeof signedIn> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL));

const post = (device: Device, action: string, body: object) =>
	device.post(`/api/friends/groups/${action}`, body);
const act = async (body: object) => (await (await theAdmin()).post(ADMIN_ACT_API, body)).status;
const give = (group: string, count: number, days: number | null | 'keep' = null) =>
	act({
		action: 'give-group',
		group,
		count,
		reason: 'Testing',
		...(days !== 'keep' && { days })
	});
const hold = async (owner: Device, code: string, { id }: Person, on = true) =>
	(await post(owner, 'license', { code, id, on })).status;
const hasPro = async (device: Device) => (await device.session()).pro;
const adminGroups = async (code?: string) =>
	((await (await (await theAdmin()).post(ADMIN_GROUPS_API, { code })).json()) as AdminGroups)
		.groups;
const mine = async (device: Device) =>
	((await (await device.get('/api/friends/groups')).json()) as GroupsResponse).groups[0];

/** A group of Ann's that Bob and Cat are in. */
async function group(name: string) {
	const [ann, bob, cat] = await Promise.all(
		['ann', 'bob', 'cat'].map((who) => signedIn(`${who}-${name}@example.com`, `${who}-${name}`))
	);
	const { code } = (await (await post(ann, 'create', { name })).json()) as Extract<
		GroupChangeResponse,
		{ ok: true }
	>;
	for (const other of [bob, cat]) {
		await post(other, 'join', { code });
		await post(ann, 'approve', { code, id: other.id });
	}
	return { ann, bob, cat, code };
}

describe('a group with Pro licenses', () => {
	it('has as many as an admin gave it, which its owner gives to members', async () => {
		const { ann, bob, cat, code } = await group('lic-many');
		const dan = await signedIn('dan-lic-many@example.com');
		expect(await hold(ann, code, bob)).toBe(404);
		expect((await bob.post(ADMIN_GROUPS_API, { code })).status).toBe(404);
		expect(await give(code, 1, 90)).toBe(200);
		expect([await hold(bob, code, bob), await hold(ann, code, dan)]).toEqual([404, 404]);

		expect(await hold(ann, code, bob)).toBe(200);
		expect(await hold(ann, code, cat)).toBe(409);
		expect([await hasPro(bob), await hasPro(cat)]).toEqual([true, false]);
		const { user } = await bob.session();
		expect(user?.given).toMatchObject({ reason: 'Testing', group: 'lic-many' });
		expect(user?.notices).toMatchObject([{ action: 'give-pro', group: 'lic-many' }]);
		expect((await mine(bob)).pro?.until).toBe(user!.given!.until);
		expect(await mine(cat)).not.toHaveProperty('pro');

		// More of them, lasting as long as before; never fewer than are held.
		expect(await give(code, 2, 'keep')).toBe(200);
		expect(await hold(ann, code, cat)).toBe(200);
		expect(await give(code, 1)).toBe(409);
		expect((await cat.session()).user?.given?.until).toBe(user!.given!.until);

		const [listed] = (await adminGroups()).filter((each) => each.code === code);
		expect(listed).toMatchObject({ name: 'lic-many', members: 3, licenses: { count: 2 } });
		expect(listed.licenses!.holders.map(({ id }) => id)).toEqual([bob.id, cat.id]);
		const log = (await (await (await theAdmin()).post(ADMIN_LOG_API)).json()) as AdminLog;
		expect(log.lines[0]).toMatchObject({ action: 'give-group', groupName: 'lic-many', count: 2 });
	});

	it('gets one back from a member who hands it back, leaves or is removed', async () => {
		const { ann, bob, cat, code } = await group('lic-back');
		await give(code, 1);
		await hold(ann, code, bob);
		const notices = (await bob.session()).user?.notices;
		expect((await post(bob, 'hand-back', { code })).status).toBe(200);
		expect(await hasPro(bob)).toBe(false);
		// They did it themselves, so nothing new tells them.
		expect((await bob.session()).user?.notices).toEqual(notices);

		await hold(ann, code, cat);
		await post(cat, 'leave', { code });
		expect(await hasPro(cat)).toBe(false);
		await hold(ann, code, bob);
		await post(ann, 'remove', { code, id: bob.id });
		expect(await hasPro(bob)).toBe(false);
		const people = (await (await post(ann, 'members', { code })).json()) as GroupMembersResponse;
		expect(people.licenses).toMatchObject({ count: 1, holders: [] });
	});

	it('ends them all when an admin takes them back or the group is deleted', async () => {
		const { ann, bob, code } = await group('lic-gone');
		await give(code, 1);
		await hold(ann, code, bob);
		expect(await act({ action: 'take-group', group: code })).toBe(200);
		expect(await hasPro(bob)).toBe(false);
		expect((await bob.session()).user?.notices?.at(-1)).toMatchObject({
			action: 'take-pro',
			group: 'lic-gone'
		});
		await give(code, 1);
		await hold(ann, code, bob);
		await post(ann, 'delete', { code });
		expect(await hasPro(bob)).toBe(false);
		expect((await adminGroups()).some((each) => each.code === code)).toBe(false);
		expect(await give(code, 1)).toBe(404);
	});

	it('leaves Pro that was given to the member alone', async () => {
		const { ann, bob, code } = await group('lic-both');
		await act({ action: 'give-pro', account: bob.id, days: 30, reason: 'Art' });
		await give(code, 1);
		await hold(ann, code, bob);
		expect((await bob.session()).user?.given).not.toHaveProperty('group');
		await act({ action: 'take-group', group: code });
		expect((await bob.session()).user?.given?.reason).toBe('Art');
	});

	it('can’t be given out by a suspended owner, who may still take one back', async () => {
		const { ann, bob, code } = await group('lic-susp');
		await give(code, 2);
		await hold(ann, code, bob);
		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(ann.id));
		await user.moderate({ suspend: { until: null, rule: 'spam', reason: 'Adverts', at: 0 } });
		expect(await hold(ann, code, ann)).toBe(403);
		expect(await hold(ann, code, bob, false)).toBe(200);
		expect(await hasPro(bob)).toBe(false);
	});

	it('forgets them and who held one the night after they end', async () => {
		const { ann, bob, code } = await group('lic-night');
		await give(code, 1, 30);
		await hold(ann, code, bob);
		await endOldData(testEnv, Date.now() + 29 * DAY_MS);
		expect((await friendGroup(testEnv, code).licenses(Date.now()))?.holders).toEqual([bob.id]);
		await endOldData(testEnv, Date.now() + 31 * DAY_MS);
		expect(await friendGroup(testEnv, code).licenses(Date.now())).toBeUndefined();
		expect(await reportBox(testEnv).licensedGroups()).not.toContain(code);
	});
});
