import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import type { FriendsResponse } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import type { ProfileResponse } from '../../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import type { PublicGame } from '../../src/lib/core/sync/public-games.ts';
import { Device, openRoom, signedIn } from '../testing/client.ts';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PROFILE = {
	pronouns: 'they/them',
	flavour: 'Always the quiet one.',
	details: [{ label: 'Playing since', text: '2023' }],
	avatar: 'initials'
};

const listOf = async (device: Device): Promise<FriendsResponse> =>
	(await device.get('/api/friends')).json();
const pageOf = async (username: string): Promise<ProfileResponse> =>
	(await new Device().get(`/api/profiles/${username}`)).json();

let rev = 0;
/** Keeps a Profile on the account, as a signed-in device's sync does. */
async function profile(device: Device, item: object, baseRev = 0): Promise<void> {
	const body = { store: 'player', item };
	const answer = await device.put('/api/account/docs/profile/player', { baseRev, body });
	expect(answer.status).toBe(200);
}
async function picture(device: Device, kept: object, baseRev = 0): Promise<void> {
	const text = JSON.stringify(kept);
	const body = { ref: 'picture:player', type: 'application/json', text };
	const id = `picture-${(await sha256Hex(new TextEncoder().encode(`${rev++}`))).slice(0, 8)}`;
	expect((await device.put(`/api/account/docs/media/${id}`, { baseRev, body })).status).toBe(200);
}
async function befriend(
	one: Device & { id: string },
	other: Device & { id: string },
	name: string
) {
	await one.post('/api/friends/requests', { username: name });
	expect((await other.post('/api/friends/accept', { id: one.id })).status).toBe(200);
}

describe("an account's Profile outside games", () => {
	it('gives a key only what its name, scripts and games are, though its page is open to everyone', async () => {
		const bob = await signedIn('bob-keyed@example.com', 'BobKeyed');
		const ann = await signedIn('ann-keyed@example.com', 'AnnKeyed');
		await bob.put('/api/account/adult', { adult: true });
		await profile(bob, { ...PROFILE, sharePronouns: true, publicProfile: true });
		await picture(bob, { picture: PNG });
		const open = await pageOf('BobKeyed');
		expect(open.look).toMatchObject({ pronouns: 'they/them', avatar: 'initials' });

		const keyWith = async (scope: string) => {
			const made = await ann.post('/api/account/keys', { name: 'Look up', scopes: [scope] });
			return { Authorization: `Bearer ${((await made.json()) as { key: string }).key}` };
		};
		const ask = async (name: string, headers: Record<string, string>) =>
			new Device().get(`/api/v1/profiles/${name}`, headers);
		const key = await keyWith('friends.profiles:read');
		const answer = await ask('bobkeyed', key);
		expect(await answer.json()).toEqual({
			username: 'BobKeyed',
			icon: open.icon,
			scripts: [],
			games: 0
		});
		const nobody = await ask('NobodyAtAll', key);
		const refused = await ask('no such name!', key);
		expect([nobody.status, refused.status]).toEqual([404, 404]);
		expect(await nobody.json()).toEqual(await refused.json());

		// No picture either, nothing with another permission, and nothing with no key.
		expect((await new Device().get('/api/profiles/BobKeyed/picture/1', key)).status).toBe(401);
		expect((await ask('BobKeyed', await keyWith('friends.friends:read'))).status).toBe(401);
		expect((await ask('BobKeyed', {})).status).toBe(401);
	});

	it('shows friends its picture, tag-line and details, and its pronouns only once shared', async () => {
		const ann = await signedIn('ann-look@example.com', 'AnnLook');
		const bob = await signedIn('bob-look@example.com', 'BobLook');
		await profile(bob, PROFILE);
		await picture(bob, { picture: PNG, original: 'data:image/png;base64,V0hPTEU=' });
		expect((await listOf(ann)).looks).toEqual({});

		await befriend(ann, bob, 'BobLook');
		const look = (await listOf(ann)).looks?.[bob.id];
		expect(look).toEqual({
			avatar: 'initials',
			tagline: 'Always the quiet one.',
			details: PROFILE.details,
			picture: `/api/friends/picture/${bob.id}/1`
		});

		await profile(bob, { ...PROFILE, sharePronouns: true }, 1);
		expect((await listOf(ann)).looks?.[bob.id].pronouns).toBe('they/them');
		// Cleared, they are gone at once.
		await profile(bob, { ...PROFILE, pronouns: undefined, sharePronouns: true }, 2);
		expect((await listOf(ann)).looks?.[bob.id].pronouns).toBeUndefined();
	});

	it('sends the cut picture to friends alone, never the whole one', async () => {
		const ann = await signedIn('ann-picture@example.com', 'AnnPicture');
		const bob = await signedIn('bob-picture@example.com', 'BobPicture');
		await picture(bob, { picture: PNG, original: 'data:image/png;base64,V0hPTEU=' });
		const path = `/api/friends/picture/${bob.id}/1`;
		expect((await ann.get(path)).status).toBe(404);
		expect((await new Device().get(path)).status).toBe(401);

		await befriend(ann, bob, 'BobPicture');
		const answer = await ann.get(path);
		expect(answer.headers.get('Content-Type')).toBe('image/png');
		const bytes = new Uint8Array(await answer.arrayBuffer());
		expect(btoa(String.fromCharCode(...bytes))).toBe(PNG.split(',')[1]);
		expect((await ann.get(`/api/friends/picture/${bob.id}/2`)).status).toBe(404);

		// No longer friends, no longer theirs to see.
		await bob.post('/api/friends/block', { id: ann.id });
		expect((await ann.get(path)).status).toBe(404);
		expect((await listOf(ann)).looks).toEqual({});
	});

	it('never sends a picture that is a drawing with code, or not a picture', async () => {
		const ann = await signedIn('ann-svg@example.com', 'AnnSvg');
		const bob = await signedIn('bob-svg@example.com', 'BobSvg');
		await picture(bob, { picture: `data:image/svg+xml;base64,${btoa('<svg/>')}` });
		await befriend(ann, bob, 'BobSvg');
		expect((await ann.get(`/api/friends/picture/${bob.id}/1`)).status).toBe(404);
	});

	it('shows everyone the profile page only once it says so', async () => {
		const bob = await signedIn('bob-page@example.com', 'BobPage');
		await profile(bob, { ...PROFILE, sharePronouns: true });
		await picture(bob, { picture: PNG });
		const path = '/api/profiles/BobPage/picture/1';
		expect((await pageOf('BobPage')).look).toBeUndefined();
		expect((await new Device().get(path)).status).toBe(404);

		await profile(bob, { ...PROFILE, publicProfile: true }, 1);
		expect((await pageOf('bobpage')).look).toEqual({
			avatar: 'initials',
			tagline: 'Always the quiet one.',
			details: PROFILE.details,
			picture: path
		});
		expect((await new Device().get(path)).status).toBe(200);
		await profile(bob, { ...PROFILE, publicProfile: true, sharePronouns: true }, 2);
		expect((await pageOf('BobPage')).look?.pronouns).toBe('they/them');

		await profile(bob, PROFILE, 3);
		expect((await pageOf('BobPage')).look).toBeUndefined();
		expect((await new Device().get(path)).status).toBe(404);
	});

	it('shows friends its links, and everyone only once it is open and 18 or over', async () => {
		const ann = await signedIn('ann-links@example.com', 'AnnLinks');
		const bob = await signedIn('bob-links@example.com', 'BobLinks');
		await befriend(ann, bob, 'BobLinks');
		const kept = ['https://www.twitch.tv/bob', 'https://bob.example/'];
		const item = { links: [...kept, 'http://bob.example', 'https://twitch.tv@evil.example/'] };
		const shown = async () => (await pageOf('BobLinks')).look;
		const adult = async (yes: boolean) =>
			expect((await bob.put('/api/account/adult', { adult: yes })).status).toBe(200);

		// What isn't a checked https link never leaves the account, even written there directly.
		await profile(bob, item);
		expect((await listOf(ann)).looks?.[bob.id].links).toEqual(kept);
		expect(await shown()).toBeUndefined();

		await profile(bob, { ...item, publicProfile: true }, 1);
		expect(await shown()).toEqual({});
		await adult(true);
		expect((await shown())?.links).toEqual(kept);
		// Taken back, they are for friends again.
		await adult(false);
		expect(await shown()).toEqual({});
		expect((await listOf(ann)).looks?.[bob.id].links).toEqual(kept);
	});

	it('shows flags to friends and to everyone only once each is chosen, and at 18 or over', async () => {
		const ann = await signedIn('ann-flags@example.com', 'AnnFlags');
		const bob = await signedIn('bob-flags@example.com', 'BobFlags');
		await befriend(ann, bob, 'BobFlags');
		const shown = { ids: ['trans', 'bi'], place: 'name' };
		const chosen = { ...shown, agreed: '2026-12-23T06:00:00.000Z' };
		const toFriends = async () => (await listOf(ann)).looks?.[bob.id].flags;
		const toEveryone = async () => (await pageOf('BobFlags')).look?.flags;

		// An open page and a yes to 18 or over show nobody his flags: each has its own switch.
		await bob.put('/api/account/adult', { adult: true });
		await profile(bob, { publicProfile: true, flags: chosen });
		expect(await toFriends()).toBeUndefined();
		expect(await toEveryone()).toBeUndefined();

		await profile(bob, { publicProfile: true, flags: { ...chosen, friends: true } }, 1);
		expect(await toFriends()).toEqual(shown);
		expect(await toEveryone()).toBeUndefined();

		await profile(bob, { publicProfile: true, flags: { ...chosen, everyone: true } }, 2);
		expect(await toEveryone()).toEqual(shown);
		await bob.put('/api/account/adult', { adult: false });
		expect(await toEveryone()).toBeUndefined();
		expect(await toFriends()).toEqual(shown);

		// Cleared, they are gone at once.
		await bob.put('/api/account/adult', { adult: true });
		await profile(bob, { publicProfile: true }, 3);
		expect(await toFriends()).toBeUndefined();
		expect(await toEveryone()).toBeUndefined();
	});

	it("shows the host's links on their public game's page, while everyone may see them", async () => {
		const bob = await signedIn('bob-host@example.com', 'BobHost');
		await bob.put('/api/account/adult', { adult: true });
		const links = ['https://youtube.com/@bob'];
		await profile(bob, { links });
		const { code, host } = await openRoom(bob);
		host.sendRaw(
			JSON.stringify({
				type: 'listing',
				listing: { name: 'Town', description: '', tags: [], language: 'en', talk: 'voice' }
			})
		);
		await host.until(() => host.last('listing')?.listing);
		const game = async (): Promise<PublicGame> =>
			(await new Device().get(`/api/public-games/${code}`)).json();

		expect(await game()).toMatchObject({ host: 'BobHost' });
		expect((await game()).hostLinks).toBeUndefined();
		await profile(bob, { links, publicProfile: true }, 1);
		expect((await game()).hostLinks).toEqual(links);
		await profile(bob, { publicProfile: true }, 2);
		expect((await game()).hostLinks).toBeUndefined();
		host.close();
	});
});
