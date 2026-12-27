import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { withCallService } from './call-service.ts';
import { sayAdult, signedIn } from './friends.ts';
import { groupPlace, openPlace, toPlaces } from './group-page.ts';
import { goTo } from './shell.ts';

// A group's voice channels (Trevor, 2026-12-27: "Allow voice channels in groups", "run at the same
// time that you are in an editor"). Who may join, blocks, limits and the quiet are in
// worker/voice-channel/voice-channel.test.ts; these are the screens.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

async function post(page: Page, path: string, data: object) {
	const headers = { Origin: new URL(page.url()).origin };
	const answer = await page.request.post(path, { headers, data });
	expect(answer.ok(), path).toBe(true);
	return answer.json();
}

const bar = (page: Page) => page.getByTestId('channel-bar');
const pane = (page: Page) => page.getByTestId('channel-pane');
const face = (page: Page, name: string) =>
	page.getByTestId('channel-face').filter({ hasText: name });

test('people talk in a voice channel and keep talking on other pages', async ({ browser }) => {
	test.slow();
	const permissions = ['microphone', 'camera'];
	const [ann, bob] = await Promise.all([
		signedIn(browser, 'ann', { permissions }),
		signedIn(browser, 'bob', { permissions })
	]);
	const { code } = (await post(ann.page, '/api/friends/groups/create', {
		name: 'Board Game Cafe'
	})) as { code: string };
	const session = await (await bob.page.request.get('/api/auth/session')).json();
	const { id } = (session as { user: { id: string } }).user;
	await post(bob.page, '/api/friends/groups/join', { code });
	await post(ann.page, '/api/friends/groups/approve', { code, id });
	await bob.page.request.get('/api/friends/groups');
	const chat = `g-${code}`;
	for (const { page } of [ann, bob]) {
		await post(page, '/api/messages/answer', { chat, join: true });
		await withCallService(page);
	}

	// The owner adds one beside the text channels.
	await ann.page.goto(`/groups/${code}`);
	await toPlaces(ann.page);
	await ann.page.getByRole('button', { name: 'Arrange channels' }).tap();
	const arrange = ann.page.getByRole('dialog', { name: 'Arrange channels' });
	await arrange.getByRole('button', { name: 'Add voice channel' }).tap();
	const naming = ann.page.getByRole('dialog', { name: 'Add voice channel' });
	await naming.getByRole('textbox', { name: 'Channel name' }).fill('Lounge');
	await naming.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(arrange.getByTestId('arrange-channels')).toContainText('Lounge');
	await ann.page.keyboard.press('Escape');
	await expect(arrange).toBeHidden();

	// The first time, it says who sees that someone is there, and the set-up opens before the
	// browser asks for the microphone.
	await openPlace(ann.page, 'Lounge');
	await expect(pane(ann.page)).toContainText('Nobody here');
	await expect(pane(ann.page)).toContainText("Everyone in this group's chat can see you're here.");
	const enter = async ({ page }: { page: Page }) => {
		await pane(page).getByRole('button', { name: 'Join', exact: true }).tap();
		const setup = page.getByRole('dialog', { name: 'Voice and video' });
		await setup.getByRole('button', { name: 'Join the call' }).tap();
		await expect(setup).toHaveCount(0);
		await expect(page.getByTestId('channel-call')).toBeVisible();
	};
	await bob.page.goto(`/groups/${code}`);
	await toPlaces(bob.page);
	await expect(groupPlace(bob.page, 'Lounge')).toBeVisible();
	await enter(ann);
	// Bob's page shows it as it happens, and where.
	await expect(groupPlace(bob.page, 'Lounge')).toContainText('1 here');

	// Everyone comes in with both off, whatever they were last left at.
	const mic = bar(ann.page).getByTestId('call-mic');
	await expect(mic).toHaveAccessibleName('Turn microphone on');
	await expect(bar(ann.page).getByTestId('call-camera')).toHaveAccessibleName('Turn camera on');
	await mic.tap();
	await expect(mic).toHaveAccessibleName('Turn microphone off');

	// A camera asks for 18, once, then comes on.
	const camera = bar(ann.page).getByTestId('call-camera');
	await camera.tap();
	await sayAdult(ann.page);
	await expect(camera).toHaveAccessibleName('Turn camera off');
	await camera.tap();
	await expect(camera).toHaveAccessibleName('Turn camera on');

	await openPlace(bob.page, 'Lounge');
	await expect(pane(bob.page)).toContainText(ann.username);
	await enter(bob);
	await expect(face(ann.page, bob.username)).toBeVisible();
	await expect(face(bob.page, ann.username)).toBeVisible();

	// On another page the call and its buttons stay, and its name leads back.
	await goTo(ann.page, 'Social', 'Messages');
	await expect(ann.page).toHaveURL(/\/messages$/);
	await expect(bar(ann.page)).toContainText('Lounge');
	await expect(mic).toHaveAccessibleName('Turn microphone off');
	await bar(ann.page)
		.getByRole('link', { name: /Lounge/ })
		.tap();
	await expect(face(ann.page, bob.username)).toBeVisible();

	// The owner mutes and takes people out; a member can only report and block.
	const more = async (page: Page, name: string, item: string) => {
		await page.getByRole('button', { name: `More about ${name}` }).tap();
		await page.getByRole('menuitem', { name: item, exact: true }).tap();
	};
	await more(ann.page, bob.username, 'Mute');
	await expect(bob.page.getByText("The group's owner muted you")).toBeVisible();
	await more(ann.page, bob.username, 'Remove from the call');
	await expect(bob.page.getByTestId('channel-call')).toContainText(
		"The group's owner removed you from the call"
	);
	await more(ann.page, bob.username, 'Let back in');
	await expect(face(bob.page, ann.username)).toBeVisible();
	await bob.page.getByRole('button', { name: `More about ${ann.username}` }).tap();
	await expect(bob.page.getByRole('menuitem')).toHaveText(['Report', 'Block']);
	await bob.page.getByRole('menuitem', { name: 'Report' }).tap();
	const report = bob.page.getByTestId('report-form');
	await expect(report.getByLabel('Title')).toHaveValue(new RegExp(ann.username));
	await bob.page.keyboard.press('Escape');

	// Blocked, neither sees the other, there or in the list.
	await more(bob.page, ann.username, 'Block');
	await bob.page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(face(bob.page, ann.username)).toHaveCount(0);
	await expect(face(ann.page, bob.username)).toHaveCount(0);
	await expect(pane(ann.page)).toContainText('1 here');

	// Leaving, and opening a game, each end it here.
	await bar(bob.page).getByRole('button', { name: 'Leave the call' }).tap();
	await expect(bar(bob.page)).toHaveCount(0);
	await expect(pane(bob.page).getByRole('button', { name: 'Join', exact: true })).toBeEnabled();
	await expect(pane(bob.page)).not.toContainText('You may not know them all');
	await goTo(ann.page, 'Play', 'Create Room');
	await expect(ann.page).toHaveURL(/\/room$/);
	await expect(ann.page.getByText('You left Lounge.')).toBeVisible();
	await expect(bar(ann.page)).toHaveCount(0);
});
