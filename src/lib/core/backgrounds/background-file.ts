/**
 * A background someone shares in the Workshop (Trevor, 2026-12-18: "allow animations and
 * backgrounds for games to be workshop items"): one of the app's own scenes, still or moving,
 * with its settings, or layers of someone's own (layers.ts, M201). Only data: the app draws every
 * scene and every kind of layer itself, but for a shader layer, whose code only works out colours
 * and is checked word by word before it is drawn (shader-check.ts).
 */
import { isObject } from '#lib/core/data/validate.ts';
import { readLayers, type Layer } from './layers.ts';
import { parseMoving, type MovingChoice } from './moving.ts';
import { parseStill, type StillChoice } from './still.ts';

/** A scene and its settings, as the board's background choice names them. */
export type BackgroundScene =
	| ({ kind: 'preset' } & StillChoice)
	| ({ kind: 'moving' } & MovingChoice)
	| { kind: 'layers'; layers: Layer[] };

export interface BackgroundFile {
	id: string;
	name: string;
	scene: BackgroundScene;
}

export const MAX_BACKGROUND_NAME = 60;

type SceneRead =
	{ ok: true; scene: BackgroundScene } | { ok: false; where: string; problem: string };

/** A scene cleaned up: one this build draws, every setting inside its limits. */
function readScene(raw: unknown): SceneRead {
	const unknown: SceneRead = {
		ok: false,
		where: 'scene',
		problem: 'is not a background this app draws'
	};
	if (!isObject(raw)) return unknown;
	if (raw.kind === 'layers') {
		const read = readLayers(raw.layers);
		return read.ok
			? { ok: true, scene: { kind: 'layers', layers: read.layers } }
			: { ...read, where: `scene.${read.where}` };
	}
	const moving = raw.kind === 'moving' ? parseMoving(raw) : undefined;
	if (moving) return { ok: true, scene: { kind: 'moving', ...moving } };
	const still = raw.kind === 'preset' ? parseStill(raw) : undefined;
	return still ? { ok: true, scene: { kind: 'preset', ...still } } : unknown;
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
 * A game's own background, cleaned up, or what is wrong with it. Only layers: the app's own scenes
 * may leave it, and a game reads in every later build.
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
