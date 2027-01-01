import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { liveSurvey, type LiveSurveys } from '../src/lib/core/surveys/survey.ts';
import { question, surveySettings } from '../src/lib/core/surveys/survey.test-support.ts';
import { listedAdmin, signIn } from './admin.ts';
import { randomLetters } from './random-name.ts';
import { goTo, openFeedback } from './shell.ts';
import { openTab } from './tabs.ts';

// Short surveys admins build (plan M222; Trevor, 2026-12-29), shown as a small card in the corner
// that one press closes (2026-12-31). Which survey is due, and what the server keeps, is checked in
// core/surveys/due.test.ts and worker/surveys/surveys.test.ts. The tests share one server, so the
// only survey really made here is for admins, on a page of its own; the others are given to the page.

const card = (page: Page) => page.getByTestId('survey-card');

/** This page's own survey, on the FAQ, with every answer the device sends. */
async function given(page: Page, change: Parameters<typeof surveySettings>[0] = {}) {
	const sent: { answers: object; done: boolean }[] = [];
	const settings = surveySettings({ when: { kind: 'page', page: '/faq', seconds: 5 }, ...change });
	await page.route('**/api/surveys', (route) =>
		route.fulfill({ json: { surveys: [liveSurvey('e2e', settings, 0)] } })
	);
	await page.route('**/api/surveys/answer', async (route) => {
		sent.push(route.request().postDataJSON());
		await route.fulfill({ json: {} });
	});
	return sent;
}

test('one star is a whole answer, and the other questions are there for whoever wants them', async ({
	page
}) => {
	const sent = await given(page, { gives: [] });
	await page.goto('/faq');
	await expect(card(page)).toContainText('How easy was it?', { timeout: 20_000 });

	// Small, and in the corner.
	const box = (await card(page).boundingBox())!;
	const { width, height } = page.viewportSize()!;
	expect(box.width * box.height).toBeLessThan(width * height * 0.4);
	expect(box.x + box.width).toBeGreaterThan(width * 0.9);
	expect(box.y + box.height).toBeGreaterThan(height * 0.9);

	await card(page).getByRole('button', { name: '3 stars' }).tap();
	await expect.poll(() => sent.length).toBe(1);
	expect(sent[0]).toMatchObject({ answers: { easy: 3 }, done: false });
	await expect(card(page)).toContainText('Thanks!');
	expect((await card(page).boundingBox())!.height).toBeCloseTo(box.height, 0);

	await card(page).getByRole('button', { name: '2 more questions' }).tap();
	await card(page).getByRole('button', { name: 'Voting' }).tap();
	await card(page).getByRole('button', { name: 'Next' }).tap();
	await card(page).getByRole('textbox', { name: 'Your answer' }).fill('Bigger words');
	await card(page).getByRole('button', { name: 'Send' }).tap();
	await expect(card(page)).toContainText('Thanks for helping');
	await expect
		.poll(() => sent.at(-1))
		.toMatchObject({ answers: { easy: 3, way: [1], fix: 'Bigger words' }, done: true });
	// It has nothing left to say, so it goes.
	await expect(card(page)).toBeHidden({ timeout: 10_000 });
});

test('one press closes it, it waits in Feedback, and it never comes back by itself', async ({
	page
}) => {
	const sent = await given(page);
	await page.goto('/faq');
	await expect(card(page)).toBeVisible({ timeout: 20_000 });
	await card(page).getByRole('button', { name: 'Close' }).tap();
	await expect(card(page)).toBeHidden();

	await page.reload();
	await page.waitForTimeout(12_000);
	await expect(card(page)).toBeHidden();

	await openFeedback(page);
	await page.getByTestId('feedback-survey').getByRole('button', { name: 'Answer' }).tap();
	await expect(page.getByTestId('feedback-form')).toBeHidden();
	await card(page).getByRole('button', { name: '5 stars' }).tap();
	await expect.poll(() => sent.length).toBe(1);
});

test('someone who turned surveys off never sees one', async ({ page }) => {
	await given(page);
	await page.goto('/faq');
	await page.evaluate(() => localStorage.setItem('grim-games:surveys-off:v1', 'off'));
	const asked: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/api/surveys')) asked.push(request.url());
	});
	await page.reload();
	await page.waitForTimeout(12_000);
	await expect(card(page)).toBeHidden();
	// Off means off: it doesn't even ask which are running.
	expect(asked).toEqual([]);
});

test('every kind of question fits the card', async ({ page }) => {
	await given(page, {
		gives: [],
		questions: [
			question({ id: 'like', kind: 'yes-no', ask: 'Did it go well?' }),
			question({
				id: 'one',
				kind: 'one',
				ask: 'Why did you leave?',
				choices: ['Out of time', 'Something broke'],
				lowOnly: true
			}),
			question({ id: 'words', kind: 'words', ask: 'Anything else?', skip: true })
		]
	});
	await page.goto('/faq');
	await card(page).getByRole('button', { name: 'No', exact: true }).tap({ timeout: 20_000 });
	await card(page).getByRole('button', { name: '2 more questions' }).tap();
	await card(page).getByRole('button', { name: 'Something broke' }).tap();
	await expect(card(page)).toContainText('Anything else?');
	await card(page).getByRole('button', { name: 'Skip' }).tap();
	await expect(card(page)).toContainText('Thanks for helping');
});

async function adminPage(browser: Browser, testInfo: TestInfo, n: number): Promise<Page> {
	const admin = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await signIn(admin, listedAdmin(testInfo, n));
	return admin;
}

test('an admin builds a survey, tries it, gets its gift and reads the answer', async ({
	browser
}, testInfo) => {
	test.slow();
	const admin = await adminPage(browser, testInfo, 35);
	const name = `First game ${randomLetters()}`;
	// Someone who has a mark already isn't given it again, and a local server keeps its accounts.
	const word = randomLetters();
	await goTo(admin, 'Admin', 'Surveys');
	await admin.getByRole('main').getByRole('button', { name: 'New Survey' }).tap();
	await admin.getByRole('menuitem', { name: 'First game' }).tap();
	await expect(admin.getByRole('heading', { level: 1, name: 'New Survey' })).toBeVisible();
	const questions = admin.getByTestId('survey-questions');
	await expect(questions.getByRole('listitem')).toHaveCount(3);
	await admin.getByLabel('Name (only admins see this)').fill(name);

	await admin.getByRole('button', { name: 'Add a question' }).tap();
	await admin.getByRole('menuitem', { name: 'Yes or no' }).tap();
	const dialog = admin.getByRole('dialog', { name: 'Yes or no' });
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await dialog.getByLabel('Question').fill('Will you play again?');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(questions).toContainText('Will you play again?');

	await openTab(admin, 'When');
	await admin.getByRole('combobox', { name: 'When it shows' }).tap();
	await admin.getByRole('option', { name: 'They’re on a page' }).tap();
	await admin.getByRole('combobox', { name: 'Which page' }).fill('Roadmap');
	await admin.getByRole('option', { name: 'Roadmap' }).tap();
	await admin.getByRole('combobox', { name: 'Seconds there first' }).tap();
	await admin.getByRole('option', { name: '5', exact: true }).tap();

	await openTab(admin, 'People');
	await admin.getByRole('combobox', { name: 'Who gets it' }).tap();
	await admin.getByRole('option', { name: 'Admins only, to try it' }).tap();

	await openTab(admin, 'Thank-you');
	await admin.getByRole('button', { name: 'Add something' }).tap();
	await admin.getByRole('menuitem', { name: 'Mark by their name' }).tap();
	const mark = admin.getByRole('dialog', { name: 'Mark by their name' });
	await mark.getByLabel('Word').fill(word);
	await mark.getByRole('button', { name: 'Confirm' }).tap();
	await expect(admin.getByTestId('survey-gives')).toContainText(`${word}, for good`);

	await admin.getByRole('button', { name: 'Start survey' }).tap();
	await expect(admin.getByRole('heading', { level: 1, name })).toBeVisible();
	const stats = admin.getByTestId('survey-stats');
	await expect(stats).toContainText('Answered');
	const answers = admin.url();

	// Other runs of this test leave theirs on the server, so this page hears only of its own.
	const id = new URL(answers).pathname.split('/').at(-1);
	await admin.route('**/api/surveys', async (route) => {
		const response = await route.fetch();
		const { surveys } = (await response.json()) as LiveSurveys;
		await route.fulfill({ response, json: { surveys: surveys.filter((each) => each.id === id) } });
	});
	await admin.goto('/roadmap');
	await card(admin).getByRole('button', { name: '5 stars' }).tap({ timeout: 25_000 });
	await card(admin).getByRole('button', { name: '2 more questions' }).tap();
	await admin.getByRole('textbox', { name: 'Your answer' }).fill('More games');
	await card(admin).getByText('You can write back to me').tap();
	await expect(card(admin)).toContainText('Sent with your name');
	await card(admin).getByRole('button', { name: 'Send' }).tap();
	await card(admin).getByRole('button', { name: 'Yes', exact: true }).tap();
	await expect(card(admin)).toContainText('Thanks for helping');
	await card(admin).getByRole('button', { name: 'Show it by my name' }).tap();
	await expect(card(admin).getByRole('button', { name: 'Shown by your name' })).toBeDisabled();

	await admin.goto(answers);
	await expect(admin.getByRole('main')).toContainText('More games');
	await expect(admin.getByRole('main')).toContainText('5 of 5');
	await expect(stats).toContainText('Gifts given');
	await admin.getByRole('button', { name: 'Make a request' }).tap();
	const feedback = admin.getByTestId('feedback-form');
	// Their words were never meant to be public, so an admin writes their own.
	await expect(feedback.getByLabel('Title')).toHaveValue('');
	await expect(feedback).not.toContainText('More games');
	await admin.keyboard.press('Escape');

	// Once it is answered its questions stay as they were.
	await admin.getByRole('link', { name: 'Change Survey' }).tap();
	await expect(admin.getByRole('main')).toContainText('Questions can’t change');
	await expect(admin.getByRole('button', { name: 'Add a question' })).toBeDisabled();
	await admin.goBack();
	await admin.getByText('Running', { exact: true }).tap();
	await expect(admin.getByRole('checkbox', { name: 'Running' })).not.toBeChecked();
	await admin.context().close();
});
