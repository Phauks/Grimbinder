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
	/** Part of one saved game: a Storyteller's travels with the game (kind game). */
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
	'grim-games': { home: 'synced', why: 'saved games (kind game)' },
	'grim-games:ended-games:v1': { home: 'synced', why: 'how each game ended (kind game)' },
	'grim-games:game-results:v1': { home: 'synced', why: 'results shared with a room (kind game)' },
	'grim-games:recap-shares:v1': { home: 'synced', why: 'recaps shared (kind game)' },
	'grim-games:campaigns:v1': { home: 'synced', why: 'campaigns (kind record)' },
	'grim-games:town-groups:v1': { home: 'synced', why: 'games played as towns (kind record)' },
	'grim-games:table-records:v1': {
		home: 'synced',
		why: 'records of games without a board, for History (kind record)'
	},
	'grim-games:played-games:v1': {
		home: 'synced',
		why: 'games someone joined as a player, for History (kind record)'
	},
	'grim-games:characters': { home: 'synced', why: 'characters made (kind library-item)' },
	'grim-games:info-tokens': { home: 'synced', why: 'info tokens made (kind library-item)' },
	'grim-games:info-token-sets:v1': { home: 'synced', why: 'card sets (kind library-item)' },
	'grim-games:data-packs:v1': {
		home: 'synced',
		why: 'data packs made or added (kind library-item)'
	},
	'grim-games:achievement-sets:v1': {
		home: 'synced',
		why: 'achievement sets added (kind library-item)'
	},
	'grim-games:bundles:v1': {
		home: 'synced',
		why: 'collections of Workshop items, own and subscribed (kind library-item)'
	},
	'grim-games:themes:library:v1': {
		home: 'synced',
		why: 'themes saved or added (kind library-item)'
	},
	'grim-games:laurels:v1': { home: 'synced', why: 'laurels added (kind library-item)' },
	'grim-games:laurel-motions:v1': {
		home: 'synced',
		why: 'laurel motions added (kind library-item)'
	},
	'grim-games-art': { home: 'synced', why: 'art packs (kind media)' },
	'grim-games-clocks': { home: 'synced', why: 'nomination clocks (kind media)' },
	'grim-games-table-links': {
		home: 'device',
		why: 'where the pictures of the table that is out were copied from, for this host alone'
	},
	'grim-games-tables': { home: 'synced', why: 'tables to open in a room (kind media)' },
	'grim-games-table-pictures': {
		home: 'synced',
		why: 'pictures on tables made here (kind media)'
	},
	'grim-games-dice-sets': { home: 'synced', why: 'dice sets (kind media)' },
	'grim-games-own-dice': { home: 'synced', why: 'pictures on your own dice (kind media)' },
	'grim-games-library-backgrounds': { home: 'synced', why: 'backgrounds added (kind media)' },
	'grim-games-sounds': { home: 'synced', why: 'sound packs (kind media)' },
	'grim-games-backgrounds': {
		home: 'synced',
		why: "each game's background and the picture behind every game (kind media)"
	},
	'grim-games:player-picture:v1': { home: 'synced', why: "the player's picture (kind media)" },
	'grim-games:player-picture-crop:v1': { home: 'synced', why: 'its crop (kind media)' },
	'grim-games:player-picture-original:v1': {
		home: 'synced',
		why: 'the whole picture it was cut from (kind media)'
	},
	'grim-games:rooms:v1': { home: 'synced', why: 'rooms built, for the room map (library-item)' },
	'grim-games:qr-picture:v1': { home: 'synced', why: 'the picture in QR codes (kind media)' },
	'grim-games:connectors:library:v1': {
		home: 'synced',
		why: 'connectors added (kind library-item)'
	},
	'grim-games:converters:library:v1': {
		home: 'synced',
		why: 'converters added (kind library-item)'
	},
	'grim-games:workshop:languages:v1': {
		home: 'synced',
		why: 'Library items’ words in other languages (kind library-item)'
	},
	'grim-games:item-tests:v1': {
		home: 'synced',
		why: "own games' and modes' tests (M100), sent with their file (kind game-file)"
	},
	'grim-games:workshop:downloads:v1': {
		home: 'synced',
		why: 'which Library items came from the Workshop (kind library-item)'
	},
	'grim-games:workshop:started-from:v1': {
		home: 'synced',
		why: 'which version each own item was last published as (kind library-item)'
	},
	'grim-games:workshop:codes:v1': {
		home: 'synced',
		why: 'the beta codes entered for Workshop items (kind library-item)'
	},
	'grim-games:workshop:published:v1': {
		home: 'synced',
		why: 'which Library items went to the Workshop (kind library-item)'
	},
	'grim-games:player-settings:v1': {
		home: 'synced',
		why: 'the Profile and print settings, all but what each screen shows (kind profile)'
	},
	'grim-games:achievements-shown:v1': {
		home: 'synced',
		why: 'earned achievements shown on the Profile (kind profile)'
	},
	'grim-games:achievements-revealed:v1': {
		home: 'synced',
		why: 'hidden achievements this person chose to see (kind profile)'
	},
	'grim-games:storyteller-sounds:v1': {
		home: 'synced',
		why: "whether the Storyteller's sounds play (kind profile)"
	},
	'grim-games:locale:v1': { home: 'synced', why: 'the language (kind profile)' },
	'grim-games:favourite-games:v1': { home: 'synced', why: 'starred games (kind profile)' },
	'grim-games-player': { home: 'synced', why: "a player's notes (kind notes)" },

	// ---- One saved game's own state ----
	'grim-games:**': {
		home: 'game',
		why: "each of the parts below, by its game's id (game-docs.ts)"
	},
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
	'grim-games:game-room:v1:*': { home: 'game', why: 'the room a game started in' },
	'grim-games:slow-room:v1:*': { home: 'game', why: "a slow game's own room" },
	'grim-games:specters-ability:v1:*': { home: 'game', why: "a game's Specters state" },
	'grim-games:spectator-guesses:v1:*': { home: 'game', why: 'what spectators of a game guessed' },
	'grim-games:upside-down:v1:': { home: 'game', why: "a game's upside-down tokens" },
	'grim-games:play:counted:*': { home: 'game', why: "a player's counted reminders in a game" },
	'grim-games:play:guesses:*': { home: 'game', why: "a player's guesses in a game" },
	'grim-games:play:reminders:*': { home: 'game', why: "a player's reminders in a game" },
	'grim-games:play:seat-notes:*': { home: 'game', why: "a player's seat notes in a game" },
	'grim-games:play:self:*': { home: 'game', why: "a player's own seat in a game" },
	'grim-games:play:tokens:*': { home: 'game', why: "a player's tokens in a game" },
	'grim-games:play:town:*': { home: 'game', why: "a player's town in a game" },

	// ---- This device only ----
	'grim-games:ready-made-colour:v1': {
		home: 'device',
		why: 'the colour last chosen among the ready-made pictures; the picture itself is synced'
	},
	'grim-games-': { home: 'device', why: 'the prefix of the offline copies of the app' },
	'grim-games-runtime-v1': { home: 'device', why: 'files cached for offline use' },
	'grim-games-sync': { home: 'device', why: "sync's own outbox and copies" },
	'grim-games:shaders-stopped:v1': {
		home: 'device',
		why: 'the shaders in backgrounds that stopped this device from drawing'
	},
	'grim-games-background-builder': {
		home: 'device',
		why: 'the background being made, until it is saved in the Library'
	},
	'grim-games-table-maker': {
		home: 'device',
		why: 'the table being made, until it is saved to the Library'
	},
	'grim-games:table-maker:v1': {
		home: 'device',
		why: 'whether the Game designer has a table on it'
	},
	'grim-games-tabletop-folder': {
		home: 'device',
		why: "which folder Tabletop Simulator's games are in, which only this browser may open"
	},
	'grim-games-laurel-builder': {
		home: 'device',
		why: 'the laurel being made, until it is saved in the Library'
	},
	'grim-games-table-scripts': {
		home: 'device',
		why: "an imported table's own scripts, which never leave the device that runs its room"
	},
	'grim-games:shared-draft:v1': {
		home: 'device',
		why: "changes to a draft edited with others that haven't gone up yet"
	},
	'grim-games-scratch': { home: 'device', why: 'the scratch pad, kept on the device' },
	'grim-games-offline-room': { home: 'device', why: 'a room script cached for offline use' },
	'grim-games-offline-script': { home: 'device', why: 'a script cached for offline use' },
	'grim-games-played': {
		home: 'device',
		why: 'the story of each game joined here, too big to send'
	},
	'grim-games-room-host': { home: 'device', why: 'the room this device hosts' },
	'grim-games-room-host:lab': { home: 'device', why: 'the Character Lab room this device hosts' },
	'grim-games-room-last': { home: 'device', why: 'the room this device last joined' },
	'grim-games-room-name': { home: 'device', why: 'the name this device joins rooms with' },
	'grim-games-room-player': { home: 'device', why: "this device's player key in a room" },
	'grim-games-room-table': { home: 'device', why: "this device's table in a room" },
	'grim-games-room-town': { home: 'device', why: "this device's Public Town" },
	'grim-games.share-codes': { home: 'device', why: 'share codes this device made or read' },
	'grim-games:*-players:v1': { home: 'device', why: 'a shared election being played' },
	'grim-games:*-shared:v1': { home: 'device', why: 'a shared election being played' },
	'grim-games:first-open-later': {
		home: 'device',
		why: 'that question put off until the app opens next, after a game came in from the browser'
	},
	'grim-games:first-open': {
		home: 'device',
		why: 'our own app asked here whether to sign in or go on as a guest'
	},
	'grim-games:terms-accepted:v1': {
		home: 'device',
		why: 'which Terms and privacy policy someone without an account accepted here'
	},
	'grim-games:age-said:v1': {
		home: 'device',
		why: 'the age someone without an account said they are at least'
	},
	'grim-games:alignment-draw:v1': { home: 'device', why: 'an alignment draw in progress' },
	'grim-games:rulebook-wide': { home: 'device', why: 'a rulebook beside a game, kept narrow' },
	'grim-games:panels:*': { home: 'device', why: 'where the panels beside a board are' },
	'grim-games:call-devices:v1': { home: 'device', why: "this device's microphone and camera" },
	'grim-games:voice-channels-told:v1': {
		home: 'device',
		why: 'whether it said who sees you in a voice channel'
	},
	'grim-games:channel-game-told:v1': {
		home: 'device',
		why: 'whether it said who sees a game started from a voice channel'
	},
	'grim-games:stand-in-told:v1': {
		home: 'device',
		why: 'whether it said that players can choose someone to run the game'
	},
	'grim-games:item-call-told:v1': {
		home: 'device',
		why: "whether it said who sees you in a Workshop item's call"
	},
	'grim-games:call-setup-closed:v1': {
		home: 'device',
		why: 'the room whose call this device stays out of for now'
	},
	'grim-games-host': {
		home: 'device',
		why: 'no key: how a link starts that opens the program carrying a call'
	},
	'grim-games:call-offer:v1': {
		home: 'device',
		why: 'the room this computer was offered to for its call, and its key there'
	},
	'grim-games:call-on-host:v4': {
		home: 'device',
		why: "whose computers may carry this device's call in a room"
	},
	'grim-games:moved-from': {
		home: 'device',
		why: 'the page this tab left a game on, for the session'
	},
	'grim-games:moved-rooms:v1': {
		home: 'device',
		why: 'rooms this device went on with in our own app or the browser, to come back from'
	},
	'grim-games:own-app:v1': {
		home: 'device',
		why: 'that this computer downloaded our own app, so a room offers to open in it'
	},
	'grim-games:app-calls:v1': {
		home: 'device',
		why: 'that the app this computer downloaded can run the call of a game in this browser'
	},
	'grim-games:call-program:v1': {
		home: 'device',
		why: 'that this computer downloaded the program that carried calls before our own app did'
	},
	'grim-games:call-settings:v1': { home: 'device', why: "this device's call choices" },
	'grim-games:call-volumes:v1': {
		home: 'device',
		why: 'how loud each person is on this device, by their id in one room'
	},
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
	'grim-games:kept-choices:v1': { home: 'device', why: 'a setup in progress' },
	'grim-games:setup-selection': { home: 'device', why: 'a setup in progress' },
	'grim-games:election-play-on:v1': { home: 'device', why: 'last options on this device' },
	'grim-games:room-needs:answered': {
		home: 'device',
		why: "this tab's answers about a room's Workshop items, for the session"
	},
	'grim-games:builds:v1': {
		home: 'device',
		why: 'the build this device runs and the one before, for what the Changelog marks New'
	},
	'grim-games:launched': {
		home: 'device',
		why: 'this tab has opened the app (so a reload is not a launch), and when it was last left'
	},
	'grim-games:news-any': {
		home: 'device',
		why: 'whether News has a post, for its row in the menu'
	},
	'grim-games:news-seen': { home: 'device', why: 'when News was last opened, for its count' },
	'grim-games:maintenance-seen': {
		home: 'device',
		why: 'the messages about maintenance this tab has been shown'
	},
	'grim-games:room-setup:v1': { home: 'device', why: 'where the Room was last, on this device' },
	'grim-games:*-game:v1': {
		home: 'device',
		why: 'a game played on its own screen being played (TableStore, by game id)'
	},
	'grim-games:*-setup:v1': {
		home: 'device',
		why: 'last options on this device for a game played on its own screen'
	},
	'grim-games:*-played-on:v1': {
		home: 'device',
		why: 'how each game was last played on this device'
	},
	'grim-games:workshop:contents:v1': {
		home: 'device',
		why: "how a collection's items show on this screen"
	},
	'grim-games:slots:v1': {
		home: 'device',
		why: 'which account is in use here, and whose things have the plain names (storage-slot)'
	},
	'grim-games:collapsed:': { home: 'device', why: 'sections folded on this screen' },
	'grim-games:collapsed-group:': { home: 'device', why: 'sections folded on this screen' },
	'grim-games:folded-headings:v1': {
		home: 'device',
		why: "headings folded in a group's channels on this screen"
	},
	'grim-games:day-nominations:v1': {
		home: 'device',
		why: 'the day this device opened nominations'
	},
	'grim-games:day-timer:v1': { home: 'device', why: 'the day timer being run on this device' },
	'grim-games:day-town:v1': { home: 'device', why: 'the day this device called Back to town' },
	'grim-games:draw-lock:': { home: 'device', why: "this device's draw PIN" },
	'grim-games:draw-locked-game': { home: 'device', why: 'the game locked on this device' },
	'grim-games:error-log:v1': { home: 'device', why: "this device's error log" },
	'grim-games:counts-off:v1': {
		home: 'device',
		why: 'the anonymous counts turned off here'
	},
	'grim-games:surveys-off:v1': { home: 'device', why: 'the surveys turned off here' },
	'grim-games:surveys:v1': {
		home: 'device',
		why: 'the surveys this device showed, and when it did what one can follow'
	},
	'grim-games:games-changed:v1': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:games-sync:v1': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:records-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:records-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:player-names:v1': { home: 'device', why: 'a list older builds kept, removed' },
	'grim-games:first-sign-in': { home: 'device', why: "sync's own bookkeeping" },
	'grim-games:admin-here': {
		home: 'device',
		why: 'an admin was signed in here last, so admin pages show their layout while they ask'
	},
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
	'grim-games:feedback-words': {
		home: 'device',
		why: 'feedback being written, kept until it is sent'
	},
	'grim-games:forum-words': {
		home: 'device',
		why: 'forum posts and replies being written, kept until they are sent'
	},
	'grim-games:forum-seen': {
		home: 'device',
		why: 'replies each opened forum post had, for the marks of new ones; no server is told what is read'
	},
	'grim-games:report-outbox': { home: 'device', why: 'reports waiting to be sent' },
	'grim-games:room-recent': { home: 'device', why: 'rooms this device joined' },
	'grim-games:followers-asked': {
		home: 'device',
		why: 'the game this device was asked in whether spectators may follow its player'
	},
	'grim-games:room-blocks:v1': {
		home: 'device',
		why: 'people blocked in rooms this device joined, who have no account to block'
	},
	'grim-games:chat-read:v1': {
		home: 'device',
		why: 'how far this device read the chats of slow games it is in'
	},
	'grim-games:room-rules:v1': {
		home: 'device',
		why: 'rules accepted for rooms this device joined'
	},
	'grim-games:rate-asked': { home: 'device', why: 'the game this device was asked to rate' },
	'grim-games:recordings:v1': {
		home: 'device',
		why: 'listen keys for call recordings heard on this device (test builds)'
	},
	'grim-games:stream-link:v1': {
		home: 'device',
		why: 'the private link of the stream this device started (test builds)'
	},
	'grim-games:twitch:v1': {
		home: 'device',
		why: 'the keys to the streamer’s Twitch account; the viewer panel sends our server one, which keeps none'
	},
	'grim-games:twitch-prediction:v1': {
		home: 'device',
		why: 'the prediction this device runs on Twitch, to settle when the game ends'
	},
	'grim-games:twitch-sign-in:v1': { home: 'device', why: 'coming back from Twitch’s sign-in' },
	'grim-games:scratch-pad-shape': { home: 'device', why: 'the scratch pad on this screen' },
	'grim-games:scratch-sizes': { home: 'device', why: 'the scratch pad on this screen' },
	'grim-games:scripts:quick-play': { home: 'device', why: 'the script last played here' },
	'grim-games:scripts:sources': { home: 'device', why: "Search's sources on this screen" },
	'grim-games:helper-model:v1': { home: 'device', why: 'who writes for the Helper' },
	'grim-games:info-tokens:game:v1': { home: 'device', why: "Info tokens' game on this screen" },
	'grim-games:settings-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:table-plays:v1': {
		home: 'device',
		why: 'games without a board still going on this device'
	},
	'grim-games:ruling-asked:v1': {
		home: 'device',
		why: 'the game the open question about a ruling was asked from, for its note'
	},
	'grim-games:not-new:v1': { home: 'device', why: 'whether Home still offers the tour' },
	'grim-games:ruling-invited:v1': {
		home: 'device',
		why: 'the games whose Storyteller was asked here to take rulings questions'
	},
	'grim-games:showcase:v1': { home: 'device', why: "the Features page's demo game" },
	'grim-games:stale-build-reload': { home: 'device', why: "the app's update bookkeeping" },
	'grim-games:sync-kinds:v1': { home: 'device', why: 'what this device syncs' },
	'grim-games:table-hidden:': { home: 'device', why: 'table columns on this screen' },
	'grim-games:table-widths:': { home: 'device', why: 'table columns on this screen' },
	'grim-games:mode-builder:v1': {
		home: 'device',
		why: 'a game being built: one draft on two devices would overwrite itself'
	},
	'grim-games:table-import:v1': {
		home: 'device',
		why: 'a Tabletop Simulator table being sorted into a game, as above'
	},
	'grim-games:script-builder': { home: 'device', why: 'a script being built, as above' },
	'grim-games:character-builder': { home: 'device', why: 'a character being built, as above' },
	'grim-games:list-sync:v1:*': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-items-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:library-items-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:profile-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:profile-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:notes-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:media-before-sync': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:media-index:v1': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:media-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:media-unread:v1': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:notes-linked': { home: 'device', why: "sync's bookkeeping" },
	'grim-games:update-checked': { home: 'device', why: "the app's update bookkeeping" }
};
