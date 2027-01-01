/**
 * Gives what a code gives (src/lib/core/promo/rewards.ts), one entry a kind. Each may run again
 * for the same use, after it broke off halfway, and then gives nothing twice.
 */
import { MAX_GROUPS } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleChange } from '../../src/lib/core/schedule/schedule.ts';
import {
	lengthEnds,
	triesAgain,
	type Reward,
	type RewardKind,
	type RewardResult
} from '../../src/lib/core/promo/rewards.ts';
import { userStub } from '../account/objects.ts';
import type { Env as RoutesEnv } from '../account/routes.ts';
import { isAdminAccount } from '../admins.ts';
import { friendGroup } from '../friends/groups.ts';
import { friendBook } from '../friends/routes.ts';
import { planOf } from '../payments/providers.ts';
import { act, roleOf, scheduledGame, type ScheduleEnv } from '../schedule-routes.ts';
import { workshop } from '../workshop-api.ts';
import type { KeptUse } from './book.ts';

export type GiveEnv = RoutesEnv & ScheduleEnv;

interface Giving {
	env: GiveEnv;
	url: URL;
	account: string;
	/** The use's id, which keeps one from giving twice. */
	use: string;
	/** The code's name, or "Survey", for the admins' lists. */
	name: string;
	now: number;
	waitUntil(work: Promise<unknown>): void;
}
type Of<K extends RewardKind> = Extract<Reward, { kind: K }>;

const GIVE: { [K in RewardKind]: (reward: Of<K>, to: Giving) => Promise<RewardResult> } = {
	async pro({ length, starts }, { env, url, account, use, name, now }) {
		const user = userStub(env, account);
		const pro = { reason: name, length, opens: starts === 'open' };
		await user.promo({ id: use, at: now, pro });
		// Starts it now, unless other Pro runs or it waits for the day Pro opens.
		await planOf(env, url, user);
		const { proEnds: until } = await user.promoState(use);
		if (until === undefined) return { state: 'waits' };
		return until !== null && until <= now ? { state: 'gone' } : { state: 'done', until };
	},

	/** They choose whether it shows. */
	async mark({ word, length }, { env, account, use, now }) {
		await userStub(env, account).promo({ id: use, at: now, mark: { word, length } });
		return { state: 'done', until: lengthEnds(length, now) };
	},

	/** The device puts them in the Library, as a download from the Workshop does. */
	async items({ items }, { env }) {
		const open = await Promise.all(items.map(({ id }) => workshop(env)?.opens(id, {})));
		return { state: open.includes(true) ? 'done' : 'gone' };
	},

	async group({ code }, { env, url, account, now }) {
		const group = friendGroup(env, code);
		const info = await group.info();
		const owner = info && (await userStub(env, info.owner).profile());
		// Its owner lets people in, so a code stops doing it once that is no longer an admin.
		if (!owner || !(await isAdminAccount(env, url, owner))) return { state: 'gone' };
		const book = friendBook(env, account);
		if (!(await group.isMember(account))) {
			const mine = [...(await book.groups()), ...(await book.askedGroups())];
			if (!mine.includes(code) && mine.length >= MAX_GROUPS) return { state: 'too-many' };
			const asked = await group.ask(account, now);
			if (asked === 'rules') return { state: 'rules', code };
			if (asked === 'full' || asked === 'missing')
				return { state: asked === 'full' ? 'full' : 'gone' };
			if ((await group.answer(account, true, now)) === 'full') {
				await group.answer(account, false, now);
				return { state: 'full' };
			}
		}
		await book.addGroup(code, now);
		return { state: 'done' };
	},

	async game({ id }, { env, account, now, waitUntil }) {
		const asked = { going: true, wait: true };
		const answer = await act(env, account, id, 'going', asked, waitUntil);
		if (!answer.ok) return { state: 'failed' };
		const change = await answer.json<ScheduleChange>();
		if (!change.ok) {
			if (change.reason === 'age' || change.reason === 'full') return { state: change.reason };
			return { state: 'gone' };
		}
		const game = await scheduledGame(env, id)?.get(now);
		return { state: game && roleOf(game, account) === 'waiting' ? 'waiting-list' : 'done' };
	},

	async storage({ gb, length }, { env, account, use, now }) {
		await userStub(env, account).promo({ id: use, at: now, space: { gb, length } });
		return { state: 'done', until: lengthEnds(length, now) };
	},

	async other() {
		return { state: 'collect' };
	}
};

/** What became of each reward of a use, once those still to give were tried. */
export async function giveAll(
	{ gives, results }: KeptUse,
	to: Giving
): Promise<KeptUse['results']> {
	return Promise.all(
		results.map(async (result, i) => {
			if (!triesAgain(result)) return result;
			const reward = gives[i];
			try {
				return await (GIVE[reward.kind] as (it: Reward, to: Giving) => Promise<RewardResult>)(
					reward,
					to
				);
			} catch (error) {
				console.error(`codes: ${reward.kind} not given`, String(error));
				return { state: 'failed' as const };
			}
		})
	);
}
