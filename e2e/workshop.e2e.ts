import { expect, test, type Page } from '@playwright/test';
import { signedIn } from './friends.ts';

// The Workshop's server (Trevor, 2026-12-17: "like steam workshop"): publishing, versions,
// downloads, favourites and what an item needs, through the same routes the app calls.

function origin(page: Page): string {
	return new URL(page.url()).origin;
}

async function post(page: Page, path: string, data: unknown = {}) {
	const response = await page.request.post(path, { data, headers: { Origin: origin(page) } });
	return { status: response.status(), body: await response.json() };
}

async function get(page: Page, path: string) {
	const response = await page.request.get(path);
	return { status: response.status(), body: await response.json() };
}

const game = {
	kind: 'game',
	name: 'Hidden Wolves',
	about: 'Werewolf where the wolves never learn each other.',
	tags: ['Beginners welcome'],
	notes: 'First version.',
	listed: true,
	needs: [],
	file: { id: 'hidden-wolves', name: 'Hidden Wolves', game: { id: 'hidden-wolves' } }
};

const rule = (needs: string[], gameId: string) => ({
	kind: 'special-rule',
	name: 'Silent Wolves',
	about: 'Wolves may not speak on the first day.',
	game: gameId,
	players: { min: 7, max: 15 },
	tags: ['Chaotic'],
	notes: 'First version.',
	listed: true,
	needs,
	file: { id: 'silent-wolves', name: 'Silent Wolves', setup: {} }
});

test('an author publishes, others download and favourite, needs come along', async ({
	browser
}) => {
	const author = await signedIn(browser, 'smith');
	const player = await signedIn(browser, 'reader');

	const published = await post(author.page, '/api/workshop/publish', game);
	expect(published.body).toMatchObject({ ok: true, version: 1 });
	const gameId: string = published.body.id;

	const mode = await post(author.page, '/api/workshop/publish', rule([gameId], gameId));
	expect(mode.body.ok).toBe(true);
	const ruleId: string = mode.body.id;

	// A new version keeps the item and its id, with the new notes on top.
	const next = await post(author.page, '/api/workshop/publish', {
		...rule([gameId], gameId),
		id: ruleId,
		notes: 'Wolves may whisper at night.'
	});
	expect(next.body).toEqual({ ok: true, id: ruleId, version: 2 });

	// Someone else can't publish over it.
	const taken = await post(player.page, '/api/workshop/publish', {
		...rule([], gameId),
		id: ruleId
	});
	expect(taken.body).toEqual({ ok: false, reason: 'not-yours' });

	const list = await get(player.page, '/api/workshop/items');
	const listed = list.body.items.find((item: { id: string }) => item.id === ruleId);
	expect(listed).toMatchObject({ name: 'Silent Wolves', author: author.username, version: 2 });

	const page = await get(player.page, `/api/workshop/items/${ruleId}`);
	expect(page.body.versions.map((v: { notes: string }) => v.notes)).toEqual([
		'Wolves may whisper at night.',
		'First version.'
	]);
	expect(page.body.needs.map((n: { id: string }) => n.id)).toEqual([gameId]);
	expect(page.body).toMatchObject({ favourite: false, mine: false });

	const download = await post(player.page, `/api/workshop/items/${ruleId}/download`);
	expect(download.body).toMatchObject({ id: ruleId, version: 2, file: { id: 'silent-wolves' } });

	const favourite = await post(player.page, `/api/workshop/items/${ruleId}/favourite`, {
		on: true
	});
	expect(favourite.body).toEqual({ favourite: true, favourites: 1 });
	// Favouriting twice still counts once.
	await post(player.page, `/api/workshop/items/${ruleId}/favourite`, { on: true });

	const after = await get(player.page, `/api/workshop/items/${ruleId}`);
	expect(after.body.item).toMatchObject({ downloads: 1, favourites: 1 });
	expect(after.body.favourite).toBe(true);
	expect((await get(player.page, '/api/workshop/mine')).body.favourites).toEqual([ruleId]);

	// Only its author can take it down; then it is gone for everyone.
	expect((await post(player.page, `/api/workshop/items/${ruleId}/remove`)).status).toBe(404);
	expect((await post(author.page, `/api/workshop/items/${ruleId}/remove`)).body).toEqual({
		ok: true
	});
	expect((await get(player.page, `/api/workshop/items/${ruleId}`)).status).toBe(404);
});

test('publishing needs an account, and changes must come from the app', async ({ page }) => {
	await page.goto('/');
	const signedOut = await post(page, '/api/workshop/publish', game);
	expect(signedOut.status).toBe(401);
	const elsewhere = await page.request.post('/api/workshop/publish', {
		data: game,
		headers: { Origin: 'https://example.com' }
	});
	expect(elsewhere.status()).toBe(403);
});
