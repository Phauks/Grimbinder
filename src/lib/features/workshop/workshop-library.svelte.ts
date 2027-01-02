/**
 * Workshop items in the Library (Trevor, 2026-12-17: "If there are dependencies, allow
 * auto-adding them"): Download puts an item, and what it needs, where its kind lives, and
 * this device remembers which version of which item each is, so an item's page can say
 * "In your Library".
 */
import { readSoundPack } from '#lib/core/sound/sound-pack.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import type { DataPack } from '#lib/core/word-games/data-pack.ts';
import { dataPacks } from '#lib/features/word-games/data-packs.svelte.ts';
import { readAchievementSet } from '#lib/core/achievements/index.ts';
import { readLaurelFile, readMotionFile } from '#lib/core/frames/index.ts';
import { readArtPack } from '#lib/core/art/art-pack.ts';
import type { BackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { loadScript } from '#lib/core/data/script.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { fieldsFromEntry } from '#lib/core/rules/character-builder.ts';
import type { HomebrewEntry } from '#lib/core/rules/setup/script-builder.ts';
import { readItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import type { WorkshopDownload, WorkshopKind } from '#lib/core/workshop/workshop.ts';
import type { InfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
import type { ThemeFile } from '#lib/core/themes/theme-file.ts';
import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
import { libraryConnectors } from '#lib/features/scripts/library-connectors.svelte.ts';
import type { ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import type { DiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import type { ConnectorFile } from '#lib/core/connectors/connector-file.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import {
	achievementsKey,
	artKey,
	backgroundKey,
	bundleKey,
	cardSetKey,
	dataKey,
	characterKey,
	clockKey,
	diceKey,
	collectionKey,
	connectorKey,
	converterKey,
	gameKey,
	laurelKey,
	motionKey,
	modeKey,
	ruleKey,
	soundKey,
	themeKey
} from '#lib/features/library/library-items.ts';
import { libraryKey } from '#lib/features/library/library-labels.ts';
import { savedIdOf, savedRef } from '#lib/features/library/library-collections.ts';
import { characterCollections } from '#lib/features/library/library-collections.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
import { itemTests } from '#lib/features/modes/item-tests.svelte.ts';
import {
	chooseScript,
	currentScript,
	forgetScript,
	recentScripts,
	restoreScripts
} from '#lib/features/scripts/current-script.svelte.ts';
import type { BundleFile } from '#lib/core/workshop/bundle-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { bundles } from './bundles.svelte.ts';
import {
	downloads,
	forgetLanguages,
	itemLanguages,
	leaving,
	published,
	startedFrom,
	type Downloaded
} from './workshop-downloads.svelte.ts';

// A downloaded script is there while the saved scripts hold it, so they are read from storage
// on any page that asks (an item's page, a public game's Needs), not only the Library's.
if (typeof window !== 'undefined') void restoreScripts();

/** Whether what `entry` points at is still on this device. */
function present(entry: Downloaded): boolean {
	return LIBRARY_KINDS[entry.kind].has(entry.ref);
}

/**
 * A downloaded collection: its own characters go into the Library as Character builder
 * characters, then a collection holds them and the official ones. An update changes the
 * collection it replaces (its name and characters), so its folder and tags stay.
 */
function saveCollection(file: unknown, previous: string | undefined): string {
	const { name, characters } = file as { name?: unknown; characters: (string | HomebrewEntry)[] };
	const old = previous === undefined ? undefined : characterCollections.get(previous);
	// Its own characters from the older version, by their id, are saved over, not added again.
	const ownBefore = new Map(
		(old?.characters ?? []).flatMap((ref) => {
			const savedId = savedIdOf(ref);
			const saved = savedId === undefined ? undefined : savedCharacters.get(savedId);
			return saved ? [[saved.entry.id, saved.savedId] as const] : [];
		})
	);
	const refs = characters.map((c) =>
		typeof c === 'string'
			? c
			: savedRef(savedCharacters.save(fieldsFromEntry(c), ownBefore.get(c.id)))
	);
	const title = typeof name === 'string' ? name : '';
	const id = old ? old.id : characterCollections.add(title);
	if (!id) throw new AddError(t('workshop.downloadFailed'));
	if (old) characterCollections.rename(id, title);
	const had = new Set(old?.characters ?? []);
	for (const ref of had) if (!refs.includes(ref)) characterCollections.toggle(id, ref);
	for (const ref of new Set(refs)) if (!had.has(ref)) characterCollections.toggle(id, ref);
	return id;
}

/**
 * A downloaded art pack: kept in the Library, not chosen, so this device's art changes only
 * when its owner picks the pack under Character art.
 */
async function saveArt(file: unknown): Promise<string> {
	// The same reader checkSharedFile uses for an art pack, called directly for its words.
	const read = readArtPack(file);
	if (!read.ok) throw new AddError(t(`art.problem.${read.problem}`, { where: read.where ?? '' }));
	await characterArt.add(read.pack, false);
	return read.pack.id;
}

/**
 * A downloaded info token set: kept in the Library and put in play for its game (Trevor,
 * 2026-12-18: several card sets in play at once); a newer version replaces the older one. It is
 * kept under the Workshop item's id, as two authors' own cards share theirs (`own-botc`).
 */
function saveCards(set: InfoTokenSet, itemId: string, previous: string | undefined): string {
	const id = `workshop-${itemId}`;
	if (previous !== undefined && previous !== id) infoTokenSets.remove(previous);
	infoTokenSets.add({ ...set, id });
	return id;
}

async function saveSounds(file: unknown): Promise<string> {
	// Already read by checkSharedFile; read again for the pack's own shape.
	const read = readSoundPack(file);
	if (!read.ok) throw new AddError(`${read.where ?? '(file)'}: ${read.problem}`);
	await soundPacks.add(read.pack);
	return read.pack.id;
}

/** A downloaded achievements set: kept in the Library, and the Profile reads it (2026-12-18). */
function saveAchievements(file: unknown): string {
	const read = readAchievementSet(file);
	if (!read.ok) {
		throw new AddError(t(`achievements.problem.${read.problem}`, { where: read.where ?? '' }));
	}
	achievementSets.add(read.set);
	return read.set.id;
}

/** A downloaded laurel: kept in the Library, which the Profile offers (2026-12-18). */
function saveLaurel(file: unknown): string {
	const read = readLaurelFile(file);
	if (!read.ok) throw new AddError(t(`laurels.problem.${read.problem}`));
	libraryLaurels.add(read.laurel);
	return read.laurel.id;
}

/** A downloaded laurel motion: kept in the Library, which the Profile offers (2026-12-24). */
function saveMotion(file: unknown): string {
	const read = readMotionFile(file);
	if (!read.ok) throw new AddError(t(`motions.problem.${read.problem}`));
	libraryMotions.add(read.motion);
	return read.motion.id;
}

/** What a kind's save is given: the checked file's context. */
interface SaveContext {
	data: GameData;
	known: ReadonlySet<CharacterId>;
	download: WorkshopDownload;
	/** Where an older version of the item went, which this one replaces. */
	previous: string | undefined;
}

/** Where one kind of Workshop item lives in the Library. */
interface LibraryKind {
	/** Whether the Library still holds what `ref` points at. */
	has(ref: string): boolean;
	/** The Library's own key for `ref`, which its labels and languages are kept under. */
	key(ref: string): string | undefined;
	/** Puts the checked file where the kind lives; where it went. */
	save(file: unknown, context: SaveContext): string | Promise<string>;
	/**
	 * What the Library keeps by the id the file's author gave it, so a download asks before
	 * replacing another with the same id (security review W6).
	 */
	keptBy?: () => readonly { id: string; name: string }[];
	/** Kept with its version's tests beside it (M100), which the Game designer opens and runs. */
	withTests?: true;
}

/** Each kind's place in the Library, one entry per kind. */
const LIBRARY_KINDS: Readonly<Record<WorkshopKind, LibraryKind>> = {
	script: {
		has: (ref) => recentScripts.list.some((s) => s.scriptId === ref),
		key: (ref) => {
			const saved = recentScripts.list.find((s) => s.scriptId === ref);
			return saved && libraryKey(saved);
		},
		async save(file, { data, download, previous }) {
			const { script, unknown, problems } = loadScript(file, data);
			// For a game this device hasn't got: the reader says so.
			if (unknown) throw new AddError(problems.at(-1)?.message ?? t('workshop.notAScript'));
			if (!script) throw new AddError(t('workshop.notAScript'));
			await chooseScript(script, {
				kind: 'workshop',
				id: download.id,
				workshopVersion: download.version
			});
			const saved = currentScript.saved;
			if (!saved) throw new AddError(t('workshop.downloadFailed'));
			// The older version goes: the Library keeps one copy of each item.
			if (previous !== undefined && previous !== saved.scriptId) await forgetScript(previous);
			return saved.scriptId;
		}
	},
	'game-mode': {
		has: (ref) => customModes.list.some((m) => m.id === ref),
		key: modeKey,
		save(file, { known }) {
			const added = customModes.add(JSON.stringify(file), known);
			if (!added.ok) throw new AddError(added.issues[0]);
			return added.mode.id;
		},
		keptBy: () => customModes.list,
		withTests: true
	},
	'special-rule': {
		has: (ref) => customRules.list.some((r) => r.id === ref),
		key: ruleKey,
		save(file, { known }) {
			const added = customRules.add(file, known);
			if (!added.ok) throw new AddError(added.issues[0]);
			return added.rule.id;
		},
		keptBy: () => customRules.list,
		withTests: true
	},
	character: {
		has: (ref) => savedCharacters.get(ref) !== undefined,
		key: characterKey,
		save: (file, { previous }) =>
			savedCharacters.save(fieldsFromEntry(file as HomebrewEntry), previous)
	},
	collection: {
		has: (ref) => characterCollections.get(ref) !== undefined,
		key: collectionKey,
		save: (file, { previous }) => saveCollection(file, previous)
	},
	bundle: {
		has: (ref) => bundles.get(ref) !== undefined,
		key: bundleKey,
		// Kept by its item, apart from the user's own; what it holds downloads as its needs.
		save: (file, { download }) => bundles.subscribe(download.id, file as BundleFile)
	},
	'art-pack': {
		has: (ref) => characterArt.pack(ref) !== undefined,
		key: artKey,
		save: (file) => saveArt(file),
		keptBy: () => characterArt.packs
	},
	'info-tokens': {
		has: (ref) => infoTokenSets.get(ref) !== undefined,
		key: cardSetKey,
		save: (file, { download, previous }) => saveCards(file as InfoTokenSet, download.id, previous)
	},
	background: {
		has: (ref) => libraryBackgrounds.get(ref) !== undefined,
		key: backgroundKey,
		// An update keeps the place of the one it replaces.
		async save(file, { download, previous }) {
			const id = previous ?? `workshop-${download.id}`;
			await libraryBackgrounds.add({ ...(file as BackgroundFile), id });
			return id;
		}
	},
	'data-pack': {
		has: (ref) => dataPacks.get(ref) !== undefined,
		key: dataKey,
		save: (file) => {
			const pack = file as DataPack;
			dataPacks.add(pack);
			return pack.id;
		},
		keptBy: () => dataPacks.list
	},
	'sound-pack': {
		has: (ref) => soundPacks.pack(ref) !== undefined,
		key: soundKey,
		save: (file) => saveSounds(file),
		keptBy: () => soundPacks.packs
	},
	achievements: {
		has: (ref) => achievementSets.get(ref) !== undefined,
		key: achievementsKey,
		save: (file) => saveAchievements(file)
	},
	laurel: {
		has: (ref) => libraryLaurels.get(ref) !== undefined,
		key: laurelKey,
		save: (file) => saveLaurel(file)
	},
	'laurel-motion': {
		has: (ref) => libraryMotions.get(ref) !== undefined,
		key: motionKey,
		save: (file) => saveMotion(file)
	},
	theme: {
		has: (ref) => libraryThemes.get(ref) !== undefined,
		key: themeKey,
		// Kept, not chosen: this device's look changes only when its owner picks the theme.
		save(file) {
			const theme = file as ThemeFile;
			libraryThemes.add(theme);
			return theme.id;
		},
		keptBy: () => libraryThemes.list
	},
	'nomination-clock': {
		has: (ref) => nominationClocks.get(ref) !== undefined,
		key: clockKey,
		// Kept, not chosen: Theme > Board picks the board's clock.
		async save(file) {
			const clock = file as ClockFile;
			await nominationClocks.add(clock);
			return clock.id;
		},
		keptBy: () => nominationClocks.list
	},
	'dice-set': {
		has: (ref) => diceSets.get(ref) !== undefined,
		key: diceKey,
		// Kept, not chosen: Theme > Dice picks this person's dice.
		async save(file) {
			const set = file as DiceSetFile;
			await diceSets.add(set);
			return set.id;
		},
		keptBy: () => diceSets.list
	},
	connector: {
		has: (ref) => libraryConnectors.get(ref) !== undefined,
		key: connectorKey,
		// Kept by its item, since its list is read through the item.
		save: (file, { download }) =>
			libraryConnectors.save(download.id, download.version, file as ConnectorFile)
	},
	converter: {
		has: (ref) => libraryConverters.get(ref) !== undefined,
		key: converterKey,
		save(file) {
			const converter = file as ConverterFile;
			libraryConverters.add(converter);
			return converter.id;
		},
		keptBy: () => libraryConverters.list
	},
	game: {
		has: (ref) => customGames.all.some((g) => g.id === ref),
		key: gameKey,
		// Kept with the games made on this device, so New game lists it (2026-12-19).
		save(file, { known }) {
			const added = customGames.add(file, known);
			if (!added.ok) throw new AddError(added.issues[0]);
			return added.game.id;
		},
		keptBy: () => customGames.all,
		withTests: true
	}
};

/** The version of item `id` in the Library, or undefined when it isn't there. */
export function libraryVersion(id: string): number | undefined {
	const entry = downloads.get(id);
	return entry && present(entry) && !leaving.has(id) ? entry.version : undefined;
}

/** The Library's own key for what item `id` was downloaded as, while the Library holds it. */
export function downloadKey(id: string): string | undefined {
	const entry = downloads.get(id);
	return entry && present(entry) ? LIBRARY_KINDS[entry.kind].key(entry.ref) : undefined;
}

/**
 * The Workshop item, and its version, that the Library's `kind` item `ref` was downloaded as;
 * undefined for one made on this device or from elsewhere.
 */
export function downloadedAs(
	kind: WorkshopKind,
	ref: string
): { id: string; version: number; limited: boolean } | undefined {
	for (const [id, entry] of Object.entries(downloads.all)) {
		if (entry.kind === kind && entry.ref === ref && present(entry)) {
			return { id, version: entry.version, limited: entry.limited === true };
		}
	}
	return undefined;
}

/**
 * The same for one anybody can download, which a room names for its players to get
 * (core/sync/room-needs.ts). A private item or a beta version counts as the host's own file.
 */
export function workshopItemOf(
	kind: WorkshopKind,
	ref: string
): { id: string; version: number } | undefined {
	const item = downloadedAs(kind, ref);
	return item && !item.limited ? { id: item.id, version: item.version } : undefined;
}

/**
 * The Workshop item the Library's row `itemKey` was downloaded as: a row's key ends with what
 * its kind keeps it by. A collaborator's Publish makes a new version of it.
 */
export function workshopItemAt(kind: WorkshopKind, itemKey: string): string | undefined {
	return Object.entries(downloads.all).find(
		([, entry]) => entry.kind === kind && itemKey.endsWith(`:${entry.ref}`) && present(entry)
	)?.[0];
}

/** The version of Workshop item `id` that the Library's row `itemKey` was made from, if known. */
export function versionStartedFrom(id: string, itemKey: string): number | undefined {
	const entry = downloads.get(id);
	if (entry && present(entry) && itemKey.endsWith(`:${entry.ref}`)) return entry.version;
	return published.get(itemKey) === id ? startedFrom.get(itemKey) : undefined;
}

/** The copy downloaded as item `id` was just published from here as `version`: it is that one now. */
export function publishedFromHere(id: string, version: number, beta: boolean): void {
	const entry = downloads.get(id);
	if (!entry) return;
	downloads.set(id, beta ? { ...entry, version, beta, limited: true } : { ...entry, version });
}

/**
 * The Library's `kind` item `ref`, its row `itemKey`, was changed on this device, so it is its
 * owner's now: not the Workshop's item any more, to a room's players or to Update all. Someone
 * who works on that item still publishes the change as its next version.
 */
export function madeOwn(kind: WorkshopKind, ref: string, itemKey: string): void {
	const item = downloadedAs(kind, ref);
	if (!item) return;
	if (!published.get(itemKey)) published.set(itemKey, item.id);
	if (published.get(itemKey) === item.id) startedFrom.set(itemKey, item.version);
	downloads.delete(item.id);
}

/** One item this device downloaded and still has: its id, kind, version and whether it is kept. */
export interface LibraryDownload {
	id: string;
	kind: WorkshopKind;
	version: number;
	kept: boolean;
}

/** Every Workshop item in the Library, for Updates. */
export function libraryDownloads(): LibraryDownload[] {
	return Object.entries(downloads.all).flatMap(([id, entry]) =>
		present(entry)
			? [{ id, kind: entry.kind, version: entry.version, kept: entry.kept === true }]
			: []
	);
}

/** Whether item `id` is kept at the version the Library has, rather than Latest. */
export function isKept(id: string): boolean {
	return downloads.get(id)?.kept === true;
}

/** Keeps item `id` at the version the Library has, or sets it back to Latest. */
export function setKept(id: string, kept: boolean): void {
	const entry = downloads.get(id);
	if (entry) downloads.set(id, { ...entry, kept: kept || undefined });
}

/** Whether item `id` follows its beta versions. */
export const followsBeta = (id: string): boolean => downloads.get(id)?.beta === true;

/** Has item `id` follow its beta versions, or only the ones for everyone. */
export function setFollowsBeta(id: string, beta: boolean): void {
	const entry = downloads.get(id);
	if (entry) downloads.set(id, { ...entry, beta: beta || undefined });
}

/** Stops a collection's updates; what it brought stays in the Library (Trevor, 2026-12-18). */
export function unsubscribe(id: string): void {
	const entry = downloads.get(id);
	if (entry?.kind !== 'bundle') return;
	bundles.remove(entry.ref);
	downloads.delete(id);
}

/** Why a downloaded file couldn't be added. */
export class AddError extends Error {}

/**
 * The Library already has something else under the file's id: the person's own, or another
 * item's download. Nothing is replaced until they say so (security review W6, 2026-12-18).
 */
export class ReplaceError extends AddError {
	constructor(readonly existing: string) {
		super(t('workshop.replaceTitle', { name: existing }));
	}
}

/** What the Library already keeps under `id` that isn't `previous`: its name, or undefined. */
function otherUnder(
	list: readonly { id: string; name: string }[],
	id: string,
	previous: string | undefined
): string | undefined {
	return id === previous ? undefined : list.find((entry) => entry.id === id)?.name;
}

/**
 * Puts a downloaded item where its kind lives in the Library, in place of `previous` (an older
 * version of it); where it went. The file is read by the app's own checks first, as every
 * shared file is (`checkSharedFile`): data, never code.
 */
async function save(
	kind: WorkshopKind,
	download: WorkshopDownload,
	previous: string | undefined,
	replace: boolean
): Promise<string> {
	const data = await loadOfficialData();
	const known = new Set(data.characters.map((c) => c.id));
	const checked = checkSharedFile(kind, download.file, data, known);
	if (!checked.ok) throw new AddError(checked.issues.join('\n'));
	const { file } = checked;
	const where = LIBRARY_KINDS[kind];
	// Modes, rules, art packs, sound packs and games are kept by the id their author gave the file.
	const fileId = (file as { id?: unknown }).id;
	if (!replace && typeof fileId === 'string' && where.keptBy) {
		const existing = otherUnder(where.keptBy(), fileId, previous);
		if (existing !== undefined) throw new ReplaceError(existing);
	}
	return where.save(file, { data, known, download, previous });
}

/**
 * Downloads one item into the Library and remembers it; a newer version replaces the one this
 * device has. A game in progress keeps the mode it started with (`modeOfRecord`). Anything
 * else already under the file's id stays unless `replace` (a ReplaceError says what it is).
 */
export async function addDownload(
	kind: WorkshopKind,
	download: WorkshopDownload,
	replace = false
): Promise<void> {
	const earlier = downloads.get(download.id);
	const previous = earlier && present(earlier) ? earlier.ref : undefined;
	const where = LIBRARY_KINDS[kind];
	// Asked before the older version goes, which takes a script's key with it.
	const oldKey = previous === undefined ? undefined : where.key(previous);
	const ref = await save(kind, download, previous, replace);
	if (where.withTests) itemTests.set(ref, download.tests);
	const key = where.key(ref);
	if (oldKey !== undefined && oldKey !== key) forgetLanguages(oldKey);
	const languages = download.languages && readItemLanguages(download.languages);
	if (key !== undefined && languages) itemLanguages.set(key, languages);
	else if (key !== undefined) forgetLanguages(key);
	// A kept item stays kept at the version it was given (its page can download any kept one).
	downloads.set(download.id, {
		kind,
		version: download.version,
		ref,
		kept: earlier?.kept,
		beta: earlier?.beta,
		limited: download.limited
	});
	// Taken out a moment ago, and here again: it stays.
	leaving.delete(download.id);
}
