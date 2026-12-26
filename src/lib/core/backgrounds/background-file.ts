/**
 * A background someone shares in the Workshop (Trevor, 2026-12-18: "allow animations and
 * backgrounds for games to be workshop items"): layers of someone's own (layers.ts, M201). The app
 * has none built in: the nine it had are on the Workshop (Trevor, 2026-12-25). Only data: the app
 * draws every kind of layer itself, but for a shader layer, whose code only works out colours and
 * is checked word by word before it is drawn (shader-check.ts).
 */
import { isObject } from '#lib/core/data/validate.ts';
import { readLayers, type Layer } from './layers.ts';

/** What a background draws. */
export interface BackgroundScene {
	kind: 'layers';
	layers: Layer[];
}

export interface BackgroundFile {
	id: string;
	name: string;
	scene: BackgroundScene;
}

export const MAX_BACKGROUND_NAME = 60;

type SceneRead =
	{ ok: true; scene: BackgroundScene } | { ok: false; where: string; problem: string };

/** A scene cleaned up, every setting inside its limits. */
function readScene(raw: unknown): SceneRead {
	if (!isObject(raw) || raw.kind !== 'layers')
		return { ok: false, where: 'scene', problem: 'is not a background this app draws' };
	const read = readLayers(raw.layers);
	return read.ok
		? { ok: true, scene: { kind: 'layers', layers: read.layers } }
		: { ...read, where: `scene.${read.where}` };
}

/** Whether parsed JSON looks like a background file, so Import can route it. */
export function isBackgroundFile(raw: unknown): boolean {
	return isObject(raw) && isObject(raw.scene) && typeof raw.scene.kind === 'string';
}

/** A shared background file, cleaned up, or what is wrong with it. */
export function readBackgroundFile(
	raw: unknown
): { ok: true; file: BackgroundFile } | { ok: false; where: string; problem: string } {
	if (!isObject(raw)) return { ok: false, where: '(file)', problem: 'a background is an object' };
	if (typeof raw.id !== 'string' || raw.id === '') {
		return { ok: false, where: 'id', problem: 'must be text' };
	}
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name || name.length > MAX_BACKGROUND_NAME) {
		return { ok: false, where: 'name', problem: `must be 1 to ${MAX_BACKGROUND_NAME} characters` };
	}
	const read = readScene(raw.scene);
	return read.ok ? { ok: true, file: { id: raw.id, name, scene: read.scene } } : read;
}

/** The background a board game brings with it, in its own file (`GameFile.background`). */
export interface GameBackground {
	name: string;
	layers: Layer[];
}

/** As much as a game's file may give its background, as JSON: games are kept with small files. */
export const MAX_GAME_BACKGROUND = 100_000;

/**
 * A game's own background, cleaned up, or what is wrong with it.
 */
export function readGameBackground(
	raw: unknown
): { ok: true; background: GameBackground } | { ok: false; where: string; problem: string } {
	if (!isObject(raw))
		return { ok: false, where: '', problem: 'must be { "name": …, "layers": … }' };
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name || name.length > MAX_BACKGROUND_NAME)
		return { ok: false, where: '.name', problem: `must be 1 to ${MAX_BACKGROUND_NAME} characters` };
	const read = readLayers(raw.layers);
	if (!read.ok) return { ...read, where: `.${read.where}` };
	const background = { name, layers: read.layers };
	return JSON.stringify(background).length > MAX_GAME_BACKGROUND
		? {
				ok: false,
				where: '',
				problem: `may take ${MAX_GAME_BACKGROUND / 1000} KB at most: use smaller pictures, or fewer`
			}
		: { ok: true, background };
}
