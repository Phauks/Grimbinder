/**
 * Everything the app keeps in the browser, key by key, and whether it follows the account
 * (Trevor, 2026-12-18: "account sync should sync everything"). `scripts/stored-keys.test.ts`
 * reads every storage key and database name written in `src` and fails on one this file
 * doesn't name, so a new store always says where it lives.
 *
 * A key is written as it appears in the code, with `*` where the code puts a value in
 * (`grim-games:night:v1:*` for `` `grim-games:night:v1:${gameId}` ``).
 */

/** Where a stored thing lives. */
export type KeyHome =
	/** Synced to the account by a `DOC_KINDS` kind. */
	| 'synced'
	/** Part of one saved game: it travels with that game when saved games sync. */
	| 'game'
	/** Only ever this device's: its choices, caches, bookkeeping or a game being played. */
	| 'device';

/** Keys whose home is settled, each with why. */
export const STORED_KEYS: Record<string, { home: KeyHome; why: string }> = {
	// ---- Synced today ----
	'grim-games-scripts': { home: 'synced', why: 'scripts added on any device (kind script)' },
	'grim-games:library': { home: 'synced', why: 'Library folders, tags and names (library-labels)' },
	'grim-games:library-collections': { home: 'synced', why: 'character collections (collection)' },
	'grim-games:preferences:v1': {
		home: 'synced',
		why: 'settings (kind settings); sizes stay per device by design'
	},
	'grim-games:game-feedback:*': {
		home: 'synced',
		why: "players' feedback, which the room writes to the account (kind feedback)"
	},
	'grim-games:custom-games:v1': { home: 'synced', why: 'games made or added (kind game-file)' },
	'grim-games:custom-modes:v1': { home: 'synced', why: 'game modes added (kind game-file)' },
	'grim-games:custom-rules:v1': { home: 'synced', why: 'special rules added (kind game-file)' },

	// ---- One saved game's own state ----
	'grim-games:bank-copies:v1:*': { home: 'game', why: "a game's reminder bank copies" },
	'grim-games:game-end-dismissed:v1:*': { home: 'game', why: "a game's dismissed end prompt" },
	'grim-games:game-mode:v4:*': {
		home: 'game',
		why: 'the game modes a game started with'
	},
	'grim-games:game-settings:v1:*': { home: 'game', why: "a game's table settings" },
	'grim-games:game-start:v1:*': { home: 'game', why: 'when a game started' },
	'grim-games:mode-deal:v1:*': { home: 'game', why: "a game mode's deal in progress" },
	'grim-games:mode-extras:v1:*': { home: 'game', why: "a game mode's extras" },
	'grim-games:mode-in-play:v1:*': { home: 'game', why: "a game mode's state in play" },
	'grim-games:night:v1:*': { home: 'game', why: "a game's night progress" },
	'grim-games:night-starts:v1:*': { home: 'game', why: "a game's night start times" },
	'grim-games:reminder-copies:v1:*': { home: 'game', why: "a game's reminder copies" },
	'grim-games:reminder-spots:v1:*': { home: 'game', why: "a game's reminder places" },
	'grim-games:seat-layout:v1:*': { home: 'game', why: "a game's seat layout" },
	'grim-games:specters-ability:v1:*': { home: 'game', why: "a game's Specters state" },
	'grim-games:upside-down:v1:': { home: 'game', why: "a game's upside-down tokens" },
	'grim-games:play:counted:*': { home: 'game', why: "a player's counted reminders in a game" },
	'grim-games:play:guesses:*': { home: 'game', why: "a player's guesses in a game" },
	'grim-games:play:reminders:*': { home: 'game', why: "a player's reminders in a game" },
	'grim-games:play:seat-notes:*': { home: 'game', why: "a player's seat notes in a game" },
	'grim-games:play:self:*': { home: 'game', why: "a player's own seat in a game" },
	'grim-games:play:tokens:*': { home: 'game', why: "a player's tokens in a game" },
	'grim-games:play:town:*': { home: 'game', why: "a player's town in a game" },

	// ---- This device only ----
	'grim-games-': { home: 'device', why: 'the prefix of the offline copies of the app' },
	'grim-games-runtime-v1': { home: 'device', why: 'files cached for offline use' },
	'grim-games-sync': { home: 'device', why: "sync's own outbox and copies" },
	'grim-games-scratch': { home: 'device', why: 'the scratch pad, kept on the device' },
	'grim-games-offline-room': { home: 'device', why: 'a room script cached for offline use' },
	'grim-games-offline-script': { home: 'device', why: 'a script cached for offline use' },
	'grim-games-room-host': { home: 'device', why: 'the room this device hosts' },
	'grim-games-room-host:lab': { home: 'device', why: 'the Character Lab room this device hosts' },
	'grim-games-room-last': { home: 'device', why: 'the room this device last joined' },
	'grim-games-room-name': { home: 'device', why: 'the name this device joins rooms with' },
	'grim-games-room-player': { home: 'device', why: "this device's player key in a room" },
	'grim-games-room-table': { home: 'device', why: "this device's table in a room" },
	'grim-games-room-town': { home: 'device', why: "this device's Public Town" },
	'grim-games.bloodstar-scripts': { home: 'device', why: 'a cache of an online script list' },
	'grim-games.collection-carousel': { home: 'device', why: 'a cache of an online list' },
	'grim-games.homebrew-scripts': { home: 'device', why: 'a cache of an online script list' },
	'grim-games.share-codes': { home: 'device', why: 'share codes this device made or read' },
	'grim-games:*-players:v1': { home: 'device', why: 'a shared election being played' },
	'grim-games:*-shared:v1': { home: 'device', why: 'a shared election being played' },
	'grim-games:achievement-sets:v1': {
		home: 'device',
		why: 'achievement sets added to the Library from the Workshop or a file'
	},
	'grim-games:achievements-shown:v1': {
		home: 'device',
		why: 'which earned achievements this device shows on the profile'
	},
	'grim-games:alignment-draw:v1': { home: 'device', why: 'an alignment draw in progress' },
	'grim-games:call-devices:v1': { home: 'device', why: "this device's microphone and camera" },
	'grim-games:call-settings:v1': { home: 'device', why: "this device's call choices" },
	'grim-games:kept-transcripts:v1': {
		home: 'device',
		why: 'transcript lines this device heard, kept after a game only when the Storyteller chose'
	},
	'grim-games:character-art:v1': {
		home: 'device',
		why: 'the art pack this device shows (Trevor, 2026-12-17: per device)'
	},
	'grim-games:character-lab:v1': { home: 'device', why: "an admin's Character Lab bench" },
	'grim-games:checked-characters:v1': { home: 'device', why: 'a setup in progress' },
	'grim-games:laurels:v1': {
		home: 'device',
		why: 'laurels added to the Library from the Workshop or a file'
	},
	'grim-games:setup-selection': { home: 'device', why: 'a setup in progress' },
	'grim-games:cheese-thief-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:cheese-thief-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:fake-artist-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:election-play-on:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:favourite-games:v1': { home: 'device', why: 'games starred on this device' },
	'grim-games:fake-artist-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:table-records:v1': {
		home: 'device',
		why: 'records of word, table and election games ended here, for History'
	},
	'grim-games:imposter-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:imposter-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:insider-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:insider-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:one-night-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:one-night-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:spyfall-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:room-needs:answered': {
		home: 'device',
		why: "this tab's answers about a room's Workshop items, for the session"
	},
	'grim-games:spyfall-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:undercover-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:two-rooms-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:*-played-on:v1': {
		home: 'device',
		why: 'how each game was last played on this device'
	},
	'grim-games:undercover-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:werewords-game:v1': { home: 'device', why: 'a game being played' },
	'grim-games:werewords-setup:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:connectors:library:v1': {
		home: 'device',
		why: 'connectors added from the Workshop, on this device until Workshop items sync'
	},
	'grim-games:collapsed:': { home: 'device', why: 'sections folded on this screen' },
	'grim-games:collapsed-group:': { home: 'device', why: 'sections folded on this screen' },
	'grim-games:draw-lock:': { home: 'device', why: "this device's draw PIN" },
	'grim-games:draw-locked-game': { home: 'device', why: 'the game locked on this device' },
	'grim-games:error-log:v1': { home: 'device', why: "this device's error log" },
	'grim-games:first-sign-in': { home: 'device', why: "sync's own bookkeeping" },
	'grim-games:join-tab': { home: 'device', why: 'the tab last open on Join game' },
	'grim-games:last-game-hidden': { home: 'device', why: "Home's last game card, hidden here" },
	'grim-games:library-closed-folders': { home: 'device', why: 'folders folded on this screen' },
	'grim-games:library-collections-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-collections-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:game-files-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:game-files-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-labels-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-labels-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-preview': { home: 'device', why: "the Library's preview on this screen" },
	'grim-games:mode-inspect-changed-only': { home: 'device', why: 'a view choice on this screen' },
	'grim-games:nav-collapsed': { home: 'device', why: 'the sidebar folded on this screen' },
	'grim-games:new-game-draft:v1': { home: 'device', why: 'a New game being filled in' },
	'grim-games:next-game:v1': { home: 'device', why: 'the next game being set up here' },
	'grim-games:pending-friend': { home: 'device', why: 'a friend code opened before sign-in' },
	'grim-games:play:player-count': { home: 'device', why: 'a view choice on this screen' },
	'grim-games:play:towns': { home: 'device', why: "this device's local towns" },
	'grim-games:profile-scripts-imported': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:profile-scripts-seen': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:push-uses': { home: 'device', why: "this device's push subscription" },
	'grim-games:report-outbox': { home: 'device', why: 'reports waiting to be sent' },
	'grim-games:room-recent': { home: 'device', why: 'rooms this device joined' },
	'grim-games:recordings:v1': {
		home: 'device',
		why: 'listen keys for call recordings heard on this device (test builds)'
	},
	'grim-games:scratch-pad-shape': { home: 'device', why: 'the scratch pad on this screen' },
	'grim-games:scratch-sizes': { home: 'device', why: 'the scratch pad on this screen' },
	'grim-games:scripts:quick-play': { home: 'device', why: 'the script last played here' },
	'grim-games:scripts:source': { home: 'device', why: "Search's source on this screen" },
	'grim-games:scripts:sources': { home: 'device', why: "Search's sources on this screen" },
	'grim-games:search:kind:v1': { home: 'device', why: "Search's kind on this screen" },
	'grim-games:info-tokens:game:v1': { home: 'device', why: "Info tokens' game on this screen" },
	'grim-games:settings-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games-sounds': {
		home: 'device',
		why: 'sound packs, recordings inside; not synced yet (too large for a settings doc)'
	},
	'grim-games:table-plays:v1': {
		home: 'device',
		why: 'games without a board still going on this device'
	},
	'grim-games:showcase:v1': { home: 'device', why: "the Features page's demo game" },
	'grim-games:stale-build-reload': { home: 'device', why: "the app's update bookkeeping" },
	'grim-games:sync-kinds:v1': { home: 'device', why: 'what this device syncs' },
	'grim-games:table-hidden:': { home: 'device', why: 'table columns on this screen' },
	'grim-games:table-widths:': { home: 'device', why: 'table columns on this screen' },
	'grim-games:test-room:v2': { home: 'device', why: "an admin's test room" },
	'grim-games:item-tests:v1': {
		home: 'device',
		why: "own games' and modes' tests (M100), until they publish with their item on the Workshop"
	},
	'grim-games:update-checked': { home: 'device', why: "the app's update bookkeeping" }
};

/**
 * Things people make that should follow the account and don't yet, each with the step of
 * the sync-everything plan that syncs it. It
 * only shrinks: a new key goes in `STORED_KEYS`, never here.
 */
export const SYNC_TODO: Record<string, string> = {
	'grim-games:campaigns:v1': 'saved games',
	'grim-games:town-groups:v1': 'saved games',
	'grim-games:characters': 'characters and tokens',
	'grim-games:info-tokens': 'characters and tokens',
	'grim-games:info-token-sets:v1': 'characters and tokens',
	'grim-games:ended-games:v1': 'history',
	'grim-games:game-results:v1': 'history',
	'grim-games:player-names:v1': 'history',
	'grim-games:room-map:v2': 'history',
	'grim-games:recap-shares:v1': 'history',
	'grim-games:player-settings:v1': 'profile',
	'grim-games:storyteller-sounds:v1': 'profile',
	'grim-games:locale:v1': 'profile',
	'grim-games:workshop:downloads:v1': 'workshop',
	'grim-games:workshop:published:v1': 'workshop',
	'grim-games:mode-builder:v1': 'drafts',
	'grim-games:script-builder': 'drafts',
	'grim-games:character-builder': 'drafts',
	'grim-games': 'saved games',
	'grim-games-player': 'notes',
	'grim-games-art': 'images',
	'grim-games-backgrounds': 'images',
	'grim-games:backgrounds:library:v1': 'images',
	'grim-games:player-picture:v1': 'images',
	'grim-games:player-picture-crop:v1': 'images',
	'grim-games:player-picture-original:v1': 'images',
	'grim-games:qr-picture:v1': 'images'
};
