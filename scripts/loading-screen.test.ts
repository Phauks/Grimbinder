import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadingStyles, withLoadingScreen } from './lib/loading-screen.ts';

describe('the loading screen', () => {
	// Run `npm run moons:sync` when this fails after a change to the logo or its moves.
	it('in src/app.html is the logo and the moves the app has', () => {
		const html = readFileSync('src/app.html', 'utf8');
		expect(withLoadingScreen(html)).toBe(html);
	});

	// Both at once are a thin line down the middle of the moon (Trevor, 2027-01-01).
	it.each(['opens', 'waits'])('never shows both ellipses of a half moon as it %s', (kind) => {
		const styles = loadingStyles();
		const widthsOf = (name: string) => {
			const written = styles.split('\n').find((rule) => rule.startsWith(`@keyframes ${name}{`));
			const steps = [...(written ?? '').matchAll(/([\d.]+)%\{transform:scaleX\(([\d.]+)\)/g)];
			expect(steps.length).toBeGreaterThan(2);
			const stops = steps.map(([, at, width]) => [Number(at), Number(width)]);
			return (at: number) => {
				const next = Math.max(
					1,
					stops.findIndex(([stop]) => stop >= at)
				);
				const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
				return a + ((b - a) * (at - from)) / (to - from);
			};
		};
		for (const moon of [0, 1]) {
			const [dark, lit] = ['dark', 'lit'].map((shape) => widthsOf(`${kind}-${shape}-${moon}`));
			for (let at = 0; at <= 100; at += 0.25)
				expect(Math.min(dark(at), lit(at)), `moon ${moon} at ${at}%`).toBeLessThan(0.005);
		}
	});

	it('says so when its place is gone', () => {
		expect(() => withLoadingScreen('<html></html>')).toThrow(/moons:sync/);
	});
});
