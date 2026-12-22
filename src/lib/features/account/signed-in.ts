/**
 * What follows a signed-in account: every kind of data account sync knows, and the account's
 * icon. Loaded by the first sync (`sync/sync.svelte.ts`), so a device nobody is signed in on
 * never downloads it; a new kind registers here, or its changes are never fetched.
 */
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
// Campaigns and History (the same ask).
import '#lib/features/history/records-sync.svelte.ts';
