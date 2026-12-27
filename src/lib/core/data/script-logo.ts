import type { LoadedScript } from './script.ts';

/**
 * A script's logo (Trevor, 2026-10-18: shown behind the board, in Search and in the script's
 * details): the image its author linked in `_meta.logo`, loaded from there and never copied. A
 * script without one has no logo.
 */

/**
 * An author's `_meta.logo`, when it is a web address we can show: https only, since an http
 * image is blocked on our https pages, and never a `data:` or `javascript:` URL.
 */
export function authorLogo(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.trim();
	if (!/^https:\/\//i.test(text)) return undefined;
	try {
		return new URL(text).href;
	} catch {
		return undefined;
	}
}

/** The logo to show for a loaded script. */
export function scriptLogo(script: Pick<LoadedScript, 'meta'>): string | undefined {
	return authorLogo(script.meta.logo);
}

/** The `_meta.logo` of script JSON as it is listed (an array with a `_meta` entry). */
export function logoInScriptJson(json: unknown): string | undefined {
	if (!Array.isArray(json)) return undefined;
	const meta: unknown = json.find(
		(item) => typeof item === 'object' && item !== null && (item as { id?: unknown }).id === '_meta'
	);
	return authorLogo((meta as { logo?: unknown } | undefined)?.logo);
}
