/**
 * `/api/surveys…` (src/lib/core/surveys/survey.ts): the surveys running now, for a device to work
 * out itself whether one is for whoever uses it, what they answered, and the gift for finishing.
 */
import { isAnswerToken } from '../../src/lib/core/surveys/record.ts';
import {
	SURVEY_ANSWER_API,
	SURVEY_GIFT_API,
	SURVEY_SEEN_API,
	SURVEYS_API,
	readAnswerDevice,
	readVersion,
	type LiveSurveys,
	type SurveyGift,
	type SurveyGiftRefusal
} from '../../src/lib/core/surveys/survey.ts';
import { shownReward } from '../../src/lib/core/promo/rewards.ts';
import { mailbox } from '../../src/lib/core/payments/trials.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { clientAddress, noStore } from '../http.ts';
import { giveAll, type GiveEnv } from '../promo/give.ts';
import { allowed } from '../rate-limits.ts';
import { surveyBook, type SurveyBookApi } from './api.ts';

export type SurveyEnv = GiveEnv & {
	/** Cards shown and answers sent, per address, which isn't kept. */
	SURVEY_ANSWERS: RateLimit;
};

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: noStore });
const fail = (status: number, error: string) => json({ error }, status);
const refuse = (refusal: SurveyGiftRefusal) => json({ refusal }, 409);
const GONE = () => fail(410, 'This survey is over.');

async function gift(
	request: Request,
	env: SurveyEnv,
	url: URL,
	ctx: Pick<ExecutionContext, 'waitUntil'>,
	book: SurveyBookApi,
	sent: { id: string; token: string }
): Promise<Response> {
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	if (auth.user.suspended) return refuse('suspended');
	const now = Date.now();
	const person = { account: auth.userId, mailbox: mailbox(auth.user.email) };
	const claimed = await book.claim(sent.id, sent.token, person, now);
	if (!claimed.ok) return refuse(claimed.refusal);
	const { use } = claimed;
	const results = await giveAll(use, {
		env,
		url,
		account: auth.userId,
		use: use.id,
		// Never the survey's own name: it stays on the account, where it would say who answered.
		name: 'Survey',
		now,
		waitUntil: (work) => ctx.waitUntil(work)
	});
	await book.settle(use.id, results);
	return json({ rewards: use.gives.map(shownReward), results } satisfies SurveyGift);
}

/** Undefined for other paths. */
export async function handleSurveys(
	request: Request,
	env: SurveyEnv,
	url: URL,
	ctx: Pick<ExecutionContext, 'waitUntil'>
): Promise<Response | undefined> {
	const { pathname } = url;
	if (![SURVEYS_API, SURVEY_SEEN_API, SURVEY_ANSWER_API, SURVEY_GIFT_API].includes(pathname))
		return undefined;
	const book = surveyBook(env);
	if (pathname === SURVEYS_API) {
		if (request.method !== 'GET') return fail(405, 'Method not allowed');
		// Only an admin's device sends its sign-in here, for the ones admins are trying out.
		const auth = await getUser(request, env);
		const admin = auth !== undefined && (await isAdmin(env, url, auth));
		return json({
			surveys: (await book?.live(Date.now(), admin)) ?? []
		} satisfies LiveSurveys);
	}
	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	if (!sameOriginJson(request, url)) return fail(403, 'This request must come from the app.');
	if (!book) return fail(503, 'This site has no surveys.');
	if (!(await allowed(env, env.SURVEY_ANSWERS, clientAddress(request))))
		return fail(429, 'Too many tries. Wait a minute, then try again.');

	const body = await readBody(request, 10_000);
	const id = body?.id;
	if (typeof id !== 'string' || id.length > 40) return fail(400, 'Bad request');
	if (pathname === SURVEY_SEEN_API) {
		await book.seen(id);
		return json({});
	}
	const token = body?.token;
	if (!isAnswerToken(token)) return fail(400, 'Bad request');
	if (pathname === SURVEY_GIFT_API) return gift(request, env, url, ctx, book, { id, token });

	const device = readAnswerDevice(body?.device);
	if (!device) return fail(400, 'Bad request');
	// Who sent it is looked at only when they said we may write back.
	const auth = body?.back === true ? await getUser(request, env) : undefined;
	const kept = await book.answer(
		id,
		{
			token,
			answers: body?.answers,
			done: body?.done === true,
			device,
			version: readVersion(body?.version),
			account: auth?.userId ?? null
		},
		Date.now()
	);
	return kept ? json({}) : GONE();
}
