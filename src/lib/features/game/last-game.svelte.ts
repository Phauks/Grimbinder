/**
 * The game this device had open last, whichever way it was played (Trevor, 2026-11-06: the
 * last active game at the top of the sidebar): the newest of the games Join game lists, so
 * the two never disagree. A Storyteller's saved game still being played (newest save), a
 * room this phone joined (when it last opened it), a players-only town (when /play last
 * showed it) or a game played without a board still going on this device (when it last moved
 * on).
 */
import { resolve } from '$app/paths';
import type { UnreadableGame } from '#lib/core/engine/persistence.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { scriptLogo } from '#lib/core/data/script-logo.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { storytellerGameLine, storytellerGames } from '#lib/features/game/storyteller-games.ts';
import { localTownVisits } from '#lib/features/player/local-town-visits.svelte.ts';
import type { PlayersOnlyGame } from '#lib/features/player/players-only-games.svelte.ts';
import { recentRoomWhen } from '#lib/features/room/recent-room-when.ts';
import { recentRooms } from '#lib/features/room/recent-rooms.ts';
import { tablePlays, type TablePlay } from '#lib/features/history/table-plays.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { shownRoomCode } from '#lib/ui/streamer-mode.ts';

export type LastGame =
	| {
			kind: 'storyteller';
			at: number;
			gameId: GameId;
			name?: string;
			logo?: string;
			/** The special rules it plays by, for its mode's name (game-mode-name.ts). */
			ruleNames: readonly string[];
			line: string;
	  }
	| { kind: 'room'; at: number; code: string; town: boolean; slow?: true; name?: string }
	| { kind: 'local'; at: number; game: PlayersOnlyGame; line: string }
	| { kind: 'table'; at: number; play: TablePlay; name: string; href: string };

async function storytellerCandidates(): Promise<LastGame[]> {
	const games = await storytellerGames();
	unreadable = games.unreadable;
	const { all, ended } = games;
	return all
		.filter((g) => !ended[g.gameId])
		.map((g) => ({
			kind: 'storyteller',
			at: g.savedAt,
			gameId: g.gameId,
			...(g.scriptName ? { name: g.scriptName } : {}),
			...(g.scriptLogo ? { logo: g.scriptLogo } : {}),
			ruleNames: g.ruleNames ?? [],
			line: storytellerGameLine(g.gameId, g.days, g.seatCount, g.dayFirst)
		}));
}

const roomCandidates = (): LastGame[] =>
	recentRooms().map((room) => ({
		kind: 'room',
		at: room.at,
		code: room.code,
		town: !!room.town,
		...(room.slow ? { slow: true as const } : {}),
		...(room.script ? { name: room.script } : {})
	}));

async function localCandidates(): Promise<LastGame[]> {
	const visits = localTownVisits();
	// Every screen asks this, so the towns only download on a device that has opened one.
	if (!visits.length) return [];
	const [{ keptLocalTown }, { playersOnlyGames, playersOnlyLine, readPlayersOnlyGames }] =
		await Promise.all([
			import('#lib/features/player/local-town.svelte.ts'),
			import('#lib/features/player/players-only-games.svelte.ts')
		]);
	// The scripts and characters are only read when there is a town to name.
	if (!visits.some((v) => keptLocalTown(v.key)?.seats.length)) return [];
	await readPlayersOnlyGames();
	return playersOnlyGames().map((game) => ({
		kind: 'local',
		at: game.visit.at,
		game,
		line: playersOnlyLine(game.seats, game.dead)
	}));
}

async function tableCandidates(): Promise<LastGame[]> {
	const plays = tablePlays();
	// Every screen asks this, so the games only download when there is one to name.
	if (!plays.length) return [];
	const { tablePlayRow } = await import('#lib/features/history/table-play-links.ts');
	return plays.flatMap((play) => {
		const row = tablePlayRow(play);
		return row ? [{ kind: 'table' as const, at: play.at, play, ...row }] : [];
	});
}

/** Which game it is, and when it was last played: hiding lasts until it is played again. */
export function lastGameId(game: LastGame): string {
	const id =
		game.kind === 'storyteller'
			? game.gameId
			: game.kind === 'room'
				? game.code
				: game.kind === 'table'
					? game.play.game
					: game.game.visit.key;
	return `${game.kind}:${id}:${game.at}`;
}

const HIDDEN_KEY = 'grim-games:last-game-hidden';

let current = $state.raw<LastGame | undefined>();
let all = $state.raw<readonly LastGame[] | undefined>();
let unreadable = $state.raw<readonly UnreadableGame[]>([]);
let running: Promise<void> | undefined;

async function find(): Promise<void> {
	try {
		const [storyteller, local, table] = await Promise.all([
			storytellerCandidates(),
			localCandidates(),
			tableCandidates()
		]);
		all = [...storyteller, ...roomCandidates(), ...local, ...table].sort((a, b) => b.at - a.at);
		const [newest] = all;
		// Hidden from the menu (its ⋯ Hide): nothing shows until another game is played.
		current = newest && readStored(HIDDEN_KEY) === lastGameId(newest) ? undefined : newest;
	} catch (e) {
		reportError(e, { area: 'grimoire', notify: false });
		// Nothing found, rather than still looking.
		all ??= [];
	}
}

export const lastGame = {
	/** The last value found, kept while a refresh runs so the menu shows it at once. */
	get current(): LastGame | undefined {
		return current;
	},
	/** Every game to go back to, newest first, for Your games; undefined until looked for. */
	get all(): readonly LastGame[] | undefined {
		return all;
	},
	/** Saved games this build can't open, to delete. */
	get unreadable(): readonly UnreadableGame[] {
		return unreadable;
	},
	/** Looks again, as the lists may have changed (a game left, saved or ended). */
	refresh(): Promise<void> {
		const run = (running ??= find().finally(() => (running = undefined)));
		return run;
	},
	/** Takes it off the menu and Home until it, or another game, is played again. */
	hide(game: LastGame): void {
		writeStored(HIDDEN_KEY, lastGameId(game));
		current = undefined;
	}
};

/** Where the game opens, for a link; a players-only town opens through `openLastGame`. */
export function lastGameHref(game: LastGame): string | undefined {
	if (game.kind === 'storyteller') return resolve('/game/[gameId]', { gameId: game.gameId });
	if (game.kind === 'room')
		return game.town
			? resolve('/town/[code]', { code: game.code })
			: resolve('/join/[code]', { code: game.code });
	if (game.kind === 'table') return game.href;
	return undefined;
}

export async function openLastGame(game: LastGame): Promise<void> {
	if (game.kind !== 'local') return;
	const { openPlayersOnly } = await import('#lib/features/player/open-players-only.ts');
	await openPlayersOnly(game.game.script, game.game.source);
}

/** The card's name, logo and lines. */
export function lastGameCard(
	game: LastGame,
	when: Intl.DateTimeFormat
): { name: string | undefined; logo?: string; line: string; when: string } {
	const at = when.format(game.at);
	if (game.kind === 'storyteller')
		return {
			name: game.name,
			...(game.logo ? { logo: game.logo } : {}),
			line: game.line,
			when: at
		};
	if (game.kind === 'room')
		return {
			name: game.name,
			line: shownRoomCode(game.code),
			when: recentRoomWhen(game, when)
		};
	if (game.kind === 'table')
		return {
			name: game.name,
			line: t('common.players', { count: game.play.players }),
			when: at
		};
	const logo = scriptLogo(game.game.script);
	return {
		name: game.game.script.name,
		...(logo ? { logo } : {}),
		line: game.line,
		when: at
	};
}
