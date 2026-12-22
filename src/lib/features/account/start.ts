/** Called once when the app shell mounts: checks who is signed in on this device. */
import { mergeNotebooks, readNotebook } from '#lib/features/player/notebook.ts';
import { account } from './account.svelte.ts';
import { lazyList, loadLists } from './sync/lazy-list.ts';
// Registers the listener that loads the profile's scripts after signing in.
import './profile-scripts.svelte.ts';
// The account's icon follows the Profile's character token.
import './profile-icon.svelte.ts';
// The Library's folders and collections follow the account on every page, and the first
// sign-in sheet offers them.
import '#lib/features/library/library-labels.svelte.ts';
import '#lib/features/library/library-collections.svelte.ts';
// Settings, all but each device's own sizes (Trevor, 2026-11-09).
import '#lib/features/settings/synced/synced-settings.svelte.ts';
// Players' feedback the room kept on this account (Trevor, 2026-11-16).
import '#lib/features/room/feedback-sync.svelte.ts';
// Games, game modes and special rules (Trevor, 2026-12-18: "account sync should sync everything").
import '#lib/features/modes/game-files-sync.svelte.ts';
// Saved games, campaigns and History (the same ask).
import '#lib/features/game/sync/games-sync.svelte.ts';
import '#lib/features/history/records-sync.svelte.ts';

// The rest of the Library, a person's own choices and a player's notes (the same ask).
/** The later save wins: these are saved whole, and most change on one device at a time. */
const LATER_WINS = { merge: (_base: unknown, mine: unknown) => mine };
lazyList('library-item', LATER_WINS, async () => {
	const { libraryItemsSync } = await import('#lib/features/library/library-items-sync.svelte.ts');
	return libraryItemsSync;
});
lazyList('profile', LATER_WINS, async () => {
	const { profileSync } = await import('#lib/features/player/profile-sync.svelte.ts');
	return profileSync;
});
lazyList(
	'notes',
	{
		merge(base, mine, theirs) {
			const [here, there] = [readNotebook(mine), readNotebook(theirs)];
			return here && there ? mergeNotebooks(readNotebook(base), here, there) : (there ?? mine);
		}
	},
	async () => (await import('#lib/features/player/notes-sync.svelte.ts')).notesSync()
);
// Pictures and sounds (Trevor, 2026-12-22: "Everything incl. images now").
lazyList('media', LATER_WINS, async () =>
	(await import('#lib/features/library/media-sync.svelte.ts')).mediaSync()
);

export async function startAccount(): Promise<void> {
	await account.refresh();
	// Offline, changes made here still wait for the account they belong to.
	if (account.status === 'offline') void loadLists();
}
