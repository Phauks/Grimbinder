import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * One of the app's own pages has nothing under its name (Trevor, 2026-12-27, of "API, Version 1":
 * "no pages are allowed text beneath the name of the page"). The pages below open one thing,
 * whose author, date, count or way back is under its name; a new page of the app's isn't one.
 */
const ONE_THING = [
	// Something someone made, a person, a group or a game.
	'src/lib/features/forum/PostPage.svelte',
	'src/lib/features/friends/ProfilePage.svelte',
	'src/lib/features/groups/GroupPage.svelte',
	'src/lib/features/news/NewsPostPage.svelte',
	'src/lib/features/player/PlayerView.svelte',
	'src/lib/features/public-games/PublicGamePage.svelte',
	'src/lib/features/room-map/RoomPage.svelte',
	'src/lib/features/room/TownPage.svelte',
	'src/lib/features/schedule/ScheduledGamePage.svelte',
	'src/lib/features/tabletop-simulator/ImportTablePage.svelte',
	'src/lib/features/voice/recording/RecordingPlayer.svelte',
	'src/lib/features/workshop/WorkshopItemPage.svelte',
	'src/routes/vote/+page.svelte',
	// The way back, to the page above it.
	'src/lib/features/account/ApiKeysPage.svelte',
	'src/lib/features/library/LanguagesPage.svelte',
	'src/lib/features/workshop/GameCategoryPage.svelte',
	'src/lib/features/workshop/KindCategoryPage.svelte',
	'src/lib/features/workshop/NumbersPage.svelte',
	'src/lib/features/workshop/file-guide/KindGuidePage.svelte'
];
/** The app's own pages that still say their date there. Only shrinks. */
const DATED_TODO = [
	'src/routes/privacy/+page.svelte',
	'src/routes/security/+page.svelte',
	'src/routes/terms/+page.svelte'
];

it("puts no text under the name of the app's own pages", () => {
	const found = globSync('src/**/*.svelte').filter((file) => {
		const source = readFileSync(file, 'utf8');
		return /<Page\s/.test(source) && /\{#snippet subtitle\(|\bsubtitle=|\{subtitle\}/.test(source);
	});
	expect(found.sort()).toEqual([...ONE_THING, ...DATED_TODO].sort());
});
