/**
 * Which part of the app each of our stores on Cloudflare is, for the Load tab (load.ts).
 * Cloudflare's figures name a store only by its namespace id (Workers & Pages, Durable Objects in
 * its dashboard), which stays the same for good. One that isn't here counts as everything else.
 */
import type { LoadPartId } from '../src/lib/core/protocol/admin/load-protocol.ts';

/** The app's own Worker, whose answers are the website's. */
export const APP_WORKER = 'the-midnight-saloon';
/** The Workers whose stores are the app's (`name` in each wrangler.*.jsonc). */
export const OUR_WORKERS = [
	APP_WORKER,
	'the-midnight-saloon-data',
	'the-midnight-saloon-status',
	'the-midnight-saloon-voice',
	'the-midnight-saloon-pictures',
	'the-midnight-saloon-closed'
];

export const PART_STORES: Record<Exclude<LoadPartId, 'other'>, string[]> = {
	games: [
		// Room, RoomTranscriber, LiveGameIndex
		'905b69f1c6d943dc8566213f82495d3b',
		'69c236dfa6454f68aba51f009669c8c7',
		'e1a9f692464845beb24e7623c23f168b'
	],
	accounts: [
		// AccountUser, AccountEmail, AccountName, AccountDirectory, FriendBook, FriendGroup, AccountLine
		'9fb358966e8d4e3291f086c68430dc39',
		'3a432ffc9d4b48f3b9cc4287732030cc',
		'1b63e78e487249b69050cf3eff7f969f',
		'e9db478f594648ba9d0a31b2fca67e80',
		'd66b47819db14857a184e2e25a5e885e',
		'a7ac156e276c45e3b7d4858acd30f770',
		'bf5f58b177ac4398ac54632a772beb52'
	],
	workshop: [
		// Workshop, ItemDraft
		'7682240a6b484dabb86e3154c28632d0',
		'4f4a2d38d9864799a977aa97be04258e'
	],
	// StatusBook
	status: ['7e19eb9a601541dfaf7f8a86f9180d8d']
};

/**
 * What one check of the status page asks (worker/status/check.ts, worker/health.ts), once a minute:
 * the app's Worker four things (`/api/health` and its three parts; the home page is a file, which
 * never reaches it), and one store of each of these parts. A quiet day is nearly all checks.
 */
export const SITE_ASKS = 4;
export const CHECKED_PARTS: readonly LoadPartId[] = ['games', 'accounts', 'workshop', 'status'];

/** VoiceMaker: speaking a line takes it seconds, so its speed says nothing about the server. */
export const SLOW_ANYWAY = '30d40a1088ec4957a39f89a8ebc4c12a';

const BY_STORE = new Map(
	(Object.keys(PART_STORES) as (keyof typeof PART_STORES)[]).flatMap((part) =>
		PART_STORES[part].map((id) => [id, part] as const)
	)
);

export const partOf = (namespaceId: string): LoadPartId => BY_STORE.get(namespaceId) ?? 'other';
