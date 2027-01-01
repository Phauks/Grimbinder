/** Calls to `/api/surveys…` and, for admins, `/api/admin/surveys` (core/surveys/survey.ts). */
import {
	ADMIN_SURVEYS_API,
	SURVEY_ANSWER_API,
	SURVEY_GIFT_API,
	SURVEY_SEEN_API,
	SURVEYS_API,
	type AdminSurveys,
	type LiveSurvey,
	type LiveSurveys,
	type SurveyAnswer,
	type SurveyAsk,
	type SurveyDetails,
	type SurveyGift
} from '#lib/core/surveys/survey.ts';
import { call } from '#lib/features/account/account-api.ts';
import { countsSwitch } from '#lib/features/errors/counts-switch.svelte.ts';
import { fetchJson, fetchWithTimeout } from '#lib/ui/fetch.ts';

/** `admin` also gets the ones admins are trying out, so only then does the sign-in go along. */
export async function fetchSurveys(admin: boolean): Promise<LiveSurvey[]> {
	if (admin) return (await call<LiveSurveys>(SURVEYS_API)).surveys;
	const { response, body } = await fetchJson(SURVEYS_API, { credentials: 'omit' });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (body as LiveSurveys).surveys;
}

/** Counts a card shown, as the app's other counts go: with no sign-in, and never from a program. */
export function countSeen(id: string): void {
	if (!countsSwitch.on || navigator.webdriver) return;
	void fetchWithTimeout(SURVEY_SEEN_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id }),
		credentials: 'omit'
		// Lost, as counts are only ever about right.
	}).catch(() => {});
}

/** The sign-in stays behind unless they said the admins can write back. */
export async function sendAnswer(sent: SurveyAnswer): Promise<void> {
	if (sent.back) return void (await call(SURVEY_ANSWER_API, 'POST', sent));
	const response = await fetchWithTimeout(SURVEY_ANSWER_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(sent),
		credentials: 'omit',
		keepalive: true
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export const claimGift = (id: string, token: string): Promise<SurveyGift> =>
	call(SURVEY_GIFT_API, 'POST', { id, token });

export const askSurveys = (ask: Exclude<SurveyAsk, { ask: 'one' }>): Promise<AdminSurveys> =>
	call(ADMIN_SURVEYS_API, 'POST', ask);
export const surveyDetails = (id: string): Promise<SurveyDetails> =>
	call(ADMIN_SURVEYS_API, 'POST', { ask: 'one', id } satisfies SurveyAsk);
