import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	ADMIN_PROMO_API,
	PROMO_LOOK_API,
	PROMO_USE_API,
	shownCode,
	type AdminPromos,
	type PromoAsk,
	type PromoDetails,
	type PromoLook,
	type PromoRefused,
	type PromoSettings,
	type PromoUsed
} from '../../src/lib/core/promo/promo.ts';
import type { RewardLength } from '../../src/lib/core/promo/rewards.ts';
import type { ProfileResponse } from '../../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import { promoSettings } from '../../src/lib/core/promo/promo.test-support.ts';
import { FILE_ROOM } from '../../src/lib/core/payments/plans.ts';
import { ADMIN_LOG_API, type AdminLog } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	GROUP_CREATE_API,
	type GroupChangeResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleChange } from '../../src/lib/core/schedule/schedule.ts';
import { userStub } from '../account/objects.ts';
import { deleteAccount } from '../account/delete.ts';
import { accountExport } from '../account/export.ts';
import { friendGroup } from '../friends/groups.ts';
import { fileRoom, hasPlan, planOf } from '../payments/providers.ts';
import { scheduledGame } from '../schedule-routes.ts';
import { ADMIN_EMAIL, Device, signedIn, SITE, testEnv } from '../testing/client.ts';
import { published } from '../testing/publish.ts';
import { promoBook } from './api.ts';
import { MAX_MISSES } from './book.ts';

const HERE = new URL(SITE);
const DAY = 24 * 60 * 60 * 1000;
type Person = Device & { id: string };

let admin: Promise<Person> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL, 'Boss'));
let people = 0;
const person = () => signedIn(`promo-${++people}@example.com`, `promo-${people}`);

const ask = async (what: PromoAsk) => (await theAdmin()).post(ADMIN_PROMO_API, what);
const details = async (id: string): Promise<PromoDetails> => (await ask({ ask: 'one', id })).json();
/** Makes codes, and gives their details. */
async function make(change: Partial<PromoSettings> = {}): Promise<PromoDetails> {
	const answer = await ask({ ask: 'make', settings: promoSettings(change) });
	expect(answer.status).toBe(200);
	return details(((await answer.json()) as AdminPromos).made!);
}
let words = 0;
/** One word for everyone. */
const word = () => ({ kind: 'shared', word: `MOONRISE${++words}` }) as const;

const look = async (who: Device, code: string): Promise<PromoLook> =>
	(await who.post(PROMO_LOOK_API, { code })).json();
const use = async (who: Device, code: string, choice?: number) =>
	(await (await who.post(PROMO_USE_API, { code, choice })).json()) as Partial<
		PromoUsed & PromoRefused
	>;
const states = async (who: Device, code: string, choice?: number) =>
	(await use(who, code, choice)).results?.map((result) => result?.state ?? null);

describe('codes an admin hands out', () => {
	it('are only for admins to make', async () => {
		const answers = await Promise.all(
			[new Device(), await person()].map((who) => who.post(ADMIN_PROMO_API, { ask: 'list' }))
		);
		expect(answers.map(({ status }) => status)).toEqual([404, 404]);
	});

	it('work once each, for a month of Pro', async () => {
		const { codes, settings } = await make();
		expect(codes).toHaveLength(3);
		expect(new Set(codes.map(({ code }) => code)).size).toBe(3);
		const [{ code }, second] = codes;
		expect(code).toMatch(/^EXPO[A-Z2-9]{12}$/);
		const [ann, bob] = [await person(), await person()];

		// As printed, by someone signed out, who then signs in.
		const seen = await look(new Device(), shownCode(code, 'EXPO').toLowerCase());
		expect(seen).toEqual({
			gift: { words: settings.words, rewards: settings.gives, choose: false, from: 0 }
		});
		expect((await new Device().post(PROMO_USE_API, { code })).status).toBe(401);
		expect(await states(ann, code)).toEqual(['done']);
		expect(await hasPlan(testEnv, HERE, userStub(testEnv, ann.id))).toBe(true);

		expect(await use(bob, code)).toEqual({ refusal: 'used-up' });
		// Nor a second card for the same person.
		expect(await use(ann, second.code)).toEqual({ refusal: 'yours' });
		expect((await look(ann, code)).mine?.results[0]?.state).toBe('done');
	});

	it('give two people at the same moment one card only', async () => {
		const { codes, id } = await make();
		const both = await Promise.all([person(), person()]);
		const answers = await Promise.all(both.map((who) => use(who, codes[0].code)));
		expect(answers.filter(({ results }) => results)).toHaveLength(1);
		expect(answers.filter(({ refusal }) => refusal === 'used-up')).toHaveLength(1);
		expect(await details(id)).toMatchObject({ used: 1, people: 1 });
	});

	it('count one mailbox as one person, whichever accounts it has', async () => {
		const make1 = word();
		await make({ make: make1, uses: null });
		const [one, two] = [
			await signedIn('ann.card@gmail.com'),
			await signedIn('anncard+2@gmail.com')
		];
		expect(await states(one, make1.word)).toEqual(['done']);
		// It never hears what the other account got.
		expect(await look(two, make1.word)).toMatchObject({ refusal: 'yours' });
		expect((await look(two, make1.word)).mine).toBeUndefined();
	});

	it('stop at their number of people, their dates and their switch', async () => {
		const now = Date.now();
		const shared = word();
		const { id } = await make({ make: shared, uses: null, people: 1 });
		const [ann, bob] = [await person(), await person()];
		await ask({ ask: 'switch', id, on: false });
		expect(await use(ann, shared.word)).toEqual({ refusal: 'off' });
		await ask({ ask: 'switch', id, on: true });
		expect(await states(ann, shared.word)).toEqual(['done']);
		expect(await use(bob, shared.word)).toEqual({ refusal: 'used-up' });
		const [later, over] = [word(), word()];
		await make({ make: later, uses: null, from: now + DAY });
		await make({ make: over, uses: null, until: now - DAY });
		expect(await use(bob, later.word)).toEqual({ refusal: 'not-yet' });
		expect(await use(bob, over.word)).toEqual({ refusal: 'ended' });
	});

	it('ask of people what an admin set: 18 or over, a new account, a group', async () => {
		const [grown, fresh, member] = [word(), word(), word()];
		const who = await person();
		await make({ make: grown, uses: null, adult: true });
		expect(await use(who, grown.word)).toEqual({ refusal: 'age' });
		await who.put('/api/account/adult', { adult: true });
		expect(await states(who, grown.word)).toEqual(['done']);
		await make({ make: fresh, uses: null, who: 'new', from: Date.now() });
		expect(await use(who, fresh.word)).toEqual({ refusal: 'new' });
		expect(await states(await person(), fresh.word)).toEqual(['done']);
		const newToPro = word();
		await make({ make: newToPro, uses: null, who: 'no-pro' });
		expect(await use(who, newToPro.word)).toEqual({ refusal: 'had-pro' });
		expect(await states(await person(), newToPro.word)).toEqual(['done']);
		const code = await group();
		await make({ make: member, uses: null, who: 'group', group: { code, name: '' } });
		expect(await use(who, member.word)).toEqual({ refusal: 'group' });
	});

	it('stop someone guessing after a number of wrong ones, even with a right one', async () => {
		const shared = word();
		await make({ make: shared, uses: null });
		const who = await person();
		const book = promoBook(testEnv)!;
		const guesser = { account: who.id, mailbox: 'guesser' };
		for (let i = 0; i < MAX_MISSES; i++)
			expect(await book.look(`WRONG${i}`, Date.now(), guesser)).toBe('unknown');
		expect(await use(who, shared.word)).toEqual({ refusal: 'slow' });
		expect(await look(who, shared.word)).toEqual({ refusal: 'slow' });
	});

	it('never read alike', async () => {
		const shared = word();
		await make({ make: shared, uses: null });
		const again = await ask({ ask: 'make', settings: promoSettings({ make: shared }) });
		expect([again.status, await again.json()]).toEqual([409, { refusal: 'taken' }]);
	});
});

async function group(): Promise<string> {
	const answer = await (await theAdmin()).post(GROUP_CREATE_API, { name: 'Card players' });
	const made = (await answer.json()) as GroupChangeResponse;
	if (!made.ok) throw new Error(made.reason);
	return made.code;
}

describe('what codes give', () => {
	it('all of it: a group, a seat, a Workshop item, space and something handed over', async () => {
		const boss = await theAdmin();
		const code = await group();
		const { id: item } = await published(boss, { name: 'Card script' });
		const draft = {
			name: 'Card game',
			games: ['botc'],
			host: 'me',
			about: '',
			tags: [],
			at: Date.now() + 2 * DAY,
			repeats: 'never',
			seats: 3,
			location: 'online',
			place: '',
			visibility: []
		};
		const game = (await (await boss.post('/api/scheduled', { draft })).json()) as ScheduleChange & {
			id: string;
		};
		const { codes, id, settings } = await make({
			gives: [
				{ kind: 'group', code, name: '' },
				{ kind: 'game', id: game.id, name: '', at: 0 },
				{ kind: 'items', items: [{ id: item, name: '' }] },
				{ kind: 'storage', gb: 2, length: null },
				{ kind: 'other', text: 'A pin', how: 'At the booth' }
			]
		});
		// Their own names, whatever was sent.
		expect(settings.gives).toMatchObject([
			{ name: 'Card players' },
			{ name: 'Card game', at: draft.at },
			{ items: [{ name: 'Card script' }] },
			{},
			{}
		]);
		const who = await person();
		const seen = await look(who, codes[0].code);
		expect(JSON.stringify(seen)).not.toContain(code);
		expect(await states(who, codes[0].code)).toEqual(['done', 'done', 'done', 'done', 'collect']);
		expect(await friendGroup(testEnv, code).isMember(who.id)).toBe(true);
		const going = (await scheduledGame(testEnv, game.id)!.get(Date.now()))!.people;
		expect(going.map((each) => each.id)).toContain(who.id);
		expect(await fileRoom(testEnv, HERE, userStub(testEnv, who.id))).toBe(
			FILE_ROOM.free + 2_000_000_000
		);

		// An admin ticks the pin off, and the log says so.
		const [used] = (await details(id)).uses;
		expect(used.collect).toEqual([{ reward: 4, text: 'A pin', given: false }]);
		await ask({ ask: 'given', id, use: used.id, reward: 4, given: true });
		expect((await details(id)).uses[0].collect[0].given).toBe(true);
		const log = (await (await boss.post(ADMIN_LOG_API)).json()) as AdminLog;
		expect(log.lines[0]).toMatchObject({
			action: 'code-given',
			account: who.id,
			reason: 'Expo cards'
		});
		// Their own download has the line, without the name only admins see.
		const mine = JSON.stringify(await accountExport(testEnv, who.id));
		expect(mine).toContain('code-given');
		expect(mine).not.toContain('Expo cards');
	});

	it('one of them, when people choose', async () => {
		const { codes } = await make({
			gives: [
				{ kind: 'other', text: 'A pin', how: '' },
				{ kind: 'storage', gb: 1, length: { n: 1, unit: 'week' } }
			],
			choose: true
		});
		const who = await person();
		expect(await use(who, codes[0].code)).toEqual({ refusal: 'choose' });
		expect(await use(who, codes[0].code, 7)).toEqual({ refusal: 'choose' });
		expect(await states(who, codes[0].code, 1)).toEqual([null, 'done']);
	});

	it('a word by their name, which shows once they ask for it, and only while it lasts', async () => {
		const gives = (mark: string, length: RewardLength) =>
			make({ gives: [{ kind: 'mark', word: mark, length }] });
		const founder = await gives(' Founder ', null);
		const early = await gives('Early Bird', { n: 1, unit: 'day' });
		const who = await person();
		for (const { codes } of [founder, early])
			expect(await states(who, codes[0].code)).toEqual(['done']);
		expect((await who.session()).user?.marks?.toSorted()).toEqual(['Early Bird', 'Founder']);

		// Nothing shows until they ask, and never one they don't have.
		const { username } = (await who.session()).user!;
		let rev = 0;
		const seen = async (showMark?: unknown) => {
			const item = { publicProfile: true, showMark };
			const body = { baseRev: rev++, body: { store: 'player', item } };
			await who.put('/api/account/docs/profile/player', body);
			const page = await new Device().get(`/api/profiles/${username}`);
			return ((await page.json()) as ProfileResponse).look?.mark;
		};
		expect(await seen()).toBeUndefined();
		expect(await seen(true)).toBeUndefined();
		expect(await seen('Admin')).toBeUndefined();
		expect(await seen('Founder')).toBe('word:Founder');
		expect((await accountExport(testEnv, who.id)) as object).toMatchObject({
			fromCodes: { marks: [{ word: 'Founder' }, { word: 'Early Bird' }] }
		});

		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(who.id));
		await runInDurableObject(user, (_, state) => {
			state.storage.sql.exec("UPDATE promo_mark SET until = 1 WHERE word = 'Early Bird'");
		});
		expect((await who.session()).user?.marks).toEqual(['Founder']);

		// Not while the account is suspended, and not once an admin clears the profile.
		const account = userStub(testEnv, who.id);
		await account.moderate({ suspend: { until: null, rule: 'other', reason: '', at: 1 } });
		expect(await seen('Founder')).toBeUndefined();
		await account.moderate({ lift: true });
		expect(await seen('Founder')).toBe('word:Founder');
		await account.clearLook(Date.now());
		expect(await account.hasLook()).toBe(false);
		await use(who, founder.codes[0].code);
		expect((await who.session()).user?.marks).toBeUndefined();
	});

	it('never a word that passes for a role here', async () => {
		for (const mark of ['Site Admin', 'MODERATORS', 'Pro', 'Süpport']) {
			const settings = promoSettings({ gives: [{ kind: 'mark', word: mark, length: null }] });
			expect((await ask({ ask: 'make', settings })).status, mark).not.toBe(200);
		}
	});

	it('only an admin’s own group or game', async () => {
		const other = await person();
		const answer = await other.post(GROUP_CREATE_API, { name: 'Not theirs' });
		const made = (await answer.json()) as GroupChangeResponse & { ok: true };
		const refused = await ask({
			ask: 'make',
			settings: promoSettings({ gives: [{ kind: 'group', code: made.code, name: '' }] })
		});
		expect(await refused.json()).toEqual({ refusal: 'group' });
	});

	it('Pro that waits for the day it opens, or for other Pro to end', async () => {
		const opens = await make({
			gives: [{ kind: 'pro', length: { n: 1, unit: 'month' }, starts: 'open', had: 'after' }]
		});
		const who = await person();
		const user = userStub(testEnv, who.id);
		expect(await states(who, opens.codes[0].code)).toEqual(['waits']);
		expect(await planOf(testEnv, HERE, user)).toBe('free');
		expect((await who.session()).user?.codePro).toEqual({
			length: { n: 1, unit: 'month' },
			opens: true
		});

		// A second code's month runs first, then the day comes.
		const now = await make();
		expect(await states(who, now.codes[0].code)).toEqual(['done']);
		const { given, notices } = (await who.session()).user!;
		// Its name is for admins.
		expect(given).toMatchObject({ reason: '', fromCode: true });
		expect(notices).toBeUndefined();
		await user.moderate({ takeBack: true });
		expect(await planOf(testEnv, HERE, user)).toBe('free');
		expect((await user.profile())?.codePro).toBeUndefined();
	});

	it('Pro that starts later says so', async () => {
		const who = await person();
		const user = userStub(testEnv, who.id);
		const at = Date.now() - 2 * DAY;
		await user.promo({ id: 'one', at, pro: { reason: 'Expo', length: null, opens: true } });
		expect(await user.promo({ start: { open: false }, now: Date.now() })).toBe(false);
		expect(await user.promo({ start: { open: true }, now: Date.now() })).toBe(true);
		// Given again by a retry, it changes nothing.
		await user.promo({ id: 'one', at, pro: { reason: 'Expo', length: null, opens: true } });
		const { given, codePro, notices } = (await user.profile())!;
		expect([given?.until, codePro]).toEqual([null, undefined]);
		expect(notices).toMatchObject([{ action: 'give-pro', fromCode: true, until: null }]);
	});
});

describe('who used a code', () => {
	it('is in their data, and forgotten with their account while the count stays', async () => {
		const { codes, id } = await make();
		const who = await person();
		await use(who, codes[0].code);
		const kept = JSON.stringify(await accountExport(testEnv, who.id));
		expect(kept).toContain(shownCode(codes[0].code, 'EXPO'));
		expect(kept).not.toContain('Expo cards');
		expect(await deleteAccount(testEnv, HERE, who.id)).toBeUndefined();
		const after = await details(id);
		expect(after).toMatchObject({ used: 1, people: 1 });
		expect(after.uses).toMatchObject([{ account: null, collect: [] }]);
		expect(await use(await person(), codes[0].code)).toEqual({ refusal: 'used-up' });
	});

	it('goes a year after they used it, while the limits still count them', async () => {
		const shared = word();
		const { id } = await make({ make: shared, uses: null });
		const who = await person();
		const book = promoBook(testEnv)!;
		await use(who, shared.word);
		await book.look('WRONG', Date.now(), { account: who.id, mailbox: 'someone' });
		await book.dropBefore(Date.now() - DAY, Date.now());
		expect((await details(id)).uses[0].account?.id).toBe(who.id);

		await book.dropBefore(Date.now() + DAY, Date.now() + DAY);
		const after = await details(id);
		expect(after).toMatchObject({ used: 1, people: 1, uses: [{ account: null, collect: [] }] });
		expect(await book.usedBy(who.id)).toEqual([]);
		expect(await use(who, shared.word)).toEqual({ refusal: 'yours' });
		await runInDurableObject(testEnv.PROMOS.get(testEnv.PROMOS.idFromName('all')), (_, state) => {
			expect(state.storage.sql.exec('SELECT 1 FROM miss').toArray()).toEqual([]);
		});

		// Deleting the account later leaves no scrambled address behind, only that it was used.
		expect(await deleteAccount(testEnv, HERE, who.id)).toBeUndefined();
		await runInDurableObject(testEnv.PROMOS.get(testEnv.PROMOS.idFromName('all')), (_, state) => {
			const [left] = state.storage.sql
				.exec('SELECT person, owner FROM used WHERE promo = ?', id)
				.toArray();
			expect(left).toEqual({ person: expect.stringMatching(/^gone:/), owner: '' });
		});
		expect(await details(id)).toMatchObject({ used: 1, people: 1 });
	});

	it('goes a year after the code stopped working', async () => {
		const until = Date.now() - 10 * DAY;
		const { id } = await make({ until });
		const running = await make();
		const book = promoBook(testEnv)!;
		await book.dropBefore(until - 1, Date.now());
		expect((await book.details(id))?.id).toBe(id);
		await book.dropBefore(until, Date.now());
		expect(await book.details(id)).toBeUndefined();
		expect((await book.details(running.id))?.codes).toHaveLength(3);
		await runInDurableObject(testEnv.PROMOS.get(testEnv.PROMOS.idFromName('all')), (_, state) => {
			const left = state.storage.sql.exec('SELECT 1 FROM code WHERE promo = ?', id).toArray();
			expect(left).toEqual([]);
		});
	});
});
