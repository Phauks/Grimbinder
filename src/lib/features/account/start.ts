/** Called once when the app shell mounts: checks who is signed in on this device. */
import { mergeNotebooks, readNotebook } from '#lib/features/player/notebook.ts';
import { account } from './account.svelte.ts';
// Follow a sign-in: sync loads every kind it knows (signed-in.ts) before its first request.
import './first-sign-in.svelte.ts';
import './sync/sync.svelte.ts';
import { lazyList, loadLists } from './sync/lazy-list.ts';
// Saved games (Trevor, 2026-12-18: "account sync should sync everything"). It only registers the
// kind; what reads and writes games loads once someone is signed in.
import '#lib/features/game/sync/games-sync.svelte.ts';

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
	if (account.status === 'offline') {
		void loadLists();
		// Never kept on this device: it follows from the next page load.
		void import('./signed-in.ts').catch(() => undefined);
	}
}
