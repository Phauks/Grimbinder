/**
 * `npm run twitch:panel`: builds the viewer panel (programs/twitch-panel) and packs its files into
 * `build/twitch-panel.zip`, ready for Files on Twitch's console.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { build } from 'vite';
import { zipStored } from '../src/lib/core/record/zip.ts';

const root = join(import.meta.dirname, '..');
const built = join(root, 'build/twitch-panel');
const zip = `${built}.zip`;

await build({ configFile: join(root, 'programs/twitch-panel/vite.config.ts') });
const modified = new Date();
const files = readdirSync(built, { recursive: true, withFileTypes: true })
	.filter((entry) => entry.isFile())
	.map(({ parentPath, name }) => join(parentPath, name))
	.map((path) => ({
		name: relative(built, path).replaceAll('\\', '/'),
		data: new Uint8Array(readFileSync(path)),
		modified
	}));
writeFileSync(zip, Buffer.concat(zipStored(files)));
console.log(`${zip}: ${files.length} files`);
