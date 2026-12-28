import { beforeNavigate, goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { page } from '$app/state';
import type { Game, GameId } from '#lib/core/model/index.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { parseSlowGame, type SlowGame } from '#lib/core/sync/slow-game.ts';
import { hostRoom } from '#lib/features/room/host-storage.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { setupSelection } from '#lib/features/setup/selection.svelte.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';
import { findMode } from './custom-modes.svelte.ts';
import { NEW_DRAFT, type DraftChoices } from './draft-choices.ts';
import { keepChoices } from './kept-choices.ts';
import type { RulesOff } from './script-rules.ts';
import { tableGame } from './table-games.ts';
import { forgetTownGroup, townGroupOf } from './town-groups.ts';

/**
 * What New game was set to when Start game was pressed, so Back from the start flow's next
 * step brings New game back as it was (Trevor, 2026-10-23: "back buttons so users can always
 * go back to those previous menus"). Device-only; overwritten by the next Start.
 */
export interface NewGameDraft {
	/** The game Start made, or one per town: dropped when Back returns before any begins. */
	gameIds?: GameId[];
	/** The game played on its own screen that was chosen, as the Game drop-down has it. */
	table?: string;
	/** New game was open over the Room, so Back returns there. */
	fromRoom?: boolean;
	/** The players seated when Back dropped the game, in order; none for an unnamed seat. */
	names?: (string | null)[];
	/** The script chosen, and Standard's player count (NewGame.svelte). */
	edition?: string;
	players?: number;
	/** The modes and rules picked (GameModesPanel.svelte): the first mode, the others, the rules. */
	modeId?: string;
	stackedModeIds?: string[];
	ruleIds?: string[];
	switchChoices?: Record<string, boolean>;
	/** The rules of the chosen script that were switched off (script-rules.ts). */
	rulesOff?: RulesOff;
	banned?: string[];
	allowed?: string[];
	modePlayers?: number;
	/** Each town's script and player count, for a mode of several towns. */
	townScripts?: string[];
	townPlayers?: number[];
	/** A draft mode's own settings (Sushi Buffet). */
	draftChoices?: DraftChoices;
	/** Played slowly, by text (the Pace card). */
	slow?: SlowGame;
}

const KEY = 'grim-games:new-game-draft:v1';
/** The hash New game reads to put the draft back. */
const BACK_HASH = '#back';

const strings = (v: unknown) =>
	Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined;
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** The last draft, read leniently: anything unreadable is left out. */
export function readDraft(): NewGameDraft {
	const raw = readStored(KEY);
	if (!raw || typeof raw !== 'object') return {};
	const r = raw as Record<string, unknown>;
	const switches =
		r.switchChoices && typeof r.switchChoices === 'object'
			? Object.fromEntries(
					Object.entries(r.switchChoices as Record<string, unknown>).filter(
						(e): e is [string, boolean] => typeof e[1] === 'boolean'
					)
				)
			: undefined;
	const off = r.rulesOff as { key?: unknown; ids?: unknown } | null | undefined;
	const offKey = text(off?.key);
	const offIds = strings(off?.ids);
	const draft: NewGameDraft = {
		gameIds: strings(r.gameIds) as GameId[] | undefined,
		table: text(r.table),
		fromRoom: r.fromRoom === true ? true : undefined,
		names: Array.isArray(r.names) ? r.names.map((n) => text(n) ?? null) : undefined,
		edition: text(r.edition),
		players: number(r.players),
		modeId: text(r.modeId),
		stackedModeIds: strings(r.stackedModeIds),
		ruleIds: strings(r.ruleIds),
		switchChoices: switches,
		rulesOff: offKey !== undefined && offIds ? { key: offKey, ids: offIds } : undefined,
		banned: strings(r.banned),
		allowed: strings(r.allowed),
		modePlayers: number(r.modePlayers),
		townScripts: strings(r.townScripts),
		townPlayers: Array.isArray(r.townPlayers)
			? r.townPlayers.flatMap((n) => number(n) ?? [])
			: undefined,
		draftChoices:
			r.draftChoices && typeof r.draftChoices === 'object'
				? { ...NEW_DRAFT, ...r.draftChoices }
				: undefined,
		slow: parseSlowGame(r.slow)
	};
	return Object.fromEntries(
		Object.entries(draft).filter(([, v]) => v !== undefined)
	) as NewGameDraft;
}

/** Adds to the draft; `fresh` starts a new one (the Start press). */
export function saveDraft(part: NewGameDraft, fresh = false): void {
	writeStored(KEY, { ...(fresh ? {} : readDraft()), ...part });
}

/** True when New game was opened by Back, over the Room too, so it should put the draft back. */
export function openedByBack(): boolean {
	return typeof location !== 'undefined' && (location.hash === BACK_HASH || !!page.state.back);
}

/**
 * Nothing of the game has happened yet: no character on a seat and no tile drawn. Back then
 * returns to the step before rather than to the board.
 */
export function notBegun(game: Game): boolean {
	return (
		Object.values(game.seats).every((s) => !s.characterId) &&
		Object.values(game.bag?.tiles ?? {}).every((t) => !t.drawnBySeat && !t.confirmed)
	);
}

/** Whether the game was started from the Room, so its first step's Back goes there. */
export function startedInRoom(gameId: GameId): boolean {
	const { gameIds, fromRoom } = readDraft();
	return !!fromRoom && !!gameIds?.includes(gameId);
}

/**
 * Back to where the game was chosen, as it was: New game's screen, or the Room with New game
 * over it. It takes the place of the step left, whose game may be gone.
 */
export async function reopenNewGame(inRoom: boolean): Promise<void> {
	if (inRoom) await goto(resolve('/room'), { replaceState: true, state: { back: true } });
	else
		await goto(`${resolve('/new-game')}${BACK_HASH}` as ResolvedPathname, { replaceState: true });
}

/**
 * Where a game on its own screen was chosen: the Room when New game was open over it, else New
 * game. `opened` is the screen it is set up on.
 */
export function tableStart(opened: string): { inRoom: boolean; open: () => void } {
	const { table, fromRoom } = readDraft();
	const here = (value: string) => tableGame(value)?.screen() === opened;
	const inRoom = !!fromRoom && !!table && here(table);
	return {
		inRoom,
		open: () => {
			// Set up again after a game, or opened from a link: New game shows this game all the same.
			if (!table || !here(table)) {
				const value = customGames.tables.map((game) => `${OWN_GAME}${game.id}`).find(here);
				saveDraft({ table: value }, true);
			}
			void reopenNewGame(inRoom);
		}
	};
}

/** The games Back dropped on this visit, whose screens can still be in the browser's history. */
const dropped = new Set<string>();

/**
 * The browser's Back past the screens of a game Back dropped, on to the one before them. Call it
 * while the screen Back returned to starts.
 */
export function skipDropped(): void {
	beforeNavigate((navigation) => {
		if (navigation.type !== 'popstate' || !dropped.has(navigation.to?.params?.gameId ?? '')) return;
		const { delta } = navigation;
		navigation.cancel();
		// Cancelling puts this screen's own entry back first, which is done at the next popstate.
		addEventListener('popstate', () => history.go(delta + Math.sign(delta)), { once: true });
	});
}

/** The unstarted games Start made, every town's; none once any of them began. */
async function unstarted(gameId: GameId): Promise<OpenGame[]> {
	const { gameIds = [] } = readDraft();
	if (!gameIds.includes(gameId)) return [];
	const data = await loadOfficialData();
	const opened = await Promise.all(gameIds.map((id) => OpenGame.open(data, id)));
	const games = opened.filter((open) => open !== undefined);
	return games.every((open) => notBegun(open.game)) ? games : [];
}

/**
 * Back from the first step: the unstarted game Start made is dropped, so none piles up, and what
 * was chosen for it waits for the next one (kept-choices.ts).
 */
export async function backToNewGame(gameId: GameId, players: number): Promise<void> {
	const inRoom = startedInRoom(gameId);
	const group = townGroupOf(gameId);
	// Character selection's count, for the next game New game starts (Trevor, 2026-10-28). Towns
	// with players of their own each keep their count instead.
	if (group && !findMode(group.modeId)?.setup.towns?.samePlayers)
		saveDraft({
			townPlayers: group.gameIds.map((id) => setupSelection.of(id)?.players ?? players)
		});
	else saveDraft({ players, modePlayers: players });
	const games = await unstarted(gameId);
	if (games.length) {
		// Loaded here: it brings the room's server code, which New game doesn't need to open.
		const { forgetGame } = await import('#lib/features/game/forget-game.ts');
		keepChoices(games);
		const { seating, seats } = games[0].game;
		saveDraft({ names: seating.map((id) => seats[id]?.playerName ?? null) });
		if (group) forgetTownGroup(group.groupId);
		for (const { game } of games) {
			dropped.add(game.gameId);
			// Everyone in its room stays for the next game.
			hostRoom.takeBack(game.gameId);
			await forgetGame(game.gameId);
		}
	}
	await reopenNewGame(inRoom);
}
