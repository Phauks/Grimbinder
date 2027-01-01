import { runDurableObjectAlarm } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import type { Report } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import {
	MESSAGES_LIVE_API,
	messageActionApi,
	type LiveEvent
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	MAX_BOARD,
	MAX_KNOWN_GAMES,
	MAX_PICKS,
	QUESTIONS_PER_DAY,
	rulingActionApi,
	rulingReportId,
	RULINGS_API,
	type RulingBoard
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';
import {
	ADMIN_EMAIL,
	Device,
	newKey,
	RoomPhone,
	SITE,
	signedIn,
	testEnv
} from '../testing/client.ts';
import {
	act,
	agree,
	ask,
	audience,
	befriend,
	done,
	group,
	know,
	list,
	liveRoom,
	names,
	newPerson,
	QUESTION,
	table
} from '../testing/rulings.ts';

/** Asking for a ruling during a game (plan M159), through the real routes and objects. */
describe('saying yes to questions', () => {
	it('is off until they do, for friends and for each group on its own', async () => {
		const [ann, ben, cat] = await Promise.all([newPerson(), newPerson(), newPerson()]);
		await befriend(ann, ben);
		const { chat } = await group(ann, [cat]);
		expect(await list(ben)).toEqual({
			games: [],
			friends: false,
			public: false,
			groups: [],
			received: [],
			asked: []
		});
		expect((await list(cat)).groups).toEqual([{ chat, name: 'Cafe', on: false }]);
		expect(await audience(ann)).toEqual({
			friends: [],
			groups: [{ chat, name: 'Cafe', people: [] }],
			public: 0
		});

		expect((await agree(ben)).friends).toBe(true);
		expect((await agree(cat, chat)).groups).toEqual([{ chat, name: 'Cafe', on: true }]);
		const found = await audience(ann);
		expect(names(found.friends)).toEqual([ben.name]);
		expect(names(found.groups[0].people)).toEqual([cat.name]);

		await agree(ben, 'friends', false);
		await agree(cat, chat, false);
		expect(await audience(ann)).toMatchObject({ friends: [], groups: [{ people: [] }] });
	});

	it("ends with the group's chat: leaving it, or its owner turning it off", async () => {
		const [ann, ben, cat] = await Promise.all([newPerson(), newPerson(), newPerson()]);
		const { chat } = await group(ann, [ben, cat]);
		await agree(ben, chat);
		await agree(cat, chat);
		await ben.post(messageActionApi('leave'), { chat });
		expect(names((await audience(ann)).groups[0].people)).toEqual([cat.name]);
		// Back in the chat, he is asked again whether he wants questions.
		await ben.post(messageActionApi('answer'), { chat, join: true });
		expect((await list(ben)).groups).toEqual([{ chat, name: 'Cafe', on: false }]);

		await ann.post(messageActionApi('switch'), { chat, off: true });
		expect((await audience(ann)).groups).toEqual([]);
		expect((await act(cat, 'agree', { from: chat, on: true })).status).toBe(404);
	});

	it("can't be said for a group they aren't in", async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const { chat } = await group(ann, []);
		expect((await act(ben, 'agree', { from: chat, on: true })).status).toBe(404);
	});
});

describe('the games someone knows', () => {
	it('decide which questions reach them, and none do until they choose', async () => {
		const [ann, ben, cat] = await Promise.all([newPerson(), newPerson(), newPerson()]);
		await befriend(ann, ben);
		const { chat } = await group(ann, [cat]);
		await done(ben, 'agree', { from: 'friends', on: true });
		await done(cat, 'agree', { from: chat, on: true });
		const asks = async (game: string | null) => {
			const { friends, groups } = await audience(ann, undefined, game);
			return names([...friends, ...groups[0].people]);
		};
		// Said yes, but not to which games: nobody is asked, and nobody guesses.
		expect(await asks('botc')).toEqual([]);
		expect(await asks(null)).toEqual([]);

		expect((await know(ben, 'botc', 'werewolf', 'botc')).games).toEqual(['botc', 'werewolf']);
		await know(cat, 'mafia');
		expect(await asks('botc')).toEqual([ben.name]);
		expect(await asks('mafia')).toEqual([cat.name]);
		// A game that isn't on the Workshop is on nobody's list.
		expect(await asks(null)).toEqual([ben.name, cat.name]);

		expect((await act(ann, 'ask', { question: QUESTION, to: [cat.id] })).status).toBe(409);
		const { asked } = await ask(ann, [ben, cat]);
		expect(names(asked[0].people)).toEqual([ben.name]);
		const more = await act(ann, 'ask-more', { id: asked[0].id, to: [cat.id] });
		expect(more.status).toBe(409);
		expect((await know(ben)).games).toEqual([]);
		expect(await asks('botc')).toEqual([]);
	});

	it('are shown to them alone, and downloaded with their data', async () => {
		const [ann, ben] = await table(2);
		await know(ben, 'botc', 'werewolf');
		const { id } = (await ask(ann, [ben])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: '' });
		expect(JSON.stringify([await list(ann), await audience(ann)])).not.toContain('werewolf');
		const exported = await (await ben.get('/api/account/export')).json();
		expect(exported).toMatchObject({ rulings: { games: ['botc', 'werewolf'] } });
	});

	it('are a list of ids', async () => {
		const ann = await newPerson();
		const long = Array.from({ length: MAX_KNOWN_GAMES + 1 }, (_, i) => `game-${i}`);
		for (const games of [undefined, 'botc', [1], ['Not an id'], long])
			expect((await act(ann, 'games', { games })).status).toBe(404);
	});
});

describe('a question', () => {
	it('goes only to the people picked', async () => {
		const [ann, ben, cat] = await table(3);
		const { asked } = await ask(ann, [ben]);
		expect(asked).toMatchObject([{ ...QUESTION, state: 'open', board: false, answers: [] }]);
		expect(names(asked[0].people)).toEqual([ben.name]);
		expect((await list(ben)).received).toMatchObject([
			{ text: QUESTION.text, by: { username: ann.name } }
		]);
		expect((await list(cat)).received).toEqual([]);
		expect((await act(cat, 'answer', { id: asked[0].id, pick: 'No', why: '' })).status).toBe(404);
	});

	it("never goes to someone who didn't say yes, whoever is named", async () => {
		const [ann, ben] = await table(2);
		const [friend, stranger] = await Promise.all([newPerson(), newPerson()]);
		await befriend(ann, friend);
		await agree(stranger);
		for (const other of [friend, stranger, ann]) {
			const answer = await act(ann, 'ask', { question: QUESTION, to: [other.id] });
			expect(answer.status).toBe(409);
		}
		const { asked } = await ask(ann, [ben, friend, stranger]);
		expect(names(asked[0].people)).toEqual([ben.name]);
	});

	it('shows who asked every answer, and each one asked only their own until it is ruled', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: 'Poison should cost something.' });
		const [seen] = (await done(cat, 'answer', { id, pick: 'Yes', why: '' })).received;
		expect(seen.mine).toMatchObject({ pick: 'Yes' });
		expect(JSON.stringify(seen)).not.toContain('Poison should cost');
		expect(JSON.stringify(seen)).not.toContain(ben.id);
		expect((await list(ann)).asked[0].answers).toMatchObject([
			{ line: 1, pick: 'No', why: 'Poison should cost something.', by: { username: ben.name } },
			{ line: 2, pick: 'Yes', why: '', by: { username: cat.name } }
		]);
		// A second answer takes the first one's place.
		await done(ben, 'answer', { id, pick: 'Yes', why: '' });
		expect((await list(ann)).asked[0].answers.map(({ pick }) => pick)).toEqual(['Yes', 'Yes']);

		await done(ann, 'rule', { id, ruling: 'Yes' });
		expect((await list(cat)).received[0]).toMatchObject({ state: 'ruled', ruling: 'Yes' });
		expect((await act(ben, 'answer', { id, pick: 'No', why: '' })).status).toBe(409);
	});

	it('takes only its own picks, and words when it has none', async () => {
		const [ann, ben] = await table(2);
		const first = (await ask(ann, [ben])).asked[0].id;
		expect((await act(ben, 'answer', { id: first, pick: 'Maybe', why: '' })).status).toBe(404);
		const second = (await ask(ann, [ben], { question: { ...QUESTION, picks: [] } })).asked[0].id;
		expect((await act(ben, 'answer', { id: second, pick: '', why: ' ' })).status).toBe(404);
		await done(ben, 'answer', { id: second, pick: 'Yes', why: 'Say yes.' });
		expect((await list(ann)).asked[0].answers).toMatchObject([{ pick: '', why: 'Say yes.' }]);
		const one = { question: { ...QUESTION, picks: ['Yes'] }, to: [ben.id] };
		expect((await act(ann, 'ask', one)).status).toBe(404);
	});

	it('can list a whole script to choose from, up to a limit', async () => {
		const [ann, ben] = await table(2);
		const picks = Array.from({ length: MAX_PICKS + 1 }, (_, n) => `Character ${n}`);
		const over = { question: { ...QUESTION, picks }, to: [ben.id] };
		expect((await act(ann, 'ask', over)).status).toBe(404);
		const { id } = (await ask(ann, [ben], { question: { ...QUESTION, picks: picks.slice(1) } }))
			.asked[0];
		await done(ben, 'answer', { id, pick: `Character ${MAX_PICKS}`, why: '' });
		expect((await list(ann)).asked[0].answers).toMatchObject([{ pick: `Character ${MAX_PICKS}` }]);
	});

	it('closes the one before it, which leaves the list of everyone who had not answered', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: '' });
		const { asked } = await ask(ann, [cat], { question: { ...QUESTION, text: 'And now?' } });
		expect(asked.map(({ state }) => state).sort()).toEqual(['closed', 'open']);
		expect((await list(ben)).received).toMatchObject([{ id, state: 'closed' }]);
		expect((await list(cat)).received).toMatchObject([{ text: 'And now?' }]);
	});

	it('can go to more people while it is open', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben])).asked[0];
		const { asked } = await done(ann, 'ask-more', { id, to: [ben.id, cat.id] });
		expect(names(asked[0].people)).toEqual([ben.name, cat.name]);
		expect((await list(cat)).received).toHaveLength(1);
		expect((await act(ben, 'ask-more', { id, to: [cat.id] })).status).toBe(404);
		await done(ann, 'rule', { id, ruling: '' });
		expect((await act(ann, 'ask-more', { id, to: [cat.id] })).status).toBe(409);
	});

	it('brings its board only to the people in it', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben], { board: '{"saved":1}' })).asked[0];
		expect(await done<RulingBoard>(ben, 'board', { id })).toEqual({ board: '{"saved":1}' });
		expect((await act(cat, 'board', { id })).status).toBe(404);
		const big = { question: QUESTION, to: [ben.id], board: 'x'.repeat(MAX_BOARD + 1) };
		expect((await act(ann, 'ask', big)).status).toBe(404);
	});

	it('has a limit a day', async () => {
		const [ann, ben] = await table(2);
		for (let i = 0; i < QUESTIONS_PER_DAY; i++) await ask(ann, [ben]);
		expect((await act(ann, 'ask', { question: QUESTION, to: [ben.id] })).status).toBe(429);
	});

	it('is gone a week later, with its answers', async () => {
		const [ann, ben] = await table(2);
		const { id } = (await ask(ann, [ben])).asked[0];
		const stub = testEnv.RULING_QUESTIONS.get(testEnv.RULING_QUESTIONS.idFromName(id));
		expect(await runDurableObjectAlarm(stub)).toBe(true);
		expect((await list(ann)).asked).toEqual([]);
		expect((await list(ben)).received).toEqual([]);
	});

	it('needs a signed-in page of ours', async () => {
		expect((await new Device().get(RULINGS_API)).status).toBe(401);
		const ann = await newPerson();
		const elsewhere = { Origin: 'https://example.com' };
		const answer = await ann.post(rulingActionApi('people'), {}, elsewhere);
		expect(answer.status).toBe(403);
	});
});

describe('the game it is about', () => {
	it('keeps it from everyone in the room, though they said yes', async () => {
		const [ann, ben, cat] = await table(3);
		const room = await liveRoom(ann, [ben]);
		expect(names((await audience(ann, room)).friends)).toEqual([cat.name]);
		expect((await act(ann, 'ask', { room, question: QUESTION, to: [ben.id] })).status).toBe(409);
		const { asked } = await ask(ann, [ben, cat], { room });
		expect(names(asked[0].people)).toEqual([cat.name]);
		expect((await list(ben)).received).toEqual([]);
		// Neither is told which room it is.
		expect(JSON.stringify([asked, await list(cat)])).not.toContain(room);
	});

	it('takes it from someone who joins the room after they were asked, also while they hide it', async () => {
		const [ann, ben] = await table(2);
		const room = await liveRoom(ann, []);
		const { id } = (await ask(ann, [ben], { room })).asked[0];
		expect((await list(ben)).received).toHaveLength(1);
		const hidden = await ben.put('/api/friends/presence', { show: false });
		expect(hidden.ok).toBe(true);
		const phone = await RoomPhone.connect(room, 'player', newKey(), ben);
		await phone.until(() => phone.messages.length > 0);
		await expect.poll(async () => (await list(ben)).received).toEqual([]);
		expect((await act(ben, 'board', { id })).status).toBe(404);
		phone.close();
		expect((await list(ann)).asked[0].people).toEqual([]);
	});

	it('is only for its own Storyteller to ask about', async () => {
		const [ann, ben, cat] = await table(3);
		const room = await liveRoom(ann, [ben]);
		await agree(ann);
		await befriend(ben, cat);
		expect((await act(ben, 'people', { room })).status).toBe(404);
		expect((await act(ben, 'ask', { room, question: QUESTION, to: [cat.id] })).status).toBe(404);
	});
});

describe('someone blocked', () => {
	it('is asked nothing, and what they asked or answered is gone', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: 'Rude words' });
		const after = await done(ann, 'block', { id, line: 1 });
		expect(after.asked[0].answers).toEqual([]);
		expect(names((await audience(ann)).friends)).toEqual([cat.name]);
		expect((await list(ben)).received).toEqual([]);

		expect((await done(cat, 'block', { id, line: 0 })).received).toEqual([]);
		expect((await audience(ann)).friends).toEqual([]);
	});

	it('is named by nobody who cannot see them', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: '' });
		expect((await act(cat, 'block', { id, line: 1 })).status).toBe(404);
	});
});

describe('a report', () => {
	const report = (who: Device, id: string, line: string) =>
		who.post('/api/reports', {
			kind: 'removal',
			title: 'Rude',
			body: 'Look',
			page: '/rulings',
			build: 'test',
			device: 'test',
			message: { chat: rulingReportId(id), line }
		});

	it('keeps the words of an answer and who wrote it, and an admin takes it down', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: 'Rude words' });
		// Someone else asked can't see the answer, so can't report it.
		expect(await testEnv.DATA!.messageSeenBy(cat.id, rulingReportId(id), '1')).toBeUndefined();
		const sent = await report(ann, id, '1');
		expect(sent.status).toBe(201);
		const { id: number } = (await sent.json()) as { id: number };
		const admin = await signedIn(ADMIN_EMAIL);
		const { reports } = (await (await admin.get('/api/reports')).json()) as {
			reports: Report[];
		};
		const { message, about } = reports.find((each) => each.id === number)!;
		expect(about).toMatchObject({ kind: 'account', name: ben.name, account: { id: ben.id } });
		expect(message!.text).toContain(QUESTION.text);
		expect(message!.text).toContain('Rude words');
		const remove = {
			action: 'delete-message',
			report: number,
			rule: 'harassment',
			reason: 'Rude.'
		};
		expect((await admin.post(ADMIN_ACT_API, remove)).status).toBe(200);
		expect((await list(ann)).asked[0].answers).toEqual([]);
	});

	it('of a question takes the whole of it down', async () => {
		const [ann, ben] = await table(2);
		const { id } = (await ask(ann, [ben])).asked[0];
		expect(await testEnv.DATA!.messageAuthor(rulingReportId(id), '0')).toBe(ann.id);
		await testEnv.DATA!.takeDownMessage(rulingReportId(id), '0');
		expect((await list(ben)).received).toEqual([]);
		expect((await list(ann)).asked).toEqual([]);
	});
});

describe('an account', () => {
	// Trevor, 2026-12-23, asked whether to block suspended people here too: "Yes, block those too".
	it('neither asks nor answers while suspended, and still reads and settles its own', async () => {
		const [ann, ben] = await table(2);
		const { id } = (await ask(ann, [ben])).asked[0];
		const admin = await signedIn(ADMIN_EMAIL);
		for (const { id: account } of [ann, ben]) {
			const suspend = {
				action: 'suspend',
				account,
				days: 1,
				rule: 'harassment',
				reason: 'Rude.'
			};
			expect((await admin.post(ADMIN_ACT_API, suspend)).status).toBe(200);
		}
		const refused = [
			act(ben, 'answer', { id, pick: 'No', why: '' }),
			act(ann, 'ask-more', { id, to: [ben.id] }),
			act(ann, 'ask', { question: QUESTION, to: [ben.id] })
		];
		for (const answer of await Promise.all(refused)) expect(answer.status).toBe(403);
		expect((await list(ben)).received).toHaveLength(1);
		await done(ann, 'rule', { id, ruling: 'No' });
	});

	it('downloads what it asked and answered, not what others answered', async () => {
		const [ann, ben] = await table(2);
		const { id } = (await ask(ann, [ben])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: 'From Ben' });
		const exported = async (who: Device) => (await who.get('/api/account/export')).text();
		expect(await exported(ann)).toContain(QUESTION.text);
		expect(await exported(ann)).not.toContain('From Ben');
		expect(JSON.parse(await exported(ben))).toMatchObject({
			rulings: { friends: true, answered: [{ pick: 'No', why: 'From Ben' }] }
		});
	});

	it('takes its questions and answers with it when deleted', async () => {
		const [ann, ben, cat] = await table(3);
		const { id } = (await ask(ann, [ben, cat])).asked[0];
		await done(ben, 'answer', { id, pick: 'No', why: '' });
		expect((await ben.delete('/api/account')).status).toBe(200);
		const [left] = (await list(ann)).asked;
		expect(names(left.people)).toEqual([cat.name]);
		expect(left.answers).toEqual([]);
		expect((await ann.delete('/api/account')).status).toBe(200);
		expect((await list(cat)).received).toEqual([]);
	});
});

it('tells the open apps of whoever it concerns, and nobody else', async () => {
	const [ann, ben, cat] = await table(3);
	const listen = async (who: Device): Promise<LiveEvent[]> => {
		const answer = await who.get(MESSAGES_LIVE_API, { Upgrade: 'websocket', Origin: SITE });
		const events: LiveEvent[] = [];
		answer.webSocket!.accept();
		answer.webSocket!.addEventListener('message', (event) =>
			events.push(JSON.parse(event.data as string) as LiveEvent)
		);
		return events;
	};
	const [anns, bens, cats] = await Promise.all([ann, ben, cat].map(listen));
	const { id } = (await ask(ann, [ben])).asked[0];
	await expect.poll(() => bens).toEqual([{ type: 'rulings' }]);
	await done(ben, 'answer', { id, pick: 'No', why: '' });
	await expect.poll(() => anns.length).toBe(2);
	expect(cats).toEqual([]);
});
