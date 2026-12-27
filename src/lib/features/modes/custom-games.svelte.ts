/**
 * Games people make themselves in the Game designer (Trevor, 2026-12-17: one builder makes games
 * and modes) or add from someone else, on the board or run by the app, kept on this device as custom modes and rules are (custom-rules.svelte.ts). A
 * stored game that no longer reads is dropped.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import {
	movedGame,
	setLibraryGames,
	type LibraryGame
} from '#lib/core/data/ruleset/moved-games.ts';
import {
	gameFileRuleset,
	gameScriptJson,
	gameScripts,
	isTableFile,
	type AnyGameFile,
	type GameFile,
	type GameScript,
	type TableFile
} from '#lib/core/modes/index.ts';
import { readAnyGameFile, stampRevision } from '#lib/core/modes/kept-files.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { itemTests } from './item-tests.svelte.ts';

const KEY = 'grim-games:custom-games:v1';

/**
 * New game's value for a game of one's own is `own:<id>`, so it never meets a bundled one's, and
 * `own:<id>:<script>` for a script it comes with (`script-choices.svelte.ts`).
 */
export const OWN_GAME = 'own:';

/** Whether the app once brought a game with this id, so no file may take it. */
export const isBuiltInGame = (id: string): boolean => movedGame(id) !== undefined;

function read(): AnyGameFile[] {
	const raw = readStored(KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((g) => {
		const parsed = readAnyGameFile(g);
		return parsed.ok && !isBuiltInGame(parsed.game.id) ? [parsed.game] : [];
	});
}

let list = $state.raw<AnyGameFile[]>(read());

/** The game that comes with the app, once its file has loaded (included-game.ts). */
let included = $state.raw<GameFile>();

/** Account sync's hook (game-files-sync.svelte.ts): told of every change made here. */
let onChange: ((before: readonly AnyGameFile[], next: readonly AnyGameFile[]) => void) | undefined;

function write(next: AnyGameFile[], { fromAccount = false } = {}) {
	const before = list;
	list = next;
	if (!fromAccount) onChange?.(before, next);
	// Storage blocked: the game stays for this visit only.
	writeStored(KEY, next.map(stampRevision));
}

export const customGames = {
	/** The games played on the board. */
	get list(): readonly GameFile[] {
		return list.filter((g): g is GameFile => !isTableFile(g));
	},
	/**
	 * The games on the board this device can play: the one that comes with the app, unless the
	 * Library has its own copy of it, then the Library's.
	 */
	get playable(): readonly GameFile[] {
		const own = this.list;
		return included && !own.some((g) => g.id === included?.id) ? [included, ...own] : own;
	},
	/** The game that comes with the app, whatever the Library has; none before its file loads. */
	get included(): GameFile | undefined {
		return included;
	},
	/** Brings in the game that comes with the app: never stored, listed in the Library or synced. */
	include(game: GameFile): void {
		included = game;
	},
	/** The games the app runs itself (of elections, one night), each played on its own screen. */
	get tables(): readonly TableFile[] {
		return list.filter(isTableFile);
	},
	/** Every game, whichever way it is played. */
	get all(): readonly AnyGameFile[] {
		return list;
	},
	/** Saves a checked game file, replacing one of the same id. */
	add(value: unknown, known?: ReadonlySet<CharacterId>) {
		const parsed = readAnyGameFile(value, known);
		if (!parsed.ok) return parsed;
		if (isBuiltInGame(parsed.game.id))
			return { ok: false as const, issues: ['id: is a built-in game; give your game its own id'] };
		write([...list.filter((g) => g.id !== parsed.game.id), parsed.game]);
		return parsed;
	},
	remove(id: string): void {
		write(list.filter((g) => g.id !== id));
		itemTests.set(id, undefined);
	},
	/** Shows the account's games here (account sync); never sent back. */
	show(next: AnyGameFile[]): void {
		write(next, { fromAccount: true });
	},
	/** Account sync follows every change made here. */
	onChange(listener: (before: readonly AnyGameFile[], next: readonly AnyGameFile[]) => void): void {
		onChange = listener;
	}
};

/** Each game's file as the rules read it, worked out once: a file never changes, only its place. */
const READ = new WeakMap<GameFile, LibraryGame>();
function asLibraryGame(file: GameFile): LibraryGame {
	let game = READ.get(file);
	if (!game) {
		game = {
			ruleset: gameFileRuleset(file),
			characters: file.characters ?? [],
			scripts: gameScripts(file).map((s) => ({ id: s.id, json: gameScriptJson(file, s) })),
			...(file === included ? { comesWithApp: true as const } : {})
		};
		READ.set(file, game);
	}
	return game;
}

setLibraryGames(() => customGames.playable.map(asLibraryGame));

/**
 * One of a game's own scripts as a script file. The app's own game is on every device, so its
 * scripts only name their characters: a shared one fits in one QR code.
 */
export function ownScriptJson(file: GameFile, script: GameScript): unknown[] {
	if (file !== included) return gameScriptJson(file, script);
	const { name, author } = script;
	return [{ id: '_meta', name, ...(author ? { author } : {}) }, ...script.characters];
}
