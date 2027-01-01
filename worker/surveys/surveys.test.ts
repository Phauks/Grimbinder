import { describe, expect, it } from 'vitest';
import {
	ADMIN_SURVEYS_API,
	SURVEY_ANSWER_API,
	SURVEY_GIFT_API,
	SURVEY_SEEN_API,
	SURVEYS_API,
	type AdminSurveys,
	type LiveSurveys,
	type SurveyAnswer,
	type SurveyAsk,
	type SurveyDetails,
	type SurveyGift,
	type SurveyGiftRefusal,
	type SurveySettings
} from '../../src/lib/core/surveys/survey.ts';
import { surveySettings } from '../../src/lib/core/surveys/survey.test-support.ts';
import { ADMIN_LOG_API, type AdminLog } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { deleteAccount } from '../account/delete.ts';
import { accountExport } from '../account/export.ts';
import { userStub } from '../account/objects.ts';
import { ADMIN_EMAIL, Device, signedIn, SITE, testEnv } from '../testing/client.ts';
import { surveyBook } from './api.ts';

const HERE = new URL(SITE);
const DAY = 24 * 60 * 60 * 1000;
type Person = Device & { id: string };

let admin: Promise<Person> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL, 'Boss'));
let people = 0;
const person = () => signedIn(`survey-${++people}@example.com`, `survey-${people}`);
let tokens = 0;
const token = () => `token-${String(++tokens).padStart(20, '0')}`;

const ask = async (what: SurveyAsk) => (await theAdmin()).post(ADMIN_SURVEYS_API, what);
const details = async (id: string): Promise<SurveyDetails> =>
	(await ask({ ask: 'one', id })).json();
async function make(change: Partial<SurveySettings> = {}): Promise<string> {
	const answer = await ask({ ask: 'make', settings: surveySettings(change) });
	expect(answer.status).toBe(200);
	return ((await answer.json()) as AdminSurveys).made!;
}
const live = async (who: Device): Promise<string[]> =>
	((await (await who.get(SURVEYS_API)).json()) as LiveSurveys).surveys.map(({ id }) => id);
const send = async (who: Device, sent: Partial<SurveyAnswer> & { id: string; token: string }) =>
	(
		await who.post(SURVEY_ANSWER_API, {
			answers: { easy: 5 },
			done: false,
			device: 'computer',
			version: '1.0.0',
			back: false,
			...sent
		})
	).status;
const claim = async (who: Device, id: string, by: string) =>
	(await (await who.post(SURVEY_GIFT_API, { id, token: by })).json()) as Partial<
		SurveyGift & { refusal: SurveyGiftRefusal }
	>;

describe('surveys', () => {
	it('are only for admins to make', async () => {
		const answers = await Promise.all(
			[new Device(), await person()].map((who) => who.post(ADMIN_SURVEYS_API, { ask: 'list' }))
		);
		expect(answers.map(({ status }) => status)).toEqual([404, 404]);
	});

	it('reach every device while they run, and one to try only admins', async () => {
		const id = await make();
		const trial = await make({ who: 'admins' });
		const nobody = new Device();
		const body = await (await nobody.get(SURVEYS_API)).text();
		expect(body).toContain(id);
		expect(body).not.toContain(trial);
		expect(body).not.toContain('First game');
		expect(await live(await theAdmin())).toEqual(expect.arrayContaining([id, trial]));
		await ask({ ask: 'switch', id, on: false });
		expect(await live(nobody)).not.toContain(id);
	});

	it('take one press on a star as an answer, and the rest after it', async () => {
		const id = await make();
		const who = new Device();
		await who.post(SURVEY_SEEN_API, { id });
		const mine = token();
		expect(await send(who, { id, token: mine, answers: { easy: 2 } })).toBe(200);
		expect(await details(id)).toMatchObject({
			seen: 1,
			started: 1,
			finished: 0,
			answers: [{ answers: { easy: 2 }, done: false, device: 'computer', account: null }]
		});
		// The second question has to be answered after a low first one, whatever the device says.
		await send(who, { id, token: mine, answers: { easy: 2 }, done: true });
		expect((await details(id)).finished).toBe(0);
		await send(who, { id, token: mine, answers: { easy: 2, way: [1] }, done: true });
		await send(who, {
			id,
			token: mine,
			answers: { easy: 2, way: [1], fix: 'The map' },
			done: true
		});
		const after = await details(id);
		expect(after).toMatchObject({ started: 1, finished: 1 });
		expect(after.answers).toHaveLength(1);
		expect(after.answers[0].answers).toEqual({ easy: 2, way: [1], fix: 'The map' });
	});

	it('stop at the number of answers they want, but let someone finish', async () => {
		const id = await make({ stop: 1 });
		const first = token();
		expect(await send(new Device(), { id, token: first })).toBe(200);
		expect(await send(new Device(), { id, token: token() })).toBe(410);
		expect(await send(new Device(), { id, token: first, done: true })).toBe(200);
		expect(await live(new Device())).not.toContain(id);
	});

	it('say who answered only when they want to be written to', async () => {
		const id = await make();
		const ann = await person();
		await send(ann, { id, token: token() });
		await send(ann, { id, token: token(), back: true });
		const accounts = (await details(id)).answers.map(({ account }) => account);
		expect(accounts).toContain(null);
		expect(accounts).toContainEqual({ id: ann.id, username: expect.any(String) });
		const never = await make({ back: false });
		await send(ann, { id: never, token: token(), back: true });
		expect((await details(never)).answers[0].account).toBeNull();
	});

	it('keep their questions once someone answered', async () => {
		const id = await make();
		const [stars] = surveySettings().questions;
		const settings = surveySettings({ name: 'New name', questions: [stars] });
		await ask({ ask: 'change', id, settings });
		expect((await details(id)).settings.questions).toHaveLength(1);
		await send(new Device(), { id, token: token() });
		await ask({ ask: 'change', id, settings: surveySettings({ name: 'Newer' }) });
		expect((await details(id)).settings).toMatchObject({ name: 'Newer', questions: [stars] });
	});

	it('write what admins do in the log', async () => {
		const id = await make({ name: 'Logged' });
		await send(new Device(), { id, token: token() });
		const [{ id: answer }] = (await details(id)).answers;
		await ask({ ask: 'drop-answer', id, answer });
		expect(await details(id)).toMatchObject({ started: 0, answers: [] });
		await ask({ ask: 'remove', id });
		expect((await ask({ ask: 'one', id })).status).toBe(404);
		const log = (await (await (await theAdmin()).post(ADMIN_LOG_API, {})).json()) as AdminLog;
		const lines = log.lines.filter(({ reason }) => reason === 'Logged');
		expect(lines.map(({ action }) => action).sort()).toEqual([
			'survey-answer-removed',
			'survey-made',
			'survey-removed'
		]);
	});
});

describe('the gift for finishing a survey', () => {
	const finished = async (id: string) => {
		const by = token();
		await send(new Device(), { id, token: by, done: true });
		return by;
	};

	it('is a mark, once for each person and each answer', async () => {
		const id = await make();
		const [ann, bob] = [await person(), await person()];
		const by = await finished(id);
		expect((await new Device().post(SURVEY_GIFT_API, { id, token: by })).status).toBe(401);
		const got = await claim(ann, id, by);
		expect(got.results?.map((result) => result?.state)).toEqual(['done']);
		// The same gift when asked again, and nothing for anyone else with that answer.
		expect(await claim(ann, id, by)).toEqual(got);
		expect(await claim(bob, id, by)).toEqual({ refusal: 'gone' });
		await claim(ann, id, await finished(id));
		expect((await details(id)).gifts).toBe(1);
		// Nothing an admin sees says who got it.
		expect(JSON.stringify(await details(id))).not.toContain(ann.id);
	});

	it('leaves nothing on the account that says which survey it came from', async () => {
		const id = await make({
			name: 'Why did you leave',
			gives: [{ kind: 'pro', length: { n: 1, unit: 'month' }, starts: 'used', had: 'after' }]
		});
		const ann = await person();
		await claim(ann, id, await finished(id));
		const profile = await userStub(testEnv, ann.id).profile();
		expect(profile?.given).toMatchObject({ reason: 'Survey' });
		expect(JSON.stringify(profile)).not.toContain('Why did you leave');
	});

	it('is only for the end, and while there are some left', async () => {
		const id = await make({ giftPeople: 1 });
		const early = token();
		await send(new Device(), { id, token: early });
		expect(await claim(await person(), id, early)).toEqual({ refusal: 'unfinished' });
		await claim(await person(), id, await finished(id));
		expect(await claim(await person(), id, await finished(id))).toEqual({ refusal: 'none-left' });
		const { surveys } = (await (await new Device().get(SURVEYS_API)).json()) as LiveSurveys;
		expect(surveys.find((each) => each.id === id)?.gives).toEqual([]);
	});
});

describe('what is kept of who answered', () => {
	it('is in their data, and goes with their account', async () => {
		const id = await make();
		const ann = await person();
		const by = token();
		await send(ann, { id, token: by, done: true, answers: { easy: 5, fix: 'Cards' }, back: true });
		await claim(ann, id, by);
		const { surveys } = (await accountExport(testEnv, ann.id)) as {
			surveys: Awaited<ReturnType<NonNullable<ReturnType<typeof surveyBook>>['keptOf']>>;
		};
		expect(surveys.gifts).toHaveLength(1);
		expect(surveys.answers[0].answers).toEqual([
			{ question: 'How easy was it?', answer: 5 },
			{ question: 'What should we fix first?', answer: 'Cards' }
		]);
		expect(JSON.stringify(surveys)).not.toContain('First game');
		await deleteAccount(testEnv, HERE, ann.id);
		expect(await details(id)).toMatchObject({ started: 1, finished: 1, gifts: 1, answers: [] });
		expect(await surveyBook(testEnv)!.keptOf(ann.id)).toEqual({ gifts: [], answers: [] });
	});

	it('is forgotten after a year, and then the survey', async () => {
		const id = await make();
		const ended = await make({ until: Date.now() + DAY });
		const ann = await person();
		const by = token();
		await send(ann, { id, token: by, done: true });
		await claim(ann, id, by);
		const book = surveyBook(testEnv)!;
		await book.dropBefore(Date.now() - DAY);
		expect((await details(id)).answers).toHaveLength(1);
		await book.dropBefore(Date.now() + 2 * DAY);
		expect(await details(id)).toMatchObject({ started: 1, answers: [] });
		expect((await book.keptOf(ann.id)).gifts).toEqual([]);
		expect((await ask({ ask: 'one', id: ended })).status).toBe(404);
	});
});
