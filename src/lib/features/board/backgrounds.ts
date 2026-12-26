/**
 * Custom grimoire backgrounds (Trevor, 2026-10-16). The Storyteller picks an image from the
 * device; it is shrunk and kept in IndexedDB on this device, and uploaded only to the person's
 * own account when they are signed in (features/library/media-sync.svelte.ts) and to a live room
 * the game is shared in, for the table's grims (features/room/room-images.ts). A choice
 * belongs to one game or is the default for every game; a game's own choice wins.
 *
 * A script may name a background image (`_meta.background`, a link). It is only offered, and
 * only fetched once the Storyteller chooses it.
 */
import type { BackgroundFile, GameBackground } from '#lib/core/backgrounds/background-file.ts';
import { readLayers, type Layer } from '#lib/core/backgrounds/layers.ts';
import { parseMoving, type MovingChoice } from '#lib/core/backgrounds/moving.ts';
import { parseStill, type StillChoice } from '#lib/core/backgrounds/still.ts';
import { idbStore } from '#lib/ui/idb-store.ts';
import { mediaChanged } from '#lib/ui/media-index.ts';
import { unpackPicture } from '#lib/ui/picked-picture.ts';

export type BackgroundChoice =
	| { kind: 'none' }
	/** The one the game brings (M201), or a plain board: what a board shows until someone chooses. */
	| { kind: 'game' }
	| { kind: 'image'; image: Blob }
	| { kind: 'script' }
	/** A still background and its settings (M72, core/backgrounds/still.ts). */
	| ({ kind: 'preset' } & StillChoice)
	/** An animated background and its settings (M43, core/backgrounds/moving.ts). */
	| ({ kind: 'moving' } & MovingChoice)
	/** Someone's own layers and what they are called (M201, core/backgrounds/layers.ts). */
	| { kind: 'layers'; name: string; layers: Layer[] };

/** The choice that puts a Library or Workshop background on a board: its own copy of it. */
export const choiceOf = ({ name, scene }: Pick<BackgroundFile, 'name' | 'scene'>) =>
	(scene.kind === 'layers'
		? { ...scene, name }
		: { ...scene, params: { ...scene.params } }) as BackgroundChoice;

/** What `BoardBackdrop` draws for a choice or a shared scene; nothing for a picture or none. */
export const drawnScene = (shown: BackgroundChoice | BackgroundFile['scene'] | undefined) => ({
	preset: shown?.kind === 'preset' ? shown : undefined,
	moving: shown?.kind === 'moving' ? shown : undefined,
	layers: shown?.kind === 'layers' ? shown.layers : undefined
});

/** What a choice shows on the board of a game that brings `own`, or no background. */
export const shownChoice = (
	choice: BackgroundChoice,
	own: GameBackground | undefined
): BackgroundChoice =>
	choice.kind !== 'game' ? choice : own ? { kind: 'layers', ...own } : { kind: 'none' };

/** Where a choice applies: one game, or every game without its own. */
export type BackgroundScope = { gameId: string } | 'default';

const DB_NAME = 'grim-games-backgrounds';
const STORE = 'choices';
/** Longest side of a stored image: sharp on a tablet, small enough to keep many. */
const MAX_SIDE = 1920;

const keyOf = (scope: BackgroundScope) =>
	scope === 'default' ? 'default' : `game:${scope.gameId}`;

const choices = idbStore(DB_NAME, STORE);

/** A stored choice, or undefined when this build doesn't read it. */
export function parseBackground(raw: unknown): BackgroundChoice | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const value = raw as { kind?: unknown; image?: unknown; name?: unknown; layers?: unknown };
	if (value.kind === 'none' || value.kind === 'script' || value.kind === 'game')
		return { kind: value.kind };
	if (value.kind === 'preset') {
		const still = parseStill(value);
		return still && { kind: 'preset', ...still };
	}
	if (value.kind === 'moving') {
		const moving = parseMoving(value);
		return moving && { kind: 'moving', ...moving };
	}
	if (value.kind === 'layers') {
		const read = readLayers(value.layers);
		return read.ok && typeof value.name === 'string'
			? { kind: 'layers', name: value.name, layers: read.layers }
			: undefined;
	}
	if (value.kind === 'image' && value.image instanceof Blob)
		return { kind: 'image', image: value.image };
	return undefined;
}

/** The choice saved for exactly this scope, if any. */
export async function readBackground(
	scope: BackgroundScope
): Promise<BackgroundChoice | undefined> {
	return parseBackground(await choices.run('readonly', (store) => store.get(keyOf(scope))));
}

/** A game's background: the choice for it, else the default, else the one it brings. */
export async function backgroundFor(gameId: string): Promise<BackgroundChoice> {
	return (
		(await readBackground({ gameId })) ?? (await readBackground('default')) ?? { kind: 'game' }
	);
}

export async function saveBackground(scope: BackgroundScope, choice: BackgroundChoice) {
	await choices.run('readwrite', (store) => store.put(choice, keyOf(scope)));
	mediaChanged(backgroundRef(scope));
}

/** Forgets a game's own choice, so it follows the default again. */
export async function clearBackground(scope: BackgroundScope) {
	await choices.run('readwrite', (store) => store.delete(keyOf(scope)));
	mediaChanged(backgroundRef(scope));
}

/** What a scope's choice is called in the media index. */
export const backgroundRef = (scope: BackgroundScope) => `background:${keyOf(scope)}`;

/** Every scope with a choice of its own. */
export async function backgroundScopes(): Promise<BackgroundScope[]> {
	const keys = await choices.run('readonly', (store) => store.getAllKeys());
	return keys.map((key) => scopeOf(String(key)));
}

/** The scope a stored key names. */
export const scopeOf = (key: string): BackgroundScope =>
	key === 'default' ? 'default' : { gameId: key.slice('game:'.length) };

/**
 * Shrinks a picked image to at most `side` (`MAX_SIDE`) on its longest side, as a JPEG, or as
 * `type` (WebP keeps a character picture's see-through parts; a browser that can't write it
 * gives a PNG).
 */
export async function shrinkImage(
	file: Blob,
	side = MAX_SIDE,
	quality = 0.85,
	type: 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<Blob> {
	const picture = await unpackPicture(file, side);
	const scale = Math.min(1, side / Math.max(picture.width, picture.height));
	const width = Math.max(1, Math.round(picture.width * scale));
	const height = Math.max(1, Math.round(picture.height * scale));
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	canvas.getContext('2d')?.drawImage(picture.image, 0, 0, width, height);
	picture.close();
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Image could not be read'))),
			type,
			quality
		)
	);
}
