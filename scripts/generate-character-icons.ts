/**
 * Writes every character icon to `static/data/icons/` from Noto Emoji (Apache 2.0, Google,
 * via @iconify-json/noto): the character's emoji alone, `<edition>/<id>.svg` as
 * `characterIcon` names it (Trevor, 2026-12-17: characters are emoji only, in the Noto set;
 * no team colour around them, since a token's rim and word band show the team).
 * `generic/character.svg` is the face a homebrew character without an image of its own gets.
 * `src/lib/core/data/character-emoji.json` names each character's emoji.
 * `emoji/<name>.svg` are the ones people choose from for characters of their own
 * (`src/lib/core/data/icon-emoji.json`; Trevor, 2026-12-24).
 *
 * Usage: `npm run icons:characters` (writes). `scripts/scripts.test.ts` fails if the files on
 * disk are stale.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
	characterIcon,
	emojiIcon,
	collectionScripts,
	GENERIC_ICON,
	ICONS_PATH,
	loadScript,
	SCRIPT_COLLECTIONS,
	type Character
} from '../src/lib/core/data/index.ts';
import ICON_EMOJI from '../src/lib/core/data/icon-emoji.json' with { type: 'json' };
import { loadGameData } from '../src/lib/core/data/game-data.ts';
import { NIGHT_GAMES } from '../src/lib/core/one-night/rules.ts';

/**
 * Roles of games played without a script (One Night and Cheese Thief, Trevor 2026-12-18), which
 * get an emoji each as a game's own characters do: `character-emoji.json` names them
 * `<game>/<role>`, as `characterIcon` names a game's own character's icon.
 */
const TABLE_GAME_ROLES: readonly string[] = NIGHT_GAMES.flatMap((game) =>
	game.types.map((role) => `${game.id}/${role.id}`)
);

/**
 * Games of ours that are Workshop files, not in the app (Trevor, 2026-12-23: "All games are
 * workshop items"): their files name these pictures, so the app keeps them.
 */
const WORKSHOP_GAMES: readonly string[] = [
	'before-sunup',
	'pie-thief',
	'bar-the-doors',
	'last-orders'
];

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

/** `sized` gives it a width and height too, which Firefox needs to draw it on a canvas. */
function emojiSvg(set: IconSet, name: string, sized = false): string {
	const icon = set.icons[name] ?? set.icons[set.aliases?.[name]?.parent ?? ''];
	if (!icon) throw new Error(`Not in @iconify-json/noto: ${name}`);
	const width = icon.width ?? set.width ?? 16;
	const height = icon.height ?? set.height ?? 16;
	const size = sized ? ` width="${width}" height="${height}"` : '';
	return `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${width} ${height}">${icon.body}</svg>\n`;
}

/** Every icon file, by path under `static/data/icons/`, plus `index.json` naming their hash. */
export function generatedIcons(): Map<string, string> {
	const set = notoSet();
	const emoji = characterEmoji();
	const files = new Map<string, string>();
	const data = gameData();
	// Each game's own characters too, keyed `game/id` (Trevor, 2026-12-17: emoji for our games' roles).
	const ownGame = SCRIPT_COLLECTIONS.flatMap(collectionScripts).flatMap((script) =>
		(loadScript(script.json, data).script?.characters ?? []).filter((c) => c.game)
	);
	const key = (c: Character) => (c.game ? `${c.game}/${c.id}` : c.id);
	for (const character of [...data.characters, ...ownGame]) {
		const name = emoji[key(character)];
		const file = characterIcon(character);
		if (!name) throw new Error(`No emoji for ${key(character)} in character-emoji.json`);
		if (file) files.set(file, emojiSvg(set, name));
	}
	// Roles of games played without a script (One Night, Cheese Thief), keyed `game/role` too.
	const workshopRoles = Object.keys(emoji).filter((id) =>
		WORKSHOP_GAMES.includes(id.split('/')[0])
	);
	for (const role of [...TABLE_GAME_ROLES, ...workshopRoles]) {
		const name = emoji[role];
		if (!name) throw new Error(`No emoji for ${role} in character-emoji.json`);
		files.set(`${role}.svg`, emojiSvg(set, name));
	}
	// Those of the games on the Workshop, whose files name the app's own pictures.
	for (const [role, name] of Object.entries(emoji))
		if (role.includes('/')) files.set(`${role}.svg`, emojiSvg(set, name));
	files.set(GENERIC_ICON, emojiSvg(set, GENERIC_EMOJI));
	for (const name of Object.values(ICON_EMOJI).flat())
		files.set(emojiIcon(name).slice(ICONS_PATH.length + 1), emojiSvg(set, name, true));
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
