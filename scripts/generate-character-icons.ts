/**
 * Writes the pictures characters use to `static/data/icons/` from Noto Emoji (Apache 2.0, Google,
 * via @iconify-json/noto): `emoji/<name>.svg` are the ones a game's characters have and people
 * choose from for their own (`src/lib/core/data/icon-emoji.json`; Trevor, 2026-12-24), and
 * `generic/character.svg` is the face a character without an image gets.
 *
 * Usage: `npm run icons:characters` (writes). `scripts/scripts.test.ts` fails if the files on
 * disk are stale.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { emojiIcon, GENERIC_ICON, ICONS_PATH } from '../src/lib/core/data/index.ts';
import ICON_EMOJI from '../src/lib/core/data/icon-emoji.json' with { type: 'json' };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ICONS_DIR = path.join(ROOT, 'static', 'data', 'icons');
/** The emoji a character without an image of its own gets, whatever its type. */
const GENERIC_EMOJI = 'bust-in-silhouette';

interface IconSet {
	width?: number;
	height?: number;
	icons: Record<string, { body: string; width?: number; height?: number }>;
	aliases?: Record<string, { parent: string }>;
}

function notoSet(): IconSet {
	const file = fileURLToPath(import.meta.resolve('@iconify-json/noto/icons.json'));
	return JSON.parse(readFileSync(file, 'utf8')) as IconSet;
}

/** `sized` gives it a width and height too, which Firefox needs to draw it on a canvas. */
function emojiSvg(set: IconSet, name: string, sized = false): string {
	const icon = set.icons[name] ?? set.icons[set.aliases?.[name]?.parent ?? ''];
	if (!icon) throw new Error(`Not in @iconify-json/noto: ${name}`);
	const width = icon.width ?? set.width ?? 16;
	const height = icon.height ?? set.height ?? 16;
	const size = sized ? ` width="${width}" height="${height}"` : '';
	return `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${width} ${height}">${icon.body}</svg>\n`;
}

/** Every icon file, by path under `static/data/icons/`. */
export function generatedIcons(): Map<string, string> {
	const set = notoSet();
	const files = new Map<string, string>();
	files.set(GENERIC_ICON, emojiSvg(set, GENERIC_EMOJI));
	for (const name of Object.values(ICON_EMOJI).flat())
		files.set(emojiIcon(name).slice(ICONS_PATH.length + 1), emojiSvg(set, name, true));
	return files;
}

if (process.argv.includes('--write')) {
	const files = generatedIcons();
	rmSync(ICONS_DIR, { recursive: true, force: true });
	for (const [file, content] of files) {
		const target = path.join(ICONS_DIR, file);
		mkdirSync(path.dirname(target), { recursive: true });
		writeFileSync(target, content);
	}
	console.log(`Wrote ${files.size} files to ${ICONS_DIR}`);
}
