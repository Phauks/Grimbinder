import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';

/** A small wide PNG, red on the left and blue on the right, as a picture from a device. */
const PICTURE = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAIAAAB/FOjAAAAAF0lEQVR4nGP4z8CAFeEQ/o9LeFQDRRoApTd/gRs1jBkAAAAASUVORK5CYII=',
	'base64'
);

/** The server's answers about pictures: `check` as set, and what asking an admin gives. */
async function answers(page: Page, state: string) {
	const now = { state };
	await page.route('**/api/pictures/check', (route) => route.fulfill({ json: now }));
	await page.route('**/api/pictures/ask', (route) => {
		now.state = 'asked';
		return route.fulfill({ json: now });
	});
	return now;
}

async function choosePicture(page: Page) {
	await page.goto('/profile');
	const row = page.getByTestId('avatar-picture');
	await row
		.locator('input[type=file]')
		.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PICTURE });
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).tap();
	return row;
}

const held = (page: Page) => page.getByRole('dialog', { name: 'didn’t pass our check' });

test('a profile picture that doesn’t pass is taken out, or waits for an admin', async ({
	page
}) => {
	const now = await answers(page, 'held');
	const row = await choosePicture(page);
	const face = row.getByTestId('avatar-face');
	await expect(held(page).getByTestId('held-picture').locator('img')).toBeVisible();
	await held(page).getByRole('button', { name: 'Remove' }).tap();
	await expect(held(page)).toBeHidden();
	await expect(face).not.toHaveAttribute('data-picture', 'true');

	await choosePicture(page);
	await held(page).getByRole('button', { name: 'Ask an admin' }).tap();
	await expect(held(page)).toBeHidden();
	await expect(face).toHaveAttribute('data-picture', 'true');
	await expect(page.getByText('An admin is checking it')).toBeVisible();

	// It still says so on coming back, and goes once the admin says no.
	await page.reload();
	await expect(page.getByText('An admin is checking it')).toBeVisible();
	now.state = 'removed';
	await page.reload();
	await expect(page.getByText('An admin removed this picture')).toBeVisible();
	await expect(face).not.toHaveAttribute('data-picture', 'true');
});

/** A report that asks an admin about a picture, and what they decided about it. */
async function pictureReport(page: Page, testInfo: TestInfo) {
	await signIn(page, listedAdmin(testInfo, 11));
	const report = {
		id: 41,
		kind: 'picture',
		title: 'Dana asked about a picture',
		body: 'The automatic check stopped this picture.',
		status: 'new',
		createdAt: Date.now(),
		reporter: 'dana'
	};
	const decided: unknown[] = [];
	await page.route('**/api/reports', (route) =>
		route.fulfill({ json: { admin: true, reports: [report] } })
	);
	await page.route('**/api/reports/41/picture', (route) => {
		if (route.request().method() === 'GET') {
			return route.fulfill({ body: PICTURE, contentType: 'image/png' });
		}
		decided.push(route.request().postDataJSON());
		report.status = 'done';
		return route.fulfill({ status: 204 });
	});
	await page.goto('/reports');
	await page
		.getByRole('button', { name: /Dana asked/ })
		.first()
		.tap();
	return { decided, dialog: page.getByRole('dialog', { name: /Dana asked/ }) };
}

test('an admin sees the picture only when they choose to, and decides', async ({
	page
}, testInfo) => {
	const { decided, dialog } = await pictureReport(page, testInfo);
	const picture = dialog.getByRole('img', { name: 'The picture' });
	await expect(picture).toHaveCSS('filter', /blur/);
	await dialog.getByRole('button', { name: 'Show picture' }).tap();
	await expect(picture).toHaveCSS('filter', 'none');
	// Child abuse is an answer of its own, which asks first.
	await dialog.getByRole('button', { name: 'Report as child abuse' }).tap();
	const sure = page.getByRole('alertdialog', { name: 'Report this picture as child abuse?' });
	await sure.getByRole('button', { name: 'Cancel' }).tap();
	expect(decided).toEqual([]);
	await expect(dialog.getByRole('combobox', { name: 'Status' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Allow it' }).tap();
	await expect(dialog.getByText('already decided')).toBeVisible();
	expect(decided).toEqual([{ decision: 'allow' }]);
	await expect(dialog.getByRole('button', { name: 'Remove it' })).toBeDisabled();
	await expect(dialog.getByRole('link', { name: 'Report child abuse' })).toBeVisible();
});

test('an admin removes a picture for the rule it broke', async ({ page }, testInfo) => {
	const { decided, dialog } = await pictureReport(page, testInfo);
	await dialog.getByRole('button', { name: 'Remove it' }).tap();
	const asks = page.getByRole('dialog', { name: 'Remove this picture?' });
	const remove = asks.getByRole('button', { name: 'Remove', exact: true });
	await expect(remove).toBeDisabled();
	await asks.getByRole('combobox', { name: 'Rule broken' }).tap();
	await expect(page.getByRole('option', { name: 'someone under 18' })).toHaveCount(0);
	await page.getByRole('option', { name: "Illegal, or someone else's work" }).tap();
	await remove.tap();
	await expect(asks).toBeHidden();
	expect(decided).toEqual([{ decision: 'remove', rule: 'ownership' }]);
	await expect(dialog.getByText('already decided')).toBeVisible();
});
