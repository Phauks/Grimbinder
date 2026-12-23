/**
 * A background someone shares in the Workshop (Trevor, 2026-12-18: "allow animations and
 * backgrounds for games to be workshop items"): one of the app's own scenes, still or moving,
 * with its settings. Only data: the app draws the scene it already has, so a shared background
 * can never carry code to run.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { parseMoving, type MovingChoice } from './moving.ts';
import { parseStill, type StillChoice } from './still.ts';

/** A scene and its settings, as the board's background choice names them. */
export type BackgroundScene =
	({ kind: 'preset' } & StillChoice) | ({ kind: 'moving' } & MovingChoice);

export interface BackgroundFile {
	id: string;
	name: string;
	scene: BackgroundScene;
}

export const MAX_BACKGROUND_NAME = 60;

/** A scene cleaned up: a scene this build has, every setting inside its limits. */
export function readScene(raw: unknown): BackgroundScene | undefined {
	if (!isObject(raw)) return undefined;
	if (raw.kind === 'moving') {
		const moving = parseMoving(raw);
		return moving && { kind: 'moving', ...moving };
	}
	if (raw.kind === 'preset') {
		const still = parseStill(raw);
		return still && { kind: 'preset', ...still };
	}
	return undefined;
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
	const scene = readScene(raw.scene);
	if (!scene) return { ok: false, where: 'scene', problem: 'is not a background this app draws' };
	return { ok: true, file: { id: raw.id, name, scene } };
}
