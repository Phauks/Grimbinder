import { svelte } from '@sveltejs/vite-plugin-svelte';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';
import { readBuildInfo } from '../../../build-info.ts';

/**
 * The page in the call host program's window (plan M197), from the app's own components:
 * `npm run host:window`. All the English comes with it, as it opens from the computer's disk.
 */
export default defineConfig({
	root: import.meta.dirname,
	base: './',
	publicDir: false,
	build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
	define: { __BUILD_INFO__: JSON.stringify(readBuildInfo()) },
	plugins: [
		svelte({ configFile: false, compilerOptions: { runes: true } }),
		Icons({ compiler: 'svelte' })
	]
});
