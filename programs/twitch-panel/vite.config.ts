import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { PanelCharacter } from '../../src/lib/core/twitch/panel.ts';

/**
 * The viewer panel on Twitch (plan M227): `npm run twitch:panel` builds it and packs it for Twitch's
 * console. Twitch hosts the files and its reviewers read them, so they are never shrunk
 * (https://dev.twitch.tv/docs/extensions/guidelines-and-policies/, 2.5).
 */
interface GameFile {
	characters: { id: string; name: string; team: string; ability: string; image: string }[];
	scripts: { name: string; characters: string[] }[];
	game: { types: { id: string; alignment: 'good' | 'evil' }[] };
}

/** The first script of the app's own game, for the made-up game on the panel's setup page. */
function sampleScript(): { name: string; characters: PanelCharacter[] } {
	const file = new URL('../../src/lib/core/data/games/last-orders.game.json', import.meta.url);
	const { characters, scripts, game } = JSON.parse(readFileSync(file, 'utf8')) as GameFile;
	const [{ name, characters: ids }] = scripts;
	return {
		name,
		characters: ids.flatMap((id) => {
			const found = characters.find((c) => c.id === id);
			const tone = game.types.find((t) => t.id === found?.team)?.alignment;
			if (!found || !tone) return [];
			return [{ name: found.name, ability: found.ability, tone, icon: found.image }];
		})
	};
}

export default defineConfig({
	root: import.meta.dirname,
	base: './',
	publicDir: false,
	build: {
		outDir: '../../build/twitch-panel',
		emptyOutDir: true,
		minify: false,
		cssMinify: false,
		modulePreload: { polyfill: false },
		rolldownOptions: {
			input: ['viewer', 'config'].map((page) => `${import.meta.dirname}/${page}.html`),
			output: {
				comments: false,
				entryFileNames: '[name].js',
				chunkFileNames: '[name].js',
				assetFileNames: '[name][extname]'
			}
		}
	},
	define: { __SAMPLE_SCRIPT__: JSON.stringify(sampleScript()) }
});
