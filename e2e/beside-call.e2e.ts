import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { withCallService } from './call-service.ts';
import { sayAdult } from './friends.ts';
import { goTo } from './shell.ts';
import { editTogether, post, sharedItem } from './shared-item.ts';

// A call beside the editor of a Workshop item (Trevor, 2026-12-27: "make it so these can run at
// the same time that you are in an editor", "related to that more so than to projects"). Who may
// join is in worker/voice-channel/voice-channel.test.ts; these are the screens.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

const beside = (page: Page) => page.getByTestId('beside-call');
const bar = (page: Page) => page.getByTestId('channel-bar');
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Start a call' });
const setUp = async (page: Page) => {
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByRole('button', { name: 'Join the call' }).tap();
	await expect(setup).toHaveCount(0);
};
const inCall = (page: Page) => page.getByTestId('editing-now').locator('[data-in-call]');

test('people talk beside the item they edit, in a group’s channel or on their own', async ({
	browser
}, testInfo) => {
	test.slow();
	const { owner, helper, id, name } = await sharedItem(browser, testInfo, {
		permissions: ['microphone', 'camera']
	});
	const { code } = await post(owner.page, '/api/friends/groups/create', {
		name: 'Board Game Cafe'
	});
	const chat = `g-${code as string}`;
	await post(owner.page, '/api/messages/answer', { chat, join: true });
	await post(owner.page, '/api/messages/add-channel', { chat, name: 'Lounge', voice: true });
	for (const { page } of [owner, helper]) {
		await withCallService(page);
		await editTogether(page, id, name);
	}

	// A group's voice channel, which goes on beside the editor.
	await expect(beside(owner.page)).toHaveAccessibleName('Start a call');
	await beside(owner.page).tap();
	await expect(sheet(owner.page)).toContainText('Board Game Cafe');
	await expect(sheet(owner.page)).toContainText("Everyone in this group's chat can see");
	await sheet(owner.page).getByRole('button', { name: 'Lounge' }).tap();
	await setUp(owner.page);
	await expect(bar(owner.page)).toContainText('Lounge');
	await expect(beside(owner.page)).toHaveAccessibleName('In Lounge');
	await expect(inCall(owner.page)).toHaveCount(1);
	// Someone who isn't in the group isn't told.
	await expect(beside(helper.page)).toHaveAccessibleName('Start a call');
	await bar(owner.page).getByRole('button', { name: 'Leave the call' }).tap();
	await expect(beside(owner.page)).toHaveAccessibleName('Start a call');

	// One for the people on the item alone, which the other sees as it starts.
	await beside(owner.page).tap();
	await expect(sheet(owner.page)).not.toContainText("this group's chat");
	await expect(sheet(owner.page)).toContainText('Everyone who works on this item can see');
	await sheet(owner.page).getByRole('button', { name: 'Just the people on this item' }).tap();
	await expect(bar(owner.page)).toContainText('Workshop item');
	await expect(beside(helper.page)).toHaveAccessibleName(/^Join a call/);
	await beside(helper.page).tap();
	const start = sheet(helper.page).getByRole('button', { name: 'Just the people on this item' });
	await expect(start).toContainText('1 here');
	await start.tap();
	await setUp(helper.page);
	for (const { page } of [owner, helper]) {
		await expect(inCall(page)).toHaveCount(2);
		await expect(beside(page)).toHaveAccessibleName(`In ${name}`);
	}

	// Your own camera is on your face, once you say you are 18.
	const camera = bar(owner.page).getByTestId('call-camera');
	await camera.tap();
	await sayAdult(owner.page);
	await expect(camera).toHaveAccessibleName('Turn camera off');
	await expect(inCall(owner.page).locator('video')).toHaveCount(1);

	// The call large, with Report and Block, and its buttons.
	await beside(helper.page).tap();
	const large = helper.page.getByRole('dialog', { name });
	await large.getByRole('button', { name: `More about ${owner.username}` }).tap();
	await expect(helper.page.getByRole('menuitem')).toHaveText(['Report', 'Block']);
	await helper.page.keyboard.press('Escape');
	await expect(large.getByTestId('call-mic')).toBeEnabled();
	await large.getByRole('button', { name: 'Close' }).tap();
	await expect(large).toHaveCount(0);

	// It goes on elsewhere, and leads back to the editor.
	await goTo(helper.page, 'Social', 'Messages');
	await expect(bar(helper.page)).toContainText(name);
	await bar(helper.page).getByRole('link').tap();
	await expect(helper.page).toHaveURL(/\/game-designer#together=/);
	await expect(inCall(helper.page)).toHaveCount(2);

	// Taken off the item, they are out of its call.
	await post(owner.page, `/api/workshop/items/${id}/people`, {
		action: 'remove',
		name: helper.username
	});
	await expect(bar(helper.page)).toHaveCount(0);
});
