import { isObject } from './validate.ts';

/**
 * The id of the game a script's JSON plays: the one it carries (`_meta.game`), else the one it
 * names (`_meta.ruleset`); undefined for one that has neither.
 */
export function scriptGame(json: readonly unknown[]): string | undefined {
	const meta = json.find((entry) => isObject(entry) && entry.id === '_meta');
	if (!isObject(meta)) return undefined;
	if (isObject(meta.game) && typeof meta.game.id === 'string') return meta.game.id;
	return typeof meta.ruleset === 'string' ? meta.ruleset : undefined;
}
