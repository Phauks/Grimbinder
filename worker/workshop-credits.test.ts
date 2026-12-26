import { describe, expect, it } from 'vitest';
import {
	itemPath,
	type WorkshopDownload,
	type WorkshopList,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';
import { ADMIN_EMAIL, Device, signedIn } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';

const jo = { name: 'Jo Tanaka', work: 'flavour' };
const ana = { name: 'Ana Reyes', link: 'https://ana.example/', work: 'art' };
const credits = [{ place: 'item', people: [jo, ana] }];

const itemOf = async (id: string) =>
	((await (await new Device().get(itemPath(id))).json()) as WorkshopPage).item;
const fileOf = async (id: string, version?: number, device = new Device()) =>
	(await (await device.get(itemPath(id, 'file', version))).json()) as WorkshopDownload;

describe("an item's credits", () => {
	it('show on its page and come with its file, but not in Search', async () => {
		const author = await signedIn('credits@example.com', 'Credits');
		const { id } = await published(author, { credits });
		expect((await itemOf(id)).credits).toEqual(credits);
		expect((await fileOf(id)).credits).toEqual(credits);
		const list = (await (await new Device().get('/api/workshop/items')).json()) as WorkshopList;
		expect(list.items.find((other) => other.id === id)?.credits).toBeUndefined();

		// A new version that says nothing of them keeps them; an empty list takes them out.
		await published(author, { id });
		expect((await itemOf(id)).credits).toEqual(credits);
		await published(author, { id, credits: [] });
		expect((await itemOf(id)).credits).toEqual([]);
	});

	it('are checked, and never inside the file', async () => {
		const author = await signedIn('strict@example.com', 'StrictCredits');
		const wrong = [{ place: 'item', people: [{ ...ana, link: 'http://ana.example' }] }];
		expect((await publish(author, { credits: wrong })).status).toBe(400);
		const seer = { id: 'seer', name: 'Seer', team: 'townsfolk', ability: 'You see.' };
		const file = [
			{ id: '_meta', name: 'Mine' },
			{ ...seer, credit: { people: [ana] } }
		];
		expect((await publish(author, { file })).status).toBe(400);
	});

	it('lose a name an admin takes off, on every version, and never get it back', async () => {
		const author = await signedIn('takenoff@example.com', 'TakenOff');
		const { id } = await published(author, { credits });
		await published(author, { id, beta: true, credits });
		const off = { name: 'jo tanaka' };
		expect((await author.post(itemPath(id, 'uncredit'), off)).status).toBe(404);
		const admin = await signedIn(ADMIN_EMAIL, 'CreditsAdmin');
		expect((await admin.post(itemPath(id, 'uncredit'), off)).status).toBe(200);
		expect((await admin.post(itemPath(id, 'uncredit'), off)).status).toBe(404);

		const left = [{ place: 'item', people: [ana] }];
		expect((await itemOf(id)).credits).toEqual(left);
		expect((await fileOf(id, FIRST_VERSION)).credits).toEqual(left);
		expect((await fileOf(id, 2 * FIRST_VERSION, author)).credits).toEqual(left);
		await author.post(itemPath(id, 'release'), { version: 2 * FIRST_VERSION });
		expect((await itemOf(id)).credits).toEqual(left);

		expect(await (await publish(author, { id, credits })).json()).toEqual({
			ok: false,
			reason: 'taken-off'
		});
	});
});
