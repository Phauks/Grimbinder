import { svelte } from '@sveltejs/vite-plugin-svelte';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';
import { readBuildInfo } from '../../../build-info.ts';

/**
 * The app's small window while this computer carries a call for a game in a browser (plan M205), from
 * the site's own components: `npm run call:window`. It opens from the computer's disk, so all the
 * English comes with it.
 */
export default defineConfig({
	root: import.meta.dirname,
	base: './',
	publicDir: false,
	build: { outDir: '../../app/www/call', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
	define: { __BUILD_INFO__: JSON.stringify(readBuildInfo()) },
	plugins: [
		svelte({ configFile: false, compilerOptions: { runes: true } }),
		Icons({ compiler: 'svelte' })
	]
});
