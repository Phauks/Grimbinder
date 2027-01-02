import { expect, test, type Page } from '@playwright/test';
import { openPlace } from './group-page.ts';
import { chooseScript, openGameTab } from './new-game.ts';
import { listedAdmin, signIn } from './admin.ts';
import { goTo } from './shell.ts';
import { newUsername } from './sign-in.ts';

// The Discord bot (plan M179; Trevor, 2026-12-24). The test server has no bot, so the group's
// link to Discord is pretended here; worker/discord/discord.test.ts tests the bot itself.

const CODE = 'CAFE2345';

/** One group its owner can post on Discord, and what they changed. */
async function pretendGroup(page: Page) {
	const asked: { path: string; body: Record<string, unknown> }[] = [];
	const group = {
		code: CODE,
		name: 'Board Game Cafe',
		owner: true,
		members: 3,
		games: [],
		discord: null as null | Record<string, unknown>
	};
	const channels = [
		{ id: '1', name: 'game-night' },
		{ id: '2', name: 'oddsmaker' }
	];
	await page.route('**/api/friends/groups**', async (route) => {
		const path = new URL(route.request().url()).pathname.replace('/api/friends/groups', '');
		const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
		if (path === '/members') return route.fulfill({ json: { members: [], requests: [] } });
		if (path === '/polls') return route.fulfill({ json: { polls: [] } });
		if (path.startsWith('/discord')) asked.push({ path, body });
		if (path === '/discord/connect') return route.fulfill({ json: { url: '/about' } });
		if (path === '/discord/channels') return route.fulfill({ json: { channels } });
		if (path === '/discord/disconnect') group.discord = null;
		if (path === '/discord/set' && group.discord) {
			const channel = channels.find(({ id }) => id === body.channel);
			group.discord = {
				...group.discord,
				...(channel && {
					channel: channel.name,
					settings: { channelId: channel.id, mayChoose: true }
				}),
				...(typeof body.scheduled === 'boolean' && { scheduled: body.scheduled }),
				...(typeof body.events === 'boolean' && { events: body.events })
			};
		}
		return route.fulfill({ json: { groups: [group] } });
	});
	return {
		asked,
		/** What coming back from Discord's own page leaves behind. */
		connected() {
			group.discord = {
				server: 'Friday Night Games',
				channel: null,
				open: true,
				scheduled: true,
				events: false,
				settings: { channelId: null, mayChoose: true }
			};
		}
	};
}

test('an owner adds the bot from its page, then chooses its channel on the group’s page', async ({
	page
}, testInfo) => {
	await page.goto('/discord-bot');
	await expect(page.getByText('The Discord bot isn’t ready yet.')).toBeVisible();
	// An old address goes to its part of Extensions, which doesn't list it for everyone yet.
	await expect(page).toHaveURL(/\/extensions\/discord$/);
	await goTo(page, 'App', 'Extensions');
	const list = page.getByTestId('extensions-list');
	await expect(list.getByRole('link', { name: 'OBS Studio' })).toBeVisible();
	await expect(list.getByRole('link', { name: 'Discord' })).toHaveCount(0);

	await signIn(page, listedAdmin(testInfo, 20));
	const discord = await pretendGroup(page);
	await goTo(page, 'App', 'Extensions');
	await list.getByRole('link', { name: 'Discord' }).tap();
	await expect(page).toHaveURL(/\/extensions\/discord$/);
	await page.getByRole('button', { name: 'Add to Discord' }).tap();
	await expect(page).toHaveURL(/\/about$/);
	expect(discord.asked).toEqual([{ path: '/discord/connect', body: { code: CODE } }]);

	// Back from Discord: the group's page asks for the channel.
	discord.connected();
	await page.goto(`/groups/${CODE}#discord`);
	const section = page.getByTestId('group-discord');
	await expect(section).toContainText('On the server Friday Night Games');
	await section.getByRole('combobox', { name: 'Channel' }).tap();
	await page.getByRole('option', { name: '#game-night' }).tap();
	await expect(section.getByRole('combobox', { name: 'Channel' })).toContainText('#game-night');
	await section.getByText('Post scheduled games', { exact: true }).tap();
	await expect(section.getByRole('checkbox', { name: 'Post scheduled games' })).not.toBeChecked();

	// The server's Events are the owner's to turn on, since everyone there can see them.
	const events = section.getByRole('checkbox', {
		name: 'Add to the server’s Events'
	});
	await expect(events).not.toBeChecked();
	await section.getByText('Add to the server’s Events', { exact: true }).tap();
	await expect(events).toBeChecked();

	// New game says where showing it in the group also puts it.
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await openGameTab(page, 'Settings');
	await expect(page.getByText('Also posted on Discord, where anyone can join')).toBeVisible();

	await page.goto(`/groups/${CODE}`);
	await openPlace(page, 'About and rules');
	await page.getByRole('button', { name: 'Discord', exact: true }).tap();
	await page.getByRole('menuitem', { name: 'Disconnect' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Disconnect from Discord?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('group-discord-none')).toHaveText('Not connected');
});

test('someone sent back from Discord without the bot added is told to try again', async ({
	page
}) => {
	await signIn(page, `discord-${newUsername()}@example.com`);
	await pretendGroup(page);
	await page.goto(`/groups/${CODE}#discord-failed`);
	await expect(page.getByText('Discord wasn’t connected')).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/groups/${CODE}$`));
});
