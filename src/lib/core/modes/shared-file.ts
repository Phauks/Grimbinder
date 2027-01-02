/**
 * Shared files are data, never code (Trevor, 2026-12-17, from Tabletop Simulator, whose
 * Workshop mods are Lua scripts that run on every player's computer): a game, game mode, special
 * rule, script, character, character collection, art pack, background, achievements set, laurel,
 * info token set, theme, nomination clock, dice set or converter someone else made is read by the app's own
 * readers before it is published or lands in a Library, and nothing in it is ever run. ESLint
 * bans eval, new Function and string timers everywhere, so no reader can start running one.
 */
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import { readSoundPack } from '#lib/core/sound/sound-pack.ts';
import { achievementSetFile, readAchievementSet } from '#lib/core/achievements/achievement-set.ts';
import { readArtPack } from '#lib/core/art/art-pack.ts';
import { readInfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { laurelFile, readLaurelFile } from '#lib/core/frames/laurel-file.ts';
import { motionFile, readMotionFile } from '#lib/core/frames/motion-file.ts';
import { readThemeFile } from '#lib/core/themes/theme-file.ts';
import { readClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { readDiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
import { readConnectorFile } from '#lib/core/connectors/connector-file.ts';
import { readConverterFile } from '#lib/core/converters/converter-file.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { readGameParts } from '#lib/core/data/ruleset/read.ts';
import { loadScript } from '#lib/core/data/script.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { readBundleFile } from '#lib/core/workshop/bundle-file.ts';
import { readGameContents, typeIdsOf } from './game-contents.ts';
import { knownFor } from './games.ts';
import {
	readAnyGameFile,
	readGameModeFile,
	readSpecialRuleFile,
	upgradeFile,
	withRefreshHint
} from './kept-files.ts';
import { SHARED_KINDS, type SharedKind } from './shared-kinds.ts';
import { checkFileFields, isTableFile } from './validate.ts';

export { SHARED_KINDS, type SharedKind };

/** The file as this build reads it (upgraded to the current revision), or every problem found. */
export type SharedCheck = { ok: true; file: unknown } | { ok: false; issues: string[] };

const failed = (...issues: string[]): SharedCheck => ({ ok: false, issues });

/** A list of characters read as a script would read it: errors only. */
function checkCharacters(list: unknown[], data: GameData): string[] {
	const loaded = loadScript(list, data);
	return loaded.problems
		.filter((p) => p.severity === 'error')
		.map((p) => `${p.where}: ${p.message}`);
}

/**
 * Checks a shared file of `kind` with the app's own readers: the same check before it is
 * published and after it is downloaded. `known`: the main game's character ids, which its
 * modes and rules may name.
 */
export function checkSharedFile(
	kind: SharedKind,
	file: unknown,
	data: GameData,
	known?: ReadonlySet<CharacterId>
): SharedCheck {
	switch (kind) {
		case 'game-mode':
		case 'special-rule': {
			const ids = knownFor(file, known);
			const read =
				kind === 'game-mode' ? readGameModeFile(file, ids) : readSpecialRuleFile(file, ids);
			if (!read.ok) return read;
			return { ok: true, file: 'mode' in read ? read.mode : read.rule };
		}
		case 'game': {
			const up = upgradeFile(file);
			if (!up.ok) return up;
			if (!isObject(up.file) || typeof up.file.id !== 'string' || !isObject(up.file.game))
				return failed('(file): a game has an id and its game parts');
			if (isTableFile(up.file)) {
				const read = readAnyGameFile(up.file);
				return read.ok ? { ok: true, file: read.game } : read;
			}
			const issues = new Issues();
			readGameParts(up.file.game, 'game', issues, false);
			// What it holds: characters as a script writes them, scripts by id, cards as words.
			readGameContents(up.file, typeIdsOf(up.file.game.types), (path, message) =>
				issues.add(path, message)
			);
			checkFileFields(up.file, (path, message) => issues.add(path, message));
			return issues.list.length ? { ok: false, issues: withRefreshHint(issues.list) } : up;
		}
		case 'script': {
			if (!Array.isArray(file)) return failed('(file): a script is a list');
			// One for a game that isn't here: what it names can't be checked until that game is.
			const issues = loadScript(file, data).unknown ? [] : checkCharacters(file, data);
			return issues.length ? { ok: false, issues } : { ok: true, file };
		}
		case 'character': {
			if (!isObject(file)) return failed('(file): a character is an object');
			const issues = checkCharacters([file], data);
			return issues.length ? { ok: false, issues } : { ok: true, file };
		}
		case 'collection': {
			if (!isObject(file) || typeof file.id !== 'string' || typeof file.name !== 'string')
				return failed('(file): a collection has an id and a name');
			if (!Array.isArray(file.characters) || file.characters.length === 0)
				return failed('characters: must list at least one character');
			const issues = checkCharacters(file.characters, data);
			return issues.length ? { ok: false, issues } : { ok: true, file };
		}
		case 'bundle': {
			// The ids of other Workshop items, each checked as its own kind when it downloads.
			const read = readBundleFile(file);
			return read.ok ? { ok: true, file: read.file } : failed(`${read.where}: ${read.problem}`);
		}
		case 'art-pack': {
			// Pictures are links or image data, shown only as images; nothing in a pack is run.
			const read = readArtPack(file);
			return read.ok
				? { ok: true, file: read.pack }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'info-tokens': {
			// Cards are words and what they ask for, shown as text; nothing in a set is run.
			const read = readInfoTokenSet(file);
			return read.ok
				? { ok: true, file: read.set }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'background': {
			// A scene the app already draws and its settings, never a drawing of its own.
			const read = readBackgroundFile(file);
			return read.ok ? { ok: true, file: read.file } : failed(`${read.where}: ${read.problem}`);
		}
		case 'data-pack': {
			// Words and questions, shown as text; nothing in a pack is run.
			const read = readDataPack(file);
			return read.ok
				? { ok: true, file: read.pack }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'sound-pack': {
			// Recordings held in the file, only ever played as sound; nothing in a pack is run.
			const read = readSoundPack(file);
			return read.ok
				? { ok: true, file: read.pack }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'achievements': {
			// Each check is one of the app's own, read field by field; a set never holds code.
			const read = readAchievementSet(file);
			return read.ok
				? { ok: true, file: achievementSetFile(read.set) }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'laurel': {
			// The settings of a wreath the app draws itself, each within its limits.
			const read = readLaurelFile(file);
			return read.ok
				? { ok: true, file: laurelFile(read.laurel) }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'laurel-motion': {
			// The settings of a motion the app draws itself, each within its limits.
			const read = readMotionFile(file);
			return read.ok
				? { ok: true, file: motionFile(read.motion) }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'theme': {
			// Hex colours and the names of the app's own fonts and icons, never CSS or a link.
			const read = readThemeFile(file);
			if (read.ok) return { ok: true, file: read.theme };
			return failed(
				...(read.clashes?.map(
					(c) =>
						`colors: ${c.text.slice(2)} on ${c.background.slice(2)} is ${c.ratio.toFixed(2)}:1, under 4.5:1`
				) ?? [`${read.where ?? '(file)'}: ${read.problem}`])
			);
		}
		case 'dice-set': {
			// Colours and pictures, shown only as images; nothing in a set is run.
			const read = readDiceSetFile(file);
			return read.ok
				? { ok: true, file: read.set }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'nomination-clock': {
			// Two pictures held in the file, hex colours and numbers; nothing in a clock is run.
			const read = readClockFile(file);
			return read.ok
				? { ok: true, file: read.clock }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
		case 'connector': {
			// A link to a list of scripts our server fetches; each script is checked when listed.
			const read = readConnectorFile(file);
			return read.ok ? { ok: true, file: read.file } : failed(`${read.where}: ${read.problem}`);
		}
		case 'converter': {
			// Pairs of character ids, looked up when a script is converted.
			const read = readConverterFile(file);
			return read.ok
				? { ok: true, file: read.converter }
				: failed(`${read.where ?? '(file)'}: ${read.problem}`);
		}
	}
}
