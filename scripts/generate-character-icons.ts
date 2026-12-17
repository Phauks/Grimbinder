/**
 * Writes every character icon to `static/data/icons/` from Noto Emoji (Apache 2.0, Google,
 * via @iconify-json/noto): the character's emoji on a disc tinted in its team colour
 * (Trevor, 2026-12-17: characters are emoji only, look B "team tinted disc", Noto set).
 *
 * Each character gets the files `characterIcons` names for it: `<id>_g.svg` on a blue disc,
 * `<id>_e.svg` on a red one, and `<id>.svg` for a Traveller with no alignment yet (half blue,
 * half red), a Fabled (gold) or a Loric (green). `generic/` holds the same set per character
 * type, the face a homebrew character without an image of its own gets.
 * `src/lib/core/data/character-emoji.json` names each character's emoji.
 *
 * Usage: `npm run icons:characters` (writes). `scripts/scripts.test.ts` fails if the files on
 * disk are stale.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
	characterIcons,
	CHARACTER_TYPES,
	genericIcons,
	loadGameData,
	type CharacterIcons
} from '../src/lib/core/data/index.ts';
import { RULE_COLORS, TEAM_COLORS } from '../src/lib/ui/themes/team-colors.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'static', 'data');
export const ICONS_DIR = path.join(DATA, 'icons');
/** The emoji a homebrew character without an image of its own gets, whatever its type. */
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

function characterEmoji(): Record<string, string> {
	const file = path.join(ROOT, 'src', 'lib', 'core', 'data', 'character-emoji.json');
	return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
}

function gameData() {
	const read = (file: string): unknown => JSON.parse(readFileSync(path.join(DATA, file), 'utf8'));
	return loadGameData({
		roles: read('roles.json'),
		jinxes: read('jinxes.json'),
		nightsheet: read('nightsheet.json')
	});
}

type Disc = 'good' | 'evil' | 'split' | 'fabled' | 'loric';

/** How strongly the team colour tints the disc: the look Trevor picked, on a white base. */
const TINT = 0.25;
/** White, so the fixed team blue and red read as clear tints on any board background. */
const BASE = '#ffffff';
const COLOURS = {
	good: TEAM_COLORS['--good'],
	evil: TEAM_COLORS['--evil'],
	fabled: RULE_COLORS['--fabled'],
	loric: RULE_COLORS['--loric']
};

/** The tinted disc: an opaque base so it reads the same on any background, then the tint. */
function disc(kind: Disc): string {
	const ring = (colour: string, d: string) =>
		`<path d="${d}" fill="${colour}" fill-opacity="${TINT}" stroke="${colour}" stroke-width="5"/>`;
	const base = `<circle cx="100" cy="100" r="94" fill="${BASE}"/>`;
	if (kind === 'split') {
		return (
			base +
			ring(COLOURS.good, 'M100 6A94 94 0 0 0 100 194Z') +
			ring(COLOURS.evil, 'M100 6A94 94 0 0 1 100 194Z')
		);
	}
	return base + ring(COLOURS[kind], 'M100 6A94 94 0 1 0 100 194A94 94 0 1 0 100 6Z');
}

function emojiSvg(set: IconSet, name: string, kind: Disc): string {
	const icon = set.icons[name] ?? set.icons[set.aliases?.[name]?.parent ?? ''];
	if (!icon) throw new Error(`Not in @iconify-json/noto: ${name}`);
	const width = icon.width ?? set.width ?? 16;
	const height = icon.height ?? set.height ?? 16;
	const size = 116;
	const scale = size / Math.max(width, height);
	const x = 100 - (width * scale) / 2;
	const y = 100 - (height * scale) / 2;
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${disc(kind)}` +
		`<g transform="translate(${+x.toFixed(2)} ${+y.toFixed(2)}) scale(${+scale.toFixed(4)})">` +
		`${icon.body}</g></svg>\n`
	);
}

function discFor(which: keyof CharacterIcons, type: (typeof CHARACTER_TYPES)[number]): Disc {
	if (which === 'good') return 'good';
	if (which === 'evil') return 'evil';
	if (type === 'fabled' || type === 'loric') return type;
	return 'split';
}

/** Every icon file, by path under `static/data/icons/`, plus `index.json` naming their hash. */
export function generatedIcons(): Map<string, string> {
	const set = notoSet();
	const emoji = characterEmoji();
	const files = new Map<string, string>();
	const add = (
		icons: CharacterIcons | undefined,
		name: string,
		type: (typeof CHARACTER_TYPES)[number]
	) => {
		for (const [which, file] of Object.entries(icons ?? {}) as [keyof CharacterIcons, string][]) {
			files.set(file, emojiSvg(set, name, discFor(which, type)));
		}
	};
	for (const character of gameData().characters) {
		const name = emoji[character.id];
		if (!name) throw new Error(`No emoji for ${character.id} in character-emoji.json`);
		add(characterIcons(character), name, character.type);
	}
	for (const type of CHARACTER_TYPES) add(genericIcons(type), GENERIC_EMOJI, type);
	const hash = createHash('sha256');
	for (const [file, content] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
		hash.update(file).update(content);
	}
	files.set('index.json', `${JSON.stringify({ hash: hash.digest('hex').slice(0, 16) })}\n`);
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
