import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** A route under src/routes with a page, as SvelteKit writes it, e.g. `/towns/[groupId]/draw`. */
export function routes(dir = 'src/routes'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return routes(path);
		if (entry.name !== '+page.svelte') return [];
		return ['/' + relative('src/routes', dir).split(sep).join('/')].map((r) =>
			r === '/' ? r : r.replace(/\/$/, '')
		);
	});
}

/** Pages that are not screens: each opens another and is gone. */
export const NOT_SCREENS: Record<string, string> = {
	'/character-lab': 'opens the Character Analyzer, where the Character Lab is now',
	'/reference': 'opens the Character Analyzer, its new name',
	'/diagnostics': 'opens About with Advanced open',
	'/settings': 'opens the Settings dialog over Home, which ✕ closes'
};

/** Routes with no parameters, each opened as it is. */
export const plainRoutes = (): string[] =>
	routes().filter((r) => !r.includes('[') && !NOT_SCREENS[r]);
