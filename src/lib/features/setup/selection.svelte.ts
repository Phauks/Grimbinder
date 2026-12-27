/**
 * The character selection being prepared for the bag: player count, copies of each
 * character and the Storyteller's stand-in choices. Kept on this
 * device (localStorage) so leaving the page or reloading never loses it; another game
 * starts a fresh selection, and the last few games' are kept, so going back to one (a town's
 * setup from the next town's) finds it as it was left.
 */
import { inPlace } from '#lib/ui/storage-slot.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import { MAX_SEATS } from '#lib/core/engine/index.ts';

export const MIN_SELECT_PLAYERS = 5;
/**
 * As many as the game allows (Trevor, 2026-10-18: stress tests go past 15 and 20). Beyond 15
 * the setup sheet's 15 column applies and the extra players are Travellers
 * (https://wiki.bloodontheclocktower.com/Setup); the bag check warns when they're missing.
 */
export const MAX_SELECT_PLAYERS = MAX_SEATS;
/** New game's most players for one game; towns sharing their players go to MAX_SEATS (Trevor, 2026-10-26). */
export const NEW_GAME_MAX_PLAYERS = 20;
const DEFAULT_PLAYERS = 8;
const KEY = 'grim-games:setup-selection';

export interface SelectionState {
	/** The game this selection is for. */
	gameId: string;
	players: number;
	selection: Record<CharacterId, number>;
	standIns: Record<CharacterId, CharacterId>;
	/**
	 * Selected characters kept in play (Trevor, 2026-10-19: "if you randomize, they will
	 * still be in play"; 2026-10-22: taps and Clear keep them too). Only ever selected ones.
	 */
	locked: CharacterId[];
	/**
	 * Bluffs kept in their set through Random bluffs, taps and Clear, one list per bluff set
	 * (Trevor, 2026-12-26: "Characters and bluffs should have identical button controls").
	 */
	bluffLocks: CharacterId[][];
}

function fresh(gameId: string, players = DEFAULT_PLAYERS): SelectionState {
	return {
		gameId,
		players,
		selection: {},
		standIns: {},
		locked: [],
		bluffLocks: []
	};
}

/** One game's selection as stored; none when it can't be read. */
function parse(value: unknown): SelectionState | undefined {
	if (!value || typeof value !== 'object') return undefined;
	const v = value as Partial<SelectionState>;
	if (typeof v.gameId !== 'string' || typeof v.players !== 'number') return undefined;
	return {
		...fresh(v.gameId, v.players),
		selection: { ...v.selection },
		standIns: { ...v.standIns },
		// Saved before locks existed: none locked.
		locked: Array.isArray(v.locked)
			? v.locked.filter((id): id is CharacterId => typeof id === 'string' && !!v.selection?.[id])
			: [],
		bluffLocks: Array.isArray(v.bluffLocks)
			? v.bluffLocks.map((set) =>
					Array.isArray(set) ? set.filter((id): id is CharacterId => typeof id === 'string') : []
				)
			: []
	};
}

/** How many other games' selections are kept: enough for every town of a game of several. */
const EARLIER_KEPT = 4;

let state = $state<SelectionState>(fresh(''));
/** The games left most recently, newest first. */
let earlier: SelectionState[] = [];
let loaded = false;

function load() {
	if (loaded) return;
	loaded = true;
	try {
		const raw = localStorage.getItem(inPlace(KEY));
		const value = (raw ? JSON.parse(raw) : undefined) as { earlier?: unknown } | undefined;
		const saved = parse(value);
		if (saved) state = saved;
		if (Array.isArray(value?.earlier)) earlier = value.earlier.flatMap((v) => parse(v) ?? []);
	} catch {
		// Storage blocked or unreadable: nothing kept.
	}
}

function save() {
	try {
		localStorage.setItem(inPlace(KEY), JSON.stringify({ ...state, earlier }));
	} catch {
		// Storage blocked or full: the selection still works for this visit.
	}
}

function clampPlayers(n: number): number {
	return Math.min(MAX_SELECT_PLAYERS, Math.max(MIN_SELECT_PLAYERS, Math.round(n)));
}

export const setupSelection = {
	get state(): SelectionState {
		return state;
	},
	/** Loads the saved selection for the game, or starts a fresh one for `players`. */
	open(gameId: string, players: number) {
		load();
		if (state.gameId === gameId) return;
		const kept = earlier.find((s) => s.gameId === gameId);
		earlier = [...(state.gameId ? [$state.snapshot(state)] : []), ...earlier]
			.filter((s) => s.gameId !== gameId)
			.slice(0, EARLIER_KEPT);
		state = kept ?? fresh(gameId, clampPlayers(players));
		save();
	},
	/** A game's selection as it was left, without opening it; none when it is no longer kept. */
	of(gameId: string): SelectionState | undefined {
		load();
		const found = state.gameId === gameId ? state : earlier.find((s) => s.gameId === gameId);
		return found && $state.snapshot(found);
	},
	setPlayers(n: number) {
		state.players = clampPlayers(n);
		save();
	},
	copies(id: CharacterId): number {
		return state.selection[id] ?? 0;
	},
	setCopies(id: CharacterId, n: number) {
		if (n <= 0) {
			delete state.selection[id];
			delete state.standIns[id];
			state.locked = state.locked.filter((x) => x !== id);
		} else state.selection[id] = n;
		save();
	},
	/**
	 * A tap on its card: chooses one copy, or takes out every copy (Trevor, 2026-12-17: the
	 * band's − takes one). `held` keeps a required or locked one in, saying why.
	 */
	tap(id: CharacterId, held: () => boolean) {
		if (!this.copies(id)) this.setCopies(id, 1);
		else if (!held()) this.setCopies(id, 0);
	},
	addCopy(id: CharacterId) {
		this.setCopies(id, this.copies(id) + 1);
	},
	/** The band's −: one copy fewer; the last one only as a tap would take it. */
	removeCopy(id: CharacterId, held: () => boolean) {
		const n = this.copies(id);
		if (n > 1 || (n === 1 && !held())) this.setCopies(id, n - 1);
	},
	replace(selection: Record<CharacterId, number>) {
		state.selection = { ...selection };
		for (const id of Object.keys(state.standIns)) {
			if (!state.selection[id]) delete state.standIns[id];
		}
		state.locked = state.locked.filter((id) => state.selection[id]);
		save();
	},
	setStandIn(id: CharacterId, shows: CharacterId) {
		state.standIns[id] = shows;
		save();
	},
	isLocked(id: CharacterId): boolean {
		return state.locked.includes(id);
	},
	/** Locks or unlocks a selected character for Random. */
	toggleLock(id: CharacterId) {
		if (state.locked.includes(id)) state.locked = state.locked.filter((x) => x !== id);
		else if (state.selection[id]) state.locked = [...state.locked, id];
		save();
	},
	bluffLocks(set: number): readonly CharacterId[] {
		return state.bluffLocks[set] ?? [];
	},
	setBluffLocks(set: number, ids: readonly CharacterId[]) {
		state.bluffLocks = Array.from({ length: Math.max(set + 1, state.bluffLocks.length) }, (_, i) =>
			i === set ? [...ids] : (state.bluffLocks[i] ?? [])
		);
		save();
	},
	/** A bluff set taken out: the later sets move down, their locks with them. */
	removeBluffSet(set: number) {
		state.bluffLocks = state.bluffLocks.filter((_, i) => i !== set);
		save();
	},
	/** The locked characters with their copies: what Random starts from. */
	lockedSelection(): Record<CharacterId, number> {
		return Object.fromEntries(
			state.locked.filter((id) => state.selection[id]).map((id) => [id, state.selection[id]])
		);
	},
	/** Takes out everything but the locked characters (Trevor, 2026-10-22: a lock holds). */
	clear() {
		state.selection = this.lockedSelection();
		for (const id of Object.keys(state.standIns)) {
			if (!state.selection[id]) delete state.standIns[id];
		}
		save();
	}
};
