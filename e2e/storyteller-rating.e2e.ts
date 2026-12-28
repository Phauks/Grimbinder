import { expect, test, type Page } from '@playwright/test';
import type { PublicGame } from '../src/lib/core/sync/public-games.ts';
import type { ProfileResponse } from '../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import { sayAdult, signedIn } from './friends.ts';

// A Storyteller's public rating (Trevor, 2026-12-23, option A: beside their name). What counts
// towards one, and when it shows, is worker/storyteller-ratings.test.ts; here the server's
// answers are made up, because a real one takes five players and three games.

const HOST = 'lanternjo';
const game = (code: string, more: Partial<PublicGame>): PublicGame => ({
	code,
	listing: {
		name: `Town ${code}`,
		description: '',
		tags: [],
		players: 'everyone',
		language: 'en',
		talk: 'voice'
	},
	game: { id: 'wildheart-last-orders', name: 'Last Orders', host: 'Storyteller' },
	script: 'First Round',
	seats: ['Ana', null, null],
	...more
});
const rated = game('482913', { host: HOST, hostRating: { rating: 4.7, players: 38 } });
const unrated = game('731204', { host: 'quietfern' });

async function fakeAnswers(page: Page): Promise<void> {
	await page.route('**/api/public-games', (route) =>
		route.fulfill({ json: { games: [rated, unrated] } })
	);
	await page.route(`**/api/public-games/${rated.code}`, (route) => route.fulfill({ json: rated }));
	await page.route(`**/api/profiles/${HOST}`, (route) =>
		route.fulfill({
			json: {
				username: HOST,
				icon: null,
				scripts: [],
				games: 52,
				rating: {
					rating: 4.7,
					players: 38,
					games: 14,
					accolades: [
						{ id: 'clear', count: 26 },
						{ id: 'fair', count: 15 }
					]
				}
			} satisfies ProfileResponse
		})
	);
}

test('a rating shows beside the Storyteller in Public games, on the game and their profile', async ({
	page
}) => {
	await fakeAnswers(page);
	await page.goto('/join-game');
	await page.getByRole('tab', { name: 'Public' }).tap();
	const rows = page.getByTestId('public-games').getByRole('row');
	const row = rows.filter({ hasText: rated.listing.name });
	await expect(row.getByTestId('host-rating').filter({ visible: true })).toContainText('4.7');
	await expect(
		rows.filter({ hasText: unrated.listing.name }).getByTestId('host-rating')
	).toHaveCount(0);

	await page.goto(`/public-games/${rated.code}`);
	await expect(page.getByTestId('host-rating')).toContainText('4.7 from 38');
	await page.getByRole('link', { name: HOST }).tap();
	const rating = page.getByTestId('profile-rating');
	await expect(rating).toContainText('4.7 of 5');
	await expect(rating).toContainText('38 players over 14 games');
	await expect(rating).toContainText('Clear and helpful × 26');
});

test('showing your own rating is off until you turn it on, and asks your age', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'ratedself');
	await page.goto('/profile');
	const own = page.getByRole('checkbox', { name: /^Show my Storyteller rating/ });
	await expect(own).not.toBeChecked();
	await expect(page.getByText('Ratings so far: 0.')).toBeVisible();
	await page.getByText('Show my Storyteller rating', { exact: true }).tap();
	await sayAdult(page);
	await expect(own).toBeChecked();
	// The switch shows on at once, but is only kept after the server has the answer about age.
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('grim-games:player-settings:v1')))
		.toContain('"shareRating":true');
	await page.reload();
	await expect(own).toBeChecked();
});
