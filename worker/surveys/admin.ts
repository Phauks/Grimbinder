/** `/api/admin/surveys` (src/lib/core/surveys/survey.ts `SurveyAsk`): admins make surveys. */
import {
	ADMIN_SURVEYS_API,
	readSurveySettings,
	type AdminSurveys,
	type SurveyDetails,
	type SurveySettings
} from '../../src/lib/core/surveys/survey.ts';
import type { PromoMakeRefusal } from '../../src/lib/core/promo/promo.ts';
import type { SurveyAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { describe } from '../friends/routes.ts';
import { noStore, text } from '../http.ts';
import { checkedGives } from '../promo/admin.ts';
import type { GiveEnv } from '../promo/give.ts';
import { reportBox } from '../report-box.ts';
import { surveyBook } from './api.ts';

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: noStore });

export async function handleAdminSurveys(
	request: Request,
	env: GiveEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_SURVEYS_API) return undefined;
	const auth = await getUser(request, env);
	const book = surveyBook(env);
	if (!book || !auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);

	const admin = auth.userId;
	const now = Date.now();
	const log = (action: SurveyAction, reason: string) =>
		reportBox(env).addLog({ at: now, admin, action, reason });
	const listed = async (made?: string) =>
		json({ surveys: await book.list(), ...(made && { made }) } satisfies AdminSurveys);
	const gone = () => text('This survey is gone', 404);
	const bad = () => text('Bad request', 400);
	/** With today's names of what it gives, or the answer that says why not. */
	const ready = async (
		raw: unknown,
		before?: SurveySettings
	): Promise<SurveySettings | Response> => {
		const settings = readSurveySettings(raw);
		if (!settings) return bad();
		const gives = await checkedGives(env, admin, settings.gives, before?.gives);
		return typeof gives === 'string'
			? json({ refusal: gives satisfies PromoMakeRefusal }, 409)
			: { ...settings, gives };
	};

	const body = await readBody(request, 40_000);
	const id = typeof body?.id === 'string' ? body.id : '';
	switch (body?.ask) {
		case 'list':
			return listed();
		case 'one': {
			const survey = await book.details(id);
			if (!survey) return gone();
			const ids = [...new Set(survey.answers.flatMap(({ account }) => account ?? []))];
			const people = await describe(
				env,
				ids.map((account) => ({ id: account, at: 0 }))
			);
			const named = new Map(people.map((person) => [person.id, person.username]));
			const answers = survey.answers.map(({ account, ...answer }) => ({
				...answer,
				account: account === null ? null : { id: account, username: named.get(account) ?? null }
			}));
			return json({ ...survey, answers } satisfies SurveyDetails);
		}
		case 'make': {
			const settings = await ready(body.settings);
			if (settings instanceof Response) return settings;
			const made = await book.make(settings, now);
			await log('survey-made', settings.name);
			return listed(made);
		}
		case 'change': {
			const old = (await book.list()).find((survey) => survey.id === id);
			if (!old) return gone();
			const settings = await ready(body.settings, old.settings);
			if (settings instanceof Response) return settings;
			if (!(await book.change(id, settings))) return gone();
			await log('survey-changed', settings.name);
			return listed();
		}
		case 'switch': {
			const on = body.on === true;
			const name = await book.turn(id, on, now);
			if (name === undefined) return gone();
			await log(on ? 'survey-on' : 'survey-off', name);
			return listed();
		}
		case 'remove': {
			const name = await book.remove(id);
			if (name === undefined) return gone();
			await log('survey-removed', name);
			return listed();
		}
		case 'drop-answer': {
			const name = typeof body.answer === 'string' && (await book.dropAnswer(id, body.answer));
			if (!name) return gone();
			await log('survey-answer-removed', name);
			return listed();
		}
	}
	return bad();
}
