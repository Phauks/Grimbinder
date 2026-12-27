/**
 * What the Library holds besides scripts, games and folders follows the signed-in account
 * (Trevor, 2026-12-18: "account sync should sync everything"): own characters, info tokens, rooms,
 * achievements sets, laurels, themes, data packs, collections of Workshop items, connectors and converters, and which items came from or
 * went to the Workshop. One kind, `library-item`, with one switch in Settings, Data. Loaded once
 * someone is signed in (account/start.ts).
 */
import { achievementSetFile, readAchievementSet } from '#lib/core/achievements/index.ts';
import { cardFile } from '#lib/core/data/info-token-cards.ts';
import { readInfoTokenSet, type InfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import { dataPacks, DATA_PACKS_KEY } from '#lib/features/word-games/data-packs.svelte.ts';
import { readThemeFile } from '#lib/core/themes/theme-file.ts';
import {
	readItemLanguages,
	type ItemLanguages
} from '#lib/core/workshop/languages/item-languages.ts';
import { readBetaCode } from '#lib/core/workshop/workshop-share.ts';
import { laurelFile, motionFile, readLaurelFile, readMotionFile } from '#lib/core/frames/index.ts';
import { store, syncedStores } from '#lib/features/account/sync/synced-stores.svelte.ts';
import { achievementSets, SETS_KEY } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { ROOMS_KEY, rooms } from '#lib/features/board/device-notes.ts';
import {
	parseSavedCharacters,
	SAVED_CHARACTERS_VERSION,
	type SavedCharacter
} from '#lib/features/character-builder/saved-characters.ts';
import {
	SAVED_CHARACTERS_KEY,
	savedCharacters
} from '#lib/features/character-builder/stores.svelte.ts';
import {
	customInfoTokens,
	INFO_TOKENS_KEY
} from '#lib/features/info-tokens/custom-tokens.svelte.ts';
import {
	parseStoredInfoTokens,
	type CustomInfoToken
} from '#lib/features/info-tokens/custom-tokens.ts';
import { CARD_SETS_KEY, infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
import { LAURELS_KEY, libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import { libraryMotions, MOTIONS_KEY } from '#lib/features/laurels/library-motions.svelte.ts';
import {
	CONNECTORS_KEY,
	libraryConnectors,
	parseConnector,
	type LibraryConnector
} from '#lib/features/scripts/library-connectors.svelte.ts';
import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
import {
	CONVERTERS_KEY,
	libraryConverters,
	parseConverter
} from '#lib/features/converters/library-converters.svelte.ts';
import {
	bundles,
	BUNDLES_KEY,
	parseBundle,
	type Bundle
} from '#lib/features/workshop/bundles.svelte.ts';
import {
	betaCodes,
	CODES_KEY,
	downloads,
	DOWNLOADS_KEY,
	itemLanguages,
	LANGUAGES_KEY,
	published,
	PUBLISHED_KEY,
	STARTED_FROM_KEY,
	startedFrom,
	type Downloaded
} from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { parseRooms, type Room } from '#lib/ui/seating/rooms.ts';
import { libraryThemes, THEMES_KEY } from '#lib/ui/themes/library-themes.svelte.ts';

type Entry<T> = readonly [id: string, value: T];

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** A synced `[id, value]` pair whose value reads. */
function entry<T>(raw: unknown, read: (value: unknown) => T | undefined): Entry<T> | undefined {
	if (!Array.isArray(raw) || typeof raw[0] !== 'string') return undefined;
	const value = read(raw[1]);
	return value === undefined ? undefined : [raw[0], value];
}

export const libraryItemsSync = syncedStores({
	kind: 'library-item',
	linkedKey: 'grim-games:library-items-linked',
	setAsideKey: 'grim-games:library-items-before-sync',
	stores: {
		character: store<SavedCharacter>({
			key: SAVED_CHARACTERS_KEY,
			asked: true,
			id: (c) => c.savedId,
			read: () => savedCharacters.list,
			toBody: (c) => ({ version: SAVED_CHARACTERS_VERSION, characters: [c] }),
			fromBody: (raw) => parseSavedCharacters(raw).characters[0],
			show: (list) => savedCharacters.show(list)
		}),
		card: store<CustomInfoToken>({
			key: INFO_TOKENS_KEY,
			asked: true,
			id: (card) => card.id,
			read: () => customInfoTokens.list,
			toBody: (card) => ({ version: 3, custom: [{ ...cardFile(card), game: card.game }] }),
			fromBody: (raw) => parseStoredInfoTokens(raw).custom[0],
			show: (list) => customInfoTokens.show(list)
		}),
		cards: store<{ set: InfoTokenSet; on: boolean }>({
			key: CARD_SETS_KEY,
			asked: true,
			id: ({ set }) => set.id,
			read: () => infoTokenSets.list.map((set) => ({ set, on: infoTokenSets.isOn(set.id) })),
			fromBody(raw) {
				if (!isObject(raw)) return undefined;
				const read = readInfoTokenSet(raw.set);
				return read.ok ? { set: read.set, on: raw.on === true } : undefined;
			},
			show: (list) => infoTokenSets.show(list)
		}),
		achievements: store({
			key: SETS_KEY,
			asked: true,
			id: (set) => set.id,
			read: () => achievementSets.list,
			toBody: achievementSetFile,
			fromBody(raw) {
				const read = readAchievementSet(raw);
				return read.ok ? read.set : undefined;
			},
			show: (list) => achievementSets.show(list)
		}),
		laurel: store({
			key: LAURELS_KEY,
			asked: true,
			id: (laurel) => laurel.id,
			read: () => libraryLaurels.list,
			toBody: laurelFile,
			fromBody(raw) {
				const read = readLaurelFile(raw);
				return read.ok ? read.laurel : undefined;
			},
			show: (list) => libraryLaurels.show(list)
		}),
		motion: store({
			key: MOTIONS_KEY,
			asked: true,
			id: (motion) => motion.id,
			read: () => libraryMotions.list,
			toBody: motionFile,
			fromBody(raw) {
				const read = readMotionFile(raw);
				return read.ok ? read.motion : undefined;
			},
			show: (list) => libraryMotions.show(list)
		}),
		// Settings' choice of one follows the account too (synced-values.ts), so its colours must.
		theme: store({
			key: THEMES_KEY,
			asked: true,
			id: (theme) => theme.id,
			read: () => libraryThemes.list,
			fromBody(raw) {
				const read = readThemeFile(raw);
				return read.ok ? read.theme : undefined;
			},
			show: (list) => libraryThemes.show(list)
		}),
		data: store({
			key: DATA_PACKS_KEY,
			asked: true,
			id: (pack) => pack.id,
			read: () => dataPacks.list,
			fromBody(raw) {
				const read = readDataPack(raw);
				return read.ok ? read.pack : undefined;
			},
			show: (list) => dataPacks.show(list)
		}),
		bundle: store<Bundle>({
			key: BUNDLES_KEY,
			asked: true,
			id: (bundle) => bundle.id,
			read: () => bundles.list,
			fromBody: parseBundle,
			show: (list) => bundles.show(list)
		}),
		connector: store<LibraryConnector>({
			key: CONNECTORS_KEY,
			asked: true,
			id: (connector) => connector.item,
			read: () => libraryConnectors.list,
			fromBody: parseConnector,
			show: (list) => libraryConnectors.show(list)
		}),
		converter: store<ConverterFile>({
			key: CONVERTERS_KEY,
			asked: true,
			id: (converter) => converter.id,
			read: () => libraryConverters.list,
			fromBody: parseConverter,
			show: (list) => libraryConverters.show(list)
		}),
		room: store<Room>({
			key: ROOMS_KEY,
			asked: true,
			id: (room) => room.id,
			read: () => rooms.read().rooms,
			fromBody: (raw) => parseRooms({ rooms: [raw] }).rooms[0],
			show: (list) => rooms.show(list)
		}),
		download: store<Entry<Downloaded>>({
			key: DOWNLOADS_KEY,
			id: ([id]) => id,
			read: () => Object.entries(downloads.all),
			fromBody: (raw) =>
				entry(raw, (item) =>
					isObject(item) &&
					typeof item.kind === 'string' &&
					typeof item.ref === 'string' &&
					Number.isInteger(item.version)
						? (item as unknown as Downloaded)
						: undefined
				),
			show: (list) => downloads.show(Object.fromEntries(list))
		}),
		published: store<Entry<string>>({
			key: PUBLISHED_KEY,
			id: ([item]) => item,
			read: () => Object.entries(published.all),
			fromBody: (raw) => entry(raw, (id) => (typeof id === 'string' ? id : undefined)),
			show: (list) => published.show(Object.fromEntries(list))
		}),
		'started-from': store<Entry<number>>({
			key: STARTED_FROM_KEY,
			id: ([item]) => item,
			read: () => Object.entries(startedFrom.all),
			fromBody: (raw) =>
				entry(raw, (version) => (Number.isSafeInteger(version) ? (version as number) : undefined)),
			show: (list) => startedFrom.show(Object.fromEntries(list))
		}),
		languages: store<Entry<ItemLanguages>>({
			key: LANGUAGES_KEY,
			id: ([item]) => item,
			read: () => Object.entries(itemLanguages.all),
			fromBody: (raw) => entry(raw, readItemLanguages),
			show: (list) => itemLanguages.show(Object.fromEntries(list))
		}),
		// A beta code opens its item on the account's other devices too.
		code: store<Entry<string>>({
			key: CODES_KEY,
			id: ([item]) => item,
			read: () => Object.entries(betaCodes.all),
			fromBody: (raw) => entry(raw, readBetaCode),
			show: (list) => betaCodes.show(Object.fromEntries(list))
		})
	}
});
