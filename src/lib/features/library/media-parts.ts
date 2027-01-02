/**
 * The stores that hold pictures and sounds, each read and written as whole files, so one list
 * can follow the account for all of them (`media-sync.svelte.ts`).
 */
import { readArtPack } from '#lib/core/art/art-pack.ts';
import { readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { readDiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
import { readClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { readSavedTable } from '#lib/core/open-table/table-file.ts';
import { readSoundPack } from '#lib/core/sound/sound-pack.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { artPackFiles } from '#lib/features/art/art-store.ts';
import { backgroundFiles } from '#lib/features/board/background-store.ts';
import { boardBackground } from '#lib/features/board/board-background.svelte.ts';
import {
	backgroundScopes,
	clearBackground,
	parseBackground,
	readBackground,
	saveBackground,
	scopeOf,
	type BackgroundChoice,
	type BackgroundScope
} from '#lib/features/board/backgrounds.ts';
import { defaultBackground } from '#lib/features/board/default-background.svelte.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { diceSetFiles, ownDiceFiles } from '#lib/features/dice-sets/dice-set-store.ts';
import { diceSets, myDice } from '#lib/features/dice-sets/dice-sets.svelte.ts';
import { clockFiles } from '#lib/features/nomination-clock/clock-store.ts';
import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
import { savedTableFiles } from '#lib/features/open-table/saved-table-store.ts';
import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
import { soundPackFiles } from '#lib/features/sound/sound-pack-store.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { keepQrPicture, qrPicture } from '#lib/ui/share/qr-picture.svelte.ts';

export interface MediaPart {
	/** What it holds now. */
	ids(): Promise<string[]>;
	/** One of them as a file; undefined when it holds none, or one the account doesn't follow. */
	read(id: string): Promise<Blob | undefined>;
	/** Keeps and shows the account's; false when this build can't read it or storage is full. */
	write(id: string, file: Blob): Promise<boolean>;
	remove(id: string): Promise<void>;
}

const JSON_TYPE = 'application/json';
const jsonFile = (value: unknown) => new Blob([JSON.stringify(value)], { type: JSON_TYPE });

function parsed(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/** Art packs, sound packs, nomination clocks, tables or the Library's backgrounds: their stored text is the file. */
function packs<P extends { id: string }>(
	files: { ids(): Promise<string[]>; text(id: string): Promise<string | undefined> },
	shown: { add(pack: P): Promise<void>; remove(id: string): Promise<void> },
	read: (text: string) => P | undefined
): MediaPart {
	return {
		ids: () => files.ids(),
		async read(id) {
			const text = await files.text(id);
			return text === undefined ? undefined : new Blob([text], { type: JSON_TYPE });
		},
		async write(id, file) {
			const pack = read(await file.text());
			if (pack?.id !== id) return false;
			await shown.add(pack);
			return true;
		},
		remove: (id) => shown.remove(id)
	};
}

/** One value kept under the one id `id`. */
function single(
	id: string,
	read: () => Blob | undefined,
	write: (file: Blob) => Promise<boolean>,
	remove: () => void
): MediaPart {
	return {
		ids: async () => (read() ? [id] : []),
		read: async () => read(),
		write: (_id, file) => write(file),
		remove: async () => remove()
	};
}

/**
 * The choice for every game follows the account as a setting, but for its picture or its own
 * layers (settings/synced), which are the only ones kept here; a game's own choice is kept whole.
 */
const follows = (scope: BackgroundScope, choice: BackgroundChoice | undefined) =>
	scope === 'default'
		? choice?.kind === 'image' || choice?.kind === 'layers'
		: !isSideGame(scope.gameId);

async function showBackground(scope: BackgroundScope, choice?: BackgroundChoice): Promise<void> {
	if (choice) await saveBackground(scope, choice);
	else await clearBackground(scope);
	if (scope === 'default') defaultBackground.set(choice);
	boardBackground.context?.onChange();
}

const idOf = (scope: BackgroundScope) => (scope === 'default' ? 'default' : `game:${scope.gameId}`);

const backgrounds: MediaPart = {
	async ids() {
		const scopes = await backgroundScopes();
		const kept = await Promise.all(
			scopes.map(async (scope) => follows(scope, await readBackground(scope)))
		);
		return scopes.filter((_, i) => kept[i]).map(idOf);
	},
	async read(id) {
		const scope = scopeOf(id);
		const choice = await readBackground(scope);
		if (!choice || !follows(scope, choice)) return undefined;
		return choice.kind === 'image' ? choice.image : jsonFile(choice);
	},
	async write(id, file) {
		const choice: BackgroundChoice | undefined = file.type.startsWith('image/')
			? { kind: 'image', image: file }
			: parseBackground(parsed(await file.text()));
		if (!choice) return false;
		await showBackground(scopeOf(id), choice);
		return true;
	},
	async remove(id) {
		const scope = scopeOf(id);
		// The setting may already show another choice in the picture's place.
		if (follows(scope, await readBackground(scope))) await showBackground(scope);
	}
};

function readDice(text: string) {
	const read = readDiceSetFile(parsed(text), text.length);
	return read.ok ? read.set : undefined;
}

/** By the name each ref starts with (`ui/media-index.ts`). */
export const MEDIA_PARTS: Readonly<Record<string, MediaPart>> = {
	art: packs(artPackFiles, characterArt, (text) => {
		const read = readArtPack(parsed(text), text.length);
		return read.ok ? read.pack : undefined;
	}),
	sound: packs(soundPackFiles, soundPacks, (text) => {
		const read = readSoundPack(parsed(text), text.length);
		return read.ok ? read.pack : undefined;
	}),
	clock: packs(clockFiles, nominationClocks, (text) => {
		const read = readClockFile(parsed(text), text.length);
		return read.ok ? read.clock : undefined;
	}),
	table: packs(savedTableFiles, savedTables, (text) => {
		const read = readSavedTable(parsed(text), text.length);
		return read.ok ? read.table : undefined;
	}),
	'table-picture': {
		ids: () => keptPictures.ids(),
		read: (hash) => keptPictures.saved(hash),
		write: (hash, picture) => keptPictures.write(hash, picture),
		remove: (hash) => keptPictures.remove(hash)
	},
	dice: packs(diceSetFiles, diceSets, readDice),
	'own-dice': packs(ownDiceFiles, myDice, readDice),
	scene: packs(backgroundFiles, libraryBackgrounds, (text) => {
		const read = readBackgroundFile(parsed(text));
		return read.ok ? read.file : undefined;
	}),
	background: backgrounds,
	picture: single(
		'player',
		() => avatarPicture.kept && jsonFile(avatarPicture.kept),
		async (file) => avatarPicture.keep(parsed(await file.text())),
		() => avatarPicture.clear()
	),
	qr: single(
		'picture',
		() => (qrPicture.current ? new Blob([qrPicture.current], { type: 'text/plain' }) : undefined),
		async (file) => keepQrPicture(await file.text()),
		() => void keepQrPicture(undefined)
	)
};
