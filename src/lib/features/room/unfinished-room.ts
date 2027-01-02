/**
 * What the device that runs a room remembers of the game in it, so one its people left half way
 * keeps its room when something else is started (plan M259; Trevor, 2027-01-01: "Make sure that
 * players can save mid-game and return later?"). The room server holds the game for 30 days
 * (core/sync/unfinished-game.ts), and only this device has the key to run it again.
 */
import { UNFINISHED_MS } from '#lib/core/sync/unfinished-game.ts';
import type { PlayerView, ServerMessage } from '#lib/core/sync/room.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** A saved game or one with no Storyteller, by its id, or the open table. */
export interface RoomGame {
	kind: 'game' | 'party' | 'table';
	id?: string;
}

/**
 * As a screen that needs a room starts: the one it came with by its code, when this device runs it,
 * or the usual one, left with a game its people left half way unless that is `next`.
 */
export function resumeRoom(
	host: { bringBack(code: string): void; leaveUnfinished(next?: RoomGame): void },
	joined: string | undefined,
	next?: RoomGame
): void {
	if (joined) host.bringBack(joined);
	else host.leaveUnfinished(next);
}

/** What is noted beside the room's code and key. */
export interface RoomUse {
	/** The game going on in it; none between games. */
	playing?: RoomGame;
	/** When anyone else was last here (epoch ms). */
	seen?: number;
	/** When this device last was, with the game that goes on. */
	here?: number;
}

/** Whether a player's room has a game going on, and the name of one that comes without a script. */
export function gameGoing(
	view: Pick<PlayerView, 'party' | 'lobby' | 'gameId' | 'public' | 'ended'>
): { going: boolean; name?: string } {
	if (view.party) return { going: !view.party.lobby, name: view.party.file.name };
	if (view.lobby?.open)
		return view.lobby.table ? { going: true, name: t('open-table.title') } : { going: false };
	const now = view.public?.now;
	return { going: !!view.gameId && !!now && now.kind !== 'setup' && !view.ended };
}

export const useOnly = ({ playing, seen, here }: RoomUse): RoomUse => ({
	...(seen !== undefined && { seen }),
	...(here !== undefined && { here }),
	...(playing && { playing })
});

/** People who were here so lately are still playing together: they go on to the next game. */
const SAME_EVENING_MS = 3 * 60 * 60 * 1000;
/** Noted again only after this long, as the room says who is here on every change. */
const SEEN_EVERY_MS = 5 * 60 * 1000;

type HostView = Extract<ServerMessage, { type: 'host-view' }>;

/**
 * The room's use as its view has it now. `own` is this device's member in it, and `onBoard` the
 * saved game on its board while that goes on; a view doesn't say which game is saved here.
 */
export function useOf(
	before: RoomUse,
	view: Pick<HostView, 'party' | 'lobby' | 'present'>,
	{ own, onBoard, now }: { own: string; onBoard?: string | null; now: number }
): RoomUse {
	const others = view.present?.some((id) => id !== own);
	const noted = (last = 0) => (now - last > SEEN_EVERY_MS ? now : last);
	const { playing } = playingNow(before, view, onBoard);
	return useOnly({
		playing,
		seen: others ? noted(before.seen) : before.seen,
		here: playing && noted(before.here)
	});
}

function playingNow(
	{ playing }: RoomUse,
	{ party, lobby }: Pick<HostView, 'party' | 'lobby'>,
	onBoard: string | null | undefined
): Pick<RoomUse, 'playing'> {
	if (party) return party.lobby ? {} : { playing: { kind: 'party', id: party.kind } };
	if (lobby?.open) return lobby.table ? { playing: { kind: 'table' } } : {};
	if (onBoard === null) return {};
	if (onBoard !== undefined) return { playing: { kind: 'game', id: onBoard } };
	return playing ? { playing } : {};
}

/**
 * Whether the room stays with its game as `next` is started on this device, or none yet: back in
 * the Room from a game just now, it is still the same room. A saved game is on this device whatever
 * becomes of its room, so that is kept only for people who came to it.
 */
export function leftUnfinished(
	{ playing, seen, here }: RoomUse,
	now: number,
	next?: RoomGame
): boolean {
	const lately = (at: number | undefined) => at !== undefined && now - at < SAME_EVENING_MS;
	if (!playing || lately(seen) || (!next && lately(here))) return false;
	if (next?.kind === playing.kind && next.id === playing.id) return false;
	return playing.kind !== 'game' || seen !== undefined;
}

/** A room put by, with when that was. */
type PutBy = RoomUse & { code: string; putBy: number };
const MAX_PUT_BY = 20;

/** The rooms put by with this one first, without any the server has deleted by now. */
export function withPutBy<Room extends PutBy>(rooms: readonly Room[], room: Room): Room[] {
	const others = rooms.filter((r) => r.code !== room.code && room.putBy - r.putBy < UNFINISHED_MS);
	return [room, ...others].slice(0, MAX_PUT_BY);
}
