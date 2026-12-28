import { expect, test } from '@playwright/test';
import { goTo } from './shell.ts';
import { pageAction } from './page-actions.ts';
import { sayNoAi } from './publish-dialog.ts';
import { editTogether, post, sharedItem } from './shared-item.ts';

// Several people editing one Workshop item at the same time (plan M214, Trevor, 2026-12-27:
// "Look into collaborative work at the same time now", layout B, "no need to limit to admin").

test('two people edit an item at once, see each other, and publish it', async ({
	browser
}, testInfo) => {
	const { owner, helper, id, name } = await sharedItem(browser, testInfo);
	const ours = await editTogether(owner.page, id, name);
	const theirs = await editTogether(helper.page, id, name);
	for (const { page } of [owner, helper]) {
		await expect(page.getByTestId('editing-now').getByRole('listitem')).toHaveCount(2);
	}

	// Each in a line of their own: both changes stand on both devices.
	const line = (designer: typeof ours, n: number) =>
		designer.locator('[data-part="text"]').getByRole('textbox', { name: `Line ${n}` });
	await line(ours, 1).fill('No talking after midnight.');
	await line(theirs, 2).fill('No notes after midnight.');
	for (const designer of [ours, theirs]) {
		await expect(line(designer, 1)).toHaveValue('No talking after midnight.');
		await expect(line(designer, 2)).toHaveValue('No notes after midnight.');
	}

	// The line someone is in has their name, and while they type nobody else can.
	const title = (designer: typeof ours) => designer.locator('[data-path="name"]');
	await title(ours).getByRole('textbox').pressSequentially('!');
	await expect(title(theirs)).toHaveAttribute('data-person', owner.username);
	await expect(title(theirs)).toHaveAttribute('inert', '');
	await expect(title(theirs)).not.toHaveAttribute('inert', '', { timeout: 15_000 });

	// On a laptop everyone is over How it plays, beside the editor.
	await helper.page.setViewportSize({ width: 1440, height: 900 });
	const people = helper.page.getByRole('complementary').getByTestId('editing-now');
	await expect(people.getByRole('listitem')).toHaveCount(2);
	await helper.page.setViewportSize(testInfo.project.use.viewport!);

	// Either of them publishes what both made, and the other hears of it.
	await helper.page.getByRole('button', { name: 'Publish to the Workshop' }).tap();
	const publish = helper.page.getByRole('dialog', { name: /^Publish/ });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('Midnight.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(owner.page.getByText(`${helper.username} published`)).toBeVisible();
	await expect(helper.page).toHaveURL(/\/game-designer#together=/);
	const sent = await owner.page.request.get(`/api/workshop/items/${id}/file`);
	expect(await sent.text()).toContain('No talking after midnight.');

	// Someone taken off the item is out of its draft at once.
	await post(owner.page, `/api/workshop/items/${id}/people`, {
		action: 'remove',
		name: helper.username
	});
	await expect(helper.page.getByText('You don’t work on this item any more.')).toBeVisible();
	await expect(helper.page.getByTestId('editing-now')).toHaveCount(0);

	await (await pageAction(owner.page, 'Stop editing together')).tap();
	await expect(owner.page).toHaveURL(`/workshop/${id}`);
});

test('leaves a shared draft by the menu, and finds it as it was', async ({ browser }, testInfo) => {
	const { owner, id, name } = await sharedItem(browser, testInfo);
	const line = (designer: Awaited<ReturnType<typeof editTogether>>) =>
		designer.locator('[data-part="text"]').getByRole('textbox', { name: 'Line 1' });
	await line(await editTogether(owner.page, id, name)).fill('No talking after midnight.');
	await goTo(owner.page, 'Social', 'Messages');
	await expect(owner.page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible();
	await expect(owner.page.getByTestId('editing-now')).toHaveCount(0);
	await expect(line(await editTogether(owner.page, id, name))).toHaveValue(
		'No talking after midnight.'
	);
});
