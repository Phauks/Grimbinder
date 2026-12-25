import { expect, type Browser, type Page } from '@playwright/test';
import { FORUM_RULES_AT } from '../src/lib/core/forum/forum.ts';
import { newUsername, signInQuietly } from './sign-in.ts';

export const forumEmail = () => `forum-${crypto.randomUUID().slice(0, 12)}@example.com`;

/** Answers the question whether they are 18 or over with yes. */
export async function sayAdult(page: Page) {
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
}

/** Lets whoever is signed in on `page` write in the forum, asking the server directly. */
export async function mayWrite(page: Page) {
	const headers = { Origin: new URL(page.url()).origin, 'Content-Type': 'application/json' };
	const send = async (path: string, data: object) => {
		const answer = await page.request.post(path, { headers, data });
		expect(answer.ok(), await answer.text()).toBe(true);
		return answer;
	};
	const adult = await page.request.put('/api/account/adult', { headers, data: { adult: true } });
	expect(adult.ok()).toBe(true);
	await send('/api/forum/rules', { at: FORUM_RULES_AT });
	return send;
}

/** Someone who may write in the forum, on a device of their own. */
export async function member(browser: Browser) {
	const page = await (await browser.newContext()).newPage();
	await page.goto('/account');
	await signInQuietly(page, forumEmail(), newUsername());
	return { page, send: await mayWrite(page) };
}
