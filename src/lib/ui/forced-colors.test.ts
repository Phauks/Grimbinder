import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Windows high contrast drops every fill, so one that says whose team something is keeps its
 * colour with `forced-color-adjust: none` in the same rule. Without it the living count's good and evil halves looked the same.
 */
const TEAM_FILL = /background:[^;]*var\(--(good|evil|team|start)\)[^;]*;/;

describe('team colours in Windows high contrast', () => {
	const files = globSync('src/lib/**/*.svelte').map((file) => ({
		file,
		style: readFileSync(file, 'utf8').split('<style')[1] ?? ''
	}));

	it('every team fill keeps its colour', () => {
		const lost = files.flatMap(({ file, style }) => {
			// Each innermost rule: its selector and what it sets.
			const rules = [...style.matchAll(/([^{}]*)\{([^{}]*)\}/g)];
			return rules
				.filter(([, , body]) => TEAM_FILL.test(body))
				.filter(([, , body]) => !body.includes('forced-color-adjust: none'))
				.map(([, selector]) => `${file}: ${selector.trim().split('\n').at(-1)}`);
		});
		expect(lost).toEqual([]);
	});
});
