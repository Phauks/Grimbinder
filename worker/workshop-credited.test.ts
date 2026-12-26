import { describe, expect, it } from 'vitest';
import {
	itemPath,
	WORKSHOP_LIST_API,
	WORKSHOP_MINE_API,
	type WorkshopMine,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import { WORKSHOP_ANSWER_API } from '../src/lib/core/workshop/workshop-people.ts';
import { deleteAccount } from './account/delete.ts';
import { accountExport } from './account/export.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';
import { workshop } from './workshop-api.ts';

const jo = { name: 'Jo Tanaka', work: 'flavour' };
const credits = [{ place: 'item', people: [jo] }];
const as = (user: string) => ({ credits, accounts: [{ name: jo.name, user }] });

const pageOf = async (id: string, device = new Device()) =>
	(await (await device.get(itemPath(id))).json()) as WorkshopPage;
const mineOf = async (device: Device) =>
	(await (await device.get(WORKSHOP_MINE_API)).json()) as WorkshopMine;
const answer = (device: Device, credit: string, said: object) =>
	device.post(WORKSHOP_ANSWER_API, { credit, ...said });

describe('a credit tied to an account', () => {
	it('links once they accept, and only the author sees who was asked until then', async () => {
		const author = await signedIn('ties@example.com', 'Ties');
		const person = await signedIn('jo@example.com', 'JoT');
		const { id } = await published(author, as('jot'));
		const asked = { name: jo.name, user: 'JoT', accepted: false };
		expect((await pageOf(id)).credited).toEqual([]);
		expect(JSON.stringify(await pageOf(id))).not.toContain('JoT');
		expect((await pageOf(id, author)).credited).toEqual([asked]);
		expect((await mineOf(author)).credited).toEqual({ [id]: [asked] });
		expect((await mineOf(person)).invitations).toMatchObject([
			{ from: 'Ties', credit: { id, as: jo.name, works: ['flavour'] } }
		]);

		expect((await answer(author, id, { accept: true })).status).toBe(404);
		expect((await answer(person, id, { accept: true })).status).toBe(200);
		expect((await pageOf(id)).credited).toEqual([{ ...asked, accepted: true }]);
		expect((await pageOf(id, person)).creditsYou).toBe(true);
		expect((await mineOf(person)).invitations).toEqual([]);

		// A new version with the same account doesn't ask again; one without it lets go of them.
		await published(author, { id, ...as('JoT') });
		expect((await pageOf(id)).credited).toEqual([{ ...asked, accepted: true }]);
		await published(author, { id, credits, accounts: [] });
		expect((await pageOf(id, author)).credited).toEqual([]);
	});

	it('goes when they decline, for good, and with their name when they want', async () => {
		const author = await signedIn('asks@example.com', 'Asks');
		const person = await signedIn('declines@example.com', 'Declines');
		const { id } = await published(author, as('Declines'));
		expect((await answer(person, id, { accept: false })).status).toBe(200);
		const page = await pageOf(id, author);
		expect(page.credited).toEqual([]);
		expect(page.item.credits).toEqual(credits);
		// The same answer as for a username nobody has.
		for (const user of ['Declines', 'NobodyHere']) {
			expect(await (await publish(author, { id, ...as(user) })).json()).toEqual({
				ok: false,
				reason: 'who',
				who: user
			});
		}

		const other = await published(author, as('Declines'));
		await answer(person, other.id, { accept: true });
		await answer(person, other.id, { accept: false, takeOff: true });
		expect((await pageOf(other.id, author)).item.credits).toEqual([]);
		expect(await (await publish(author, { id: other.id, credits })).json()).toMatchObject({
			reason: 'taken-off'
		});
	});

	it('needs no asking for its own author, and an admin’s take-off lets go of it', async () => {
		const author = await signedIn('own@example.com', 'OwnWork');
		const { id } = await published(author, as('ownwork'));
		expect((await pageOf(id)).credited).toEqual([
			{ name: jo.name, user: 'OwnWork', accepted: true }
		]);
		const admin = await signedIn(ADMIN_EMAIL, 'TiesAdmin');
		await admin.post(itemPath(id, 'uncredit'), { name: jo.name });
		expect((await pageOf(id, author)).credited).toEqual([]);
	});

	it('follows a new username, and is in the copy of their data', async () => {
		const author = await signedIn('follows@example.com', 'Follows');
		const person = await signedIn('renamed@example.com', 'BeforeName');
		const { id } = await published(author, as('BeforeName'));
		await answer(person, id, { accept: true });
		await person.put('/api/account/username', { username: 'AfterName' });
		expect((await pageOf(id)).credited).toMatchObject([{ user: 'AfterName' }]);
		const copy = (await accountExport(testEnv, person.id)) as { workshop: { credits: unknown } };
		expect(copy.workshop.credits).toMatchObject([
			{ id, as: jo.name, works: ['flavour'], from: 'Follows', accepted: true }
		]);
	});

	it('lets go of a deleted account, and of its name when that was the username', async () => {
		const author = await signedIn('outlives@example.com', 'Outlives');
		const person = await signedIn('leaving@example.com', 'Leaving');
		const typed = await published(author, as('Leaving'));
		const named = [{ place: 'item', people: [{ name: 'Leaving', work: 'flavour' }] }];
		const byUsername = await published(author, {
			credits: named,
			accounts: [{ name: 'Leaving', user: 'Leaving' }]
		});
		for (const { id } of [typed, byUsername]) await answer(person, id, { accept: true });
		await person.put('/api/account/username', { username: 'LeavingNow' });
		await deleteAccount(testEnv, new URL('http://localhost/'), person.id);
		const [first, second] = [await pageOf(typed.id, author), await pageOf(byUsername.id, author)];
		expect([first.credited, second.credited]).toEqual([[], []]);
		expect(first.item.credits).toEqual(credits);
		expect(second.item.credits).toEqual([]);
	});

	it('tells a key only who accepted, and never an account id to anyone', async () => {
		const author = await signedIn('keyed@example.com', 'KeyedTies');
		const person = await signedIn('keyless@example.com', 'KeylessJo');
		const { id } = await published(author, as('KeylessJo'));
		const made = await author.post('/api/account/keys', {
			name: 'Reads',
			scopes: ['workshop.pages:read']
		});
		const { key } = (await made.json()) as { key: string };
		const keyed = async () =>
			(
				await new Device().get(`/api/v1/workshop/items/${id}`, { Authorization: `Bearer ${key}` })
			).text();
		expect(await keyed()).not.toContain('KeylessJo');
		await answer(person, id, { accept: true });
		const answers = [
			await keyed(),
			await (await author.get(itemPath(id))).text(),
			await (await person.get(itemPath(id))).text(),
			await (await person.post(itemPath(id, 'download'))).text(),
			await (await new Device().get(WORKSHOP_LIST_API)).text(),
			await (await author.get(WORKSHOP_MINE_API)).text()
		];
		expect(answers[0]).toContain('KeylessJo');
		expect(answers[4]).toContain(id);
		for (const said of answers) {
			expect(said).not.toContain(person.id);
			expect(said).not.toContain(author.id);
		}
	});

	it('tells a publish who was asked only when its account works on the item', async () => {
		const author = await signedIn('works@example.com', 'WorksOnIt');
		await signedIn('askedjo@example.com', 'AskedJo');
		const stranger = await signedIn('guesses@example.com', 'Guesses');
		const { id } = await published(author, as('AskedJo'));
		const store = workshop(testEnv);
		expect(await store?.credited(id, author.id)).toHaveLength(1);
		expect(await store?.credited(id, stranger.id)).toEqual([]);
		expect(await (await publish(stranger, { id, ...as('AskedJo') })).json()).toEqual({
			ok: false,
			reason: 'not-yours'
		});
	});

	it('only ever names someone the item credits', async () => {
		const author = await signedIn('stray@example.com', 'Stray');
		const accounts = [{ name: 'Someone Else', user: 'Stray' }];
		expect((await publish(author, { credits, accounts })).status).toBe(400);
	});
});
