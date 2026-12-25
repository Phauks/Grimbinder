import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_ACT_API } from '../../src/lib/features/admin/act-protocol.ts';
import {
	MAX_PUBLIC,
	PUBLIC_PER_DAY_NEW,
	PUBLIC_QUIET_MS,
	PUBLIC_RECEIVED_PER_DAY,
	type RulingBoard
} from '../../src/lib/features/rulings/rulings-protocol.ts';
import { ADMIN_EMAIL, signedIn, testEnv } from '../testing/client.ts';
import {
	act,
	agree,
	ask,
	audience,
	befriend,
	done,
	list,
	liveRoom,
	newPerson,
	QUESTION,
	type Person
} from '../testing/rulings.ts';

/** Asking the general public how to rule (Trevor, 2026-12-25), through the real routes and objects. */
const pool = () => testEnv.RULING_POOLS.get(testEnv.RULING_POOLS.idFromName('all'));
const sayAge = async (who: Person, adult: boolean) =>
	expect((await who.put('/api/account/adult', { adult })).status).toBe(200);

const opened: Person[] = [];
/** Someone 18 or over; `open` takes the general public's questions. */
async function adult(open = false): Promise<Person> {
	const person = await newPerson();
	await sayAge(person, true);
	if (open) {
		await agree(person, 'public');
		opened.push(person);
	}
	return person;
}
// Everyone is in one pool, so each test leaves it empty.
afterEach(async () => {
	for (const { id } of opened.splice(0)) await pool().forget(id);
});

const askPublic = (who: Person, more: object = {}) => ask(who, [], { public: true, ...more });

describe('taking questions from the general public', () => {
	it('is off until they say yes, and only for people 18 or over', async () => {
		const [ann, ben] = [await adult(), await newPerson()];
		expect((await list(ben)).public).toBe(false);
		expect((await act(ben, 'agree', { from: 'public', on: true })).status).toBe(403);
		expect((await audience(ann)).public).toBe(0);
		expect((await act(ann, 'ask', { question: QUESTION, to: [], public: true })).status).toBe(409);

		await sayAge(ben, true);
		opened.push(ben);
		expect((await agree(ben, 'public')).public).toBe(true);
		expect((await audience(ann)).public).toBe(1);
		await agree(ben, 'public', false);
		expect((await audience(ann)).public).toBe(0);
	});

	it('ends, with the questions not answered yet, when they take back their age', async () => {
		const [ann, ben] = [await adult(), await adult(true)];
		await askPublic(ann);
		expect((await list(ben)).received).toHaveLength(1);
		await sayAge(ben, false);
		expect(await list(ben)).toMatchObject({ public: false, received: [] });
		// Off the list for good, not only while they say no.
		await sayAge(ben, true);
		expect((await list(ben)).public).toBe(false);
		expect((await audience(ann)).public).toBe(0);
	});

	it('reaches nobody who has not opened the app for two weeks', async () => {
		const [ann, ben] = [await adult(), await adult(true)];
		await pool().join(ben.id, Date.now() - PUBLIC_QUIET_MS - 1000);
		expect((await audience(ann)).public).toBe(0);
	});

	it('reaches one person only so often in a day', async () => {
		const ben = await adult(true);
		await pool().sentTo(Array<string>(PUBLIC_RECEIVED_PER_DAY).fill(ben.id), Date.now());
		expect((await audience(await adult())).public).toBe(0);
	});
});

describe('asking the general public', () => {
	it('says how many got it, and who only once they answer', async () => {
		const [ann, ben, cat] = [await adult(), await adult(true), await adult(true)];
		const { asked } = await askPublic(ann);
		expect(asked[0]).toMatchObject({ people: [], strangers: 2, answers: [] });
		expect(JSON.stringify(asked)).not.toContain(ben.id);
		const { id } = asked[0];
		expect((await list(ben)).received[0]).toMatchObject({ stranger: true, by: { id: ann.id } });
		await done(ben, 'answer', { id, pick: 'No', why: '' });
		const [after] = (await list(ann)).asked;
		expect(after.answers).toMatchObject([{ by: { username: ben.name }, pick: 'No' }]);
		expect(JSON.stringify(after)).not.toContain(cat.id);
	});

	it('is for people 18 or over', async () => {
		await adult(true);
		const ann = await newPerson();
		expect((await act(ann, 'ask', { question: QUESTION, to: [], public: true })).status).toBe(403);
	});

	it('goes to no more people than its limit', async () => {
		const ann = await adult();
		await Promise.all(Array.from({ length: MAX_PUBLIC + 2 }, () => adult(true)));
		expect((await audience(ann)).public).toBe(MAX_PUBLIC);
		expect((await askPublic(ann)).asked[0].strangers).toBe(MAX_PUBLIC);
	});

	it('leaves out the game’s own players, anyone blocked and anyone suspended', async () => {
		const [ann, ben, cat, dan, eve] = [
			await adult(),
			await adult(true),
			await adult(true),
			await adult(true),
			await adult(true)
		];
		const room = await liveRoom(ann, [ben]);
		expect((await cat.post('/api/friends/block', { username: ann.name })).status).toBe(200);
		const admin = await signedIn(ADMIN_EMAIL);
		const suspend = {
			action: 'suspend',
			account: dan.id,
			days: 1,
			rule: 'harassment',
			reason: 'x'
		};
		expect((await admin.post(ADMIN_ACT_API, suspend)).status).toBe(200);
		const { asked } = await askPublic(ann, { room });
		expect(asked[0].strangers).toBe(1);
		for (const out of [ben, cat, dan]) expect((await list(out)).received).toEqual([]);
		expect((await list(eve)).received).toHaveLength(1);
		expect(JSON.stringify([asked, await list(eve)])).not.toContain(room);
	});

	it('goes with friends too, by name, and never twice to one of them', async () => {
		const [ann, ben, cat] = [await adult(), await adult(true), await adult(true)];
		await befriend(ann, ben);
		await agree(ben);
		const { asked } = await ask(ann, [ben], { public: true });
		expect(asked[0].people.map(({ id }) => id)).toEqual([ben.id]);
		expect(asked[0].strangers).toBe(1);
		expect((await list(ben)).received[0].stranger).toBeUndefined();
		expect((await list(cat)).received[0].stranger).toBe(true);
	});

	it('has its own limit a day, lower for a new account', async () => {
		const [ann, ben] = [await adult(), await adult(true)];
		for (let i = 0; i < PUBLIC_PER_DAY_NEW; i++) await askPublic(ann);
		expect((await act(ann, 'ask', { question: QUESTION, to: [], public: true })).status).toBe(429);
		await befriend(ann, ben);
		await agree(ben);
		await ask(ann, [ben]);
	});

	it('takes no links, in the question or an answer', async () => {
		const [ann, ben] = [await adult(), await adult(true)];
		const question = { ...QUESTION, text: 'Look at https://example.com' };
		expect((await act(ann, 'ask', { question, to: [], public: true })).status).toBe(400);
		const { id } = (await askPublic(ann)).asked[0];
		const link = { id, pick: 'No', why: 'www.example.com says so' };
		expect((await act(ben, 'answer', link)).status).toBe(400);
	});

	const board = JSON.stringify({ saved: { image: 'data:image/png;base64,AA', name: 'Owl' } });
	it('shows no pictures of its own on the board', async () => {
		const [ann, ben] = [await adult(), await adult(true)];
		const { id } = (await askPublic(ann, { board })).asked[0];
		const seen = await done<RulingBoard>(ben, 'board', { id });
		expect(JSON.parse(seen.board)).toEqual({ saved: { name: 'Owl' } });
	});

	it('can come later, and then the board loses its pictures', async () => {
		const [ann, ben, cat] = [await adult(), await newPerson(), await adult(true)];
		await befriend(ann, ben);
		await agree(ben);
		const { id } = (await ask(ann, [ben], { board })).asked[0];
		const { asked } = await done(ann, 'ask-more', { id, to: [], public: true });
		expect(asked[0]).toMatchObject({ people: [{ id: ben.id }], strangers: 1 });
		const seen = await done<RulingBoard>(cat, 'board', { id });
		expect(JSON.parse(seen.board)).toEqual({ saved: { name: 'Owl' } });
	});
});

it('is in "Download my data" and goes with the account', async () => {
	const [ann, ben] = [await adult(), await adult(true)];
	const exported = async () =>
		((await (await ben.get('/api/account/export')).json()) as { rulings: object }).rulings;
	expect(await exported()).toMatchObject({ generalPublic: true, lastOpened: expect.any(Number) });
	await agree(ben, 'public', false);
	expect(await exported()).not.toHaveProperty('lastOpened');
	await agree(ben, 'public');
	expect((await ben.delete('/api/account')).status).toBe(200);
	expect((await audience(ann)).public).toBe(0);
});
