import { isObject } from './validate.ts';

/** The game a script's JSON names (its `_meta.ruleset`); undefined for one that names none. */
export function scriptGame(json: readonly unknown[]): string | undefined {
	const meta = json.find((entry) => isObject(entry) && entry.id === '_meta');
	return isObject(meta) && typeof meta.ruleset === 'string' ? meta.ruleset : undefined;
}
