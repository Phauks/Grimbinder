/**
 * `/api/helper`: asks the Helper (src/lib/core/helper/) for a signed-in Pro member, and
 * `/api/helper/translate` has it translate a Library item's words. The Worker
 * writes the instructions itself, checks that the account pays and counts the ask, so nothing a
 * browser sends can turn it into anything else. What people type is in the body, never the
 * address or a log.
 */
import {
	HELPER_API,
	helperMonth,
	type HelperResponse,
	type HelperStatus,
	ModelDeclined
} from '../../src/lib/core/helper/helper.ts';
import { AGES } from '../../src/lib/core/ages.ts';
import { askHelper, gameOfAsk, readAsk } from '../../src/lib/core/helper/ask-helper.ts';
import {
	HELPER_TRANSLATE_API,
	readTranslateAsk,
	translateTexts,
	type TranslateResponse
} from '../../src/lib/core/helper/translate.ts';
import { HELPER_ASKS, PLANS_OPEN, TRIAL_HELPER_ASKS } from '../../src/lib/core/payments/plans.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { getUser, isKeyRequest, readBody, sameOriginJson } from '../account/routes.ts';
import { isAdmin, type AdminsEnv } from '../admins.ts';
import { noStore } from '../http.ts';
import { planOf, type PaymentEnv } from '../payments/providers.ts';
import { allowed, type LimitsEnv } from '../rate-limits.ts';
import { countUsage } from '../usage/count.ts';
import { draftModel, translationModel, type HelperModelEnv } from './adapters/index.ts';

export type HelperEnv = AccountEnv &
	AdminsEnv &
	PaymentEnv &
	LimitsEnv &
	HelperModelEnv & { HELPER_STARTS?: RateLimit };

/** A whole talk and the draft it changes. */
const MAX_ASK = 60_000;

type Answers = Pick<HelperResponse, 'answer' | 'backup'> & Pick<TranslateResponse, 'words'>;

const refuse = (error: string, status: number) =>
	Response.json({ error }, { status, headers: noStore });
const answer = (body: HelperStatus & Partial<Answers>) => Response.json(body, { headers: noStore });

const NOT_ANSWERING = "The Helper isn't answering. Try again in a minute.";

interface Job {
	/**
	 * What the answer adds to the account's status; undefined when the model gave nothing usable.
	 * No `run` where there is no model.
	 */
	run?: () => Promise<Partial<Answers> | undefined>;
	/** What to say then. */
	failed: string;
}

/** What a request asks for; undefined when it isn't an ask. */
function jobOf(env: HelperEnv, path: string, body: unknown): Job | undefined {
	if (path === HELPER_TRANSLATE_API) {
		const ask = readTranslateAsk(body);
		const model = translationModel(env);
		return (
			ask && {
				run:
					model &&
					(async () => {
						const words = await translateTexts(model, ask);
						return words && { words };
					}),
				failed: "The Helper couldn't translate that. Try again in a minute."
			}
		);
	}
	const ask = readAsk(body);
	const game = ask && gameOfAsk(ask);
	if (!ask || !game) return undefined;
	const about = ask.kind === 'game' ? 'game' : typeof ask.game === 'object' ? 'own-game' : game.id;
	const model = draftModel(env, ask.model, about);
	return {
		run:
			model &&
			(async () => {
				const said = await askHelper(model, ask, game);
				return said && { answer: said, ...(model.usedBackup ? { backup: true } : {}) };
			}),
		failed: "The Helper couldn't make a draft of that. Try saying it another way."
	};
}

/** Undefined for any other path. */
export async function handleHelper(
	request: Request,
	env: HelperEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== HELPER_API && url.pathname !== HELPER_TRANSLATE_API) return undefined;
	const auth = isKeyRequest(request) ? undefined : await getUser(request, env);
	if (!auth) return refuse('Sign in first.', 401);
	const admin = await isAdmin(env, url, auth);
	// Admins only, like the plan it belongs to, until everyone can buy that.
	if (!PLANS_OPEN && !admin) return refuse('Not found', 404);

	const account = userStub(env, auth.userId);
	const month = helperMonth(Date.now());
	const plan = admin ? 'pro' : await planOf(env, url, account);
	const pro = plan !== 'free';
	const most = plan === 'trial' ? TRIAL_HELPER_ASKS : HELPER_ASKS;
	const left = async () => Math.max(0, most - (await account.helperAsked(month)));

	if (request.method === 'GET') return answer({ allowed: pro, left: await left() });
	if (request.method !== 'POST') return refuse('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return refuse('This request must come from the app.', 403);
	if (!pro) return refuse('The Helper is part of Pro.', 403);
	// Translations stay with the model Cloudflare runs, so they ask no age.
	if (url.pathname === HELPER_API && !auth.user.adult)
		return refuse(`The Helper is for people ${AGES.helper} or over.`, 403);
	const job = jobOf(env, url.pathname, await readBody(request, MAX_ASK));
	if (!job) return refuse("The Helper couldn't read that.", 400);
	if (env.HELPER_STARTS && !(await allowed(env, env.HELPER_STARTS, auth.userId)))
		return refuse('Too many requests at once. Wait a minute, then try again.', 429);

	if (!job.run) return refuse(NOT_ANSWERING, 503);
	if (!(await account.takeHelperAsk(month, most)))
		return refuse(
			plan === 'trial'
				? 'You’ve used all the Helper requests in your free trial.'
				: 'You’ve used all your Helper requests this month.',
			429
		);
	try {
		const said = await job.run();
		if (said) countUsage(env, auth.userId, 'helper');
		if (said) return answer({ allowed: true, left: await left(), ...said });
	} catch (error) {
		await account.returnHelperAsk(month);
		if (error instanceof ModelDeclined) return refuse(job.failed, 422);
		// Never what was asked: only what the model's host says went wrong.
		console.error('helper:', error instanceof Error ? error.message : 'failed');
		return refuse(NOT_ANSWERING, 502);
	}
	await account.returnHelperAsk(month);
	return refuse(job.failed, 422);
}
