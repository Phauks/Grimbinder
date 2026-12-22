/**
 * The Profile and the other choices that are about the person rather than the screen follow the
 * signed-in account (Trevor, 2026-12-18: "account sync should sync everything"): tag-line,
 * details, character token, laurel and shown achievements, the sheets' look and print settings,
 * language, starred games, whether the Storyteller's sounds play, and the room map a new game
 * starts in. The first device to sign in fills the account; later ones take what it holds. Loaded
 * once someone is signed in (account/start.ts).
 */
import {
	parseStorytellerSounds,
	type StorytellerSoundsAnswer
} from '#lib/core/sound/soundboard.ts';
import { store, syncedStores } from '#lib/features/account/sync/synced-stores.svelte.ts';
import {
	achievementSets,
	parseShown,
	SHOWN_KEY,
	type ShownId
} from '#lib/features/achievements/achievement-sets.svelte.ts';
import { ROOM_MAP_KEY, roomMaps } from '#lib/features/board/device-notes.ts';
import {
	FAVOURITE_GAMES_KEY,
	favouriteGames,
	parseFavourites
} from '#lib/features/modes/favourite-games.svelte.ts';
import {
	STORYTELLER_SOUNDS_KEY,
	storytellerSounds
} from '#lib/features/sound/storyteller-sounds.svelte.ts';
import { LOCALE_KEY, locale } from '#lib/i18n/locale.svelte.ts';
import { isLocaleId, type LocaleId } from '#lib/i18n/locales.ts';
import { isEmptyMap, parseRoomMap, type RoomMap } from '#lib/ui/seating/room-map.ts';
import {
	parsePlayerSettings,
	PLAYER_SETTINGS_KEY,
	playerSettings,
	SHARED_DEFAULTS,
	sharedPlayerSettings,
	type SharedPlayerSettings
} from './player-settings.svelte.ts';

/** A value as a store's items: itself, or none when it is unset or nothing was chosen. */
const some = <T>(value: T | undefined, unset = false): T[] =>
	value === undefined || unset ? [] : [value];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const profileSync = syncedStores({
	kind: 'profile',
	linkedKey: 'grim-games:profile-linked',
	setAsideKey: 'grim-games:profile-before-sync',
	stores: {
		player: store<SharedPlayerSettings>({
			key: PLAYER_SETTINGS_KEY,
			read() {
				const shared = sharedPlayerSettings(playerSettings.current);
				return some(shared, same(shared, SHARED_DEFAULTS));
			},
			fromBody: (raw) => sharedPlayerSettings(parsePlayerSettings(raw)),
			show: ([shared]) => playerSettings.update(shared ?? SHARED_DEFAULTS)
		}),
		achievements: store<ShownId[]>({
			key: SHOWN_KEY,
			read: () => some(achievementSets.shown, achievementSets.shown.length === 0),
			fromBody: parseShown,
			show: ([shown]) => achievementSets.showOnProfile(shown ?? [])
		}),
		language: store<LocaleId>({
			key: LOCALE_KEY,
			read: () => (locale.choice === 'device' ? [] : [locale.choice]),
			fromBody: (raw) => (isLocaleId(raw) ? raw : undefined),
			show: ([choice]) => void locale.set(choice ?? 'device')
		}),
		favourites: store<string[]>({
			key: FAVOURITE_GAMES_KEY,
			read: () => some([...favouriteGames.list], favouriteGames.list.length === 0),
			fromBody: parseFavourites,
			show: ([games]) => favouriteGames.show(games ?? [])
		}),
		sounds: store<StorytellerSoundsAnswer>({
			key: STORYTELLER_SOUNDS_KEY,
			read: () => some(storytellerSounds.answer),
			fromBody: (raw) => (typeof raw === 'string' ? parseStorytellerSounds(raw) : undefined),
			show: ([answer]) => storytellerSounds.show(answer)
		}),
		room: store<RoomMap>({
			key: ROOM_MAP_KEY,
			read: () => some(roomMaps.read()),
			fromBody(raw) {
				const map = parseRoomMap(raw);
				return isEmptyMap(map) ? undefined : map;
			},
			show: ([map]) => roomMaps.show(map)
		})
	}
});
