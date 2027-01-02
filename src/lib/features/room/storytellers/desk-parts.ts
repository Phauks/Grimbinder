/**
 * What a Storyteller's device keeps of the open game beside its log, as flat records the others'
 * devices take up (core/sync/shared-desk.ts). `read` runs in an effect, so a part is told as it
 * changes; `keep` stores what another Storyteller changed, and shows it on the open `board`.
 */
import { parseSharedTimer } from '#lib/core/rules/day/day-timer.ts';
import type { Desk, DeskValue } from '#lib/core/sync/shared-desk.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { liveDayTimer } from '#lib/features/day/day-timer.svelte.ts';
import type { TownDay } from '#lib/features/day/timer-store.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { parseGameSettings } from '#lib/features/game-settings/game-settings.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import {
	bankCopies,
	parseBankCopies,
	parseReminderCopyIds,
	parseReminderSpots,
	reminderCopyIds,
	reminderSpots,
	seatLayouts
} from '#lib/features/board/device-notes.ts';
import {
	endedGames,
	nightViews,
	parseEndedGame,
	parseStageStarts,
	stageStarts
} from '#lib/features/board/game-progress.ts';
import {
	readGameMode,
	writeGameMode,
	type GameModeRecord
} from '#lib/features/modes/game-mode-store.ts';
import { keepTownsMode } from '#lib/features/modes/game-towns.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { untrack } from 'svelte';
import { parseSeatLayout } from '#lib/ui/seating/seat-layout.ts';
import type { RoomHost } from '../host.svelte.ts';
import { playerNominations } from '../player-nominations.svelte.ts';
import { ROLES_SHOWN_MS } from '../roles-shown.svelte.ts';

export interface DeskPart {
	/** Without one, the part is only changed on an open board. */
	read(board: Grimoire, host: RoomHost): DeskValue;
	keep(gameId: GameId, value: DeskValue, board: Grimoire | undefined, host: RoomHost): void;
}

const ticked = (ids: Iterable<string>) => Object.fromEntries([...ids].map((id) => [id, true]));

/** One thing that changes as a whole; empty while there is none. */
const whole = (one: unknown): DeskValue => (one === undefined ? {} : { one });

/**
 * What runs by the clock, such as the timer: sent with the sender's `now`, so a device whose clock
 * is off shows the same time left. What was heard is given back until this device changes it, as
 * the same moment reads otherwise on its own clock.
 */
class Clocked {
	#heard: { mine: string; value: DeskValue } | undefined;

	read(value: object | undefined): DeskValue {
		const mine = JSON.stringify(value) ?? '';
		if (this.#heard?.mine !== mine)
			this.#heard = { mine, value: whole(value && { ...value, now: Date.now() }) };
		return this.#heard.value;
	}

	/** How far this device's clock is ahead of the sender's. */
	ahead(value: DeskValue): number {
		const sent = (value.one as { now?: unknown } | undefined)?.now;
		return typeof sent === 'number' ? Date.now() - sent : 0;
	}

	heard(value: DeskValue, mine: object | undefined): void {
		this.#heard = { mine: JSON.stringify(mine) ?? '', value };
	}
}

const isTownDay = (day: unknown): day is TownDay =>
	typeof (day as TownDay | undefined)?.gameId === 'string' &&
	typeof (day as TownDay).number === 'number';

const ofGame = (gameId: GameId, day: TownDay | undefined) =>
	whole(day?.gameId === gameId ? day : undefined);

/** What is of the moment, on the device's one screen; the rest is stored with its game. */
const LIVE: readonly string[] = ['timer', 'town', 'nominations', 'roles', 'look'];

export const isLivePart = (part: string): boolean => LIVE.includes(part);

/** All of it for `open`; with no board on screen, as in setup, what one would open with. */
export function deskOf(
	parts: Record<string, DeskPart>,
	open: OpenGame,
	host: RoomHost,
	board = new Grimoire(open)
): Desk {
	return untrack(() =>
		Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part.read(board, host)]))
	);
}

/** Every part, for one room. */
export function deskParts(): Record<string, DeskPart> {
	const timer = new Clocked();
	const roles = new Clocked();
	const look = new Clocked();
	let uses = liveDayTimer.uses;
	let stood = liveDayTimer.untouched ? undefined : liveDayTimer.standing;
	/** The timer as somebody last left it, and not as a new day sets it on each device. */
	const standing = () => {
		if (liveDayTimer.uses !== uses) {
			uses = liveDayTimer.uses;
			stood = liveDayTimer.standing;
		}
		return stood;
	};
	const rolesOf = (host: RoomHost, gameId: GameId) =>
		host.rolesShown.gameId === gameId ? { until: host.rolesShown.until } : undefined;
	return {
		layout: {
			read: ({ layout }) => ({ ...layout }),
			keep(gameId, value, board) {
				seatLayouts.write(gameId, parseSeatLayout(value));
				if (board) board.layout = seatLayouts.read(gameId);
			}
		},
		spots: {
			read: (board) => board.reminderSpots,
			keep(gameId, value, board) {
				const spots = parseReminderSpots(value);
				reminderSpots.write(gameId, spots);
				if (board) board.reminderSpots = spots;
			}
		},
		copies: {
			read: (board) => ticked(board.copies),
			keep(gameId, value, board) {
				const copies = parseReminderCopyIds(Object.keys(value));
				reminderCopyIds.write(gameId, copies);
				if (board) board.copies = copies;
			}
		},
		bank: {
			read: (board) => Object.fromEntries(board.bankCopies),
			keep(gameId, value, board) {
				const copies = parseBankCopies(value);
				bankCopies.write(gameId, copies);
				if (board) board.bankCopies = copies;
			}
		},
		// The steps each ticked; which one each has open is their own.
		night: {
			read: (board) => ({ ...ticked(board.nightDone), day: board.nightDay }),
			keep(gameId, { day, ...steps }, board) {
				const night = typeof day === 'number' ? day : 0;
				const done = Object.keys(steps);
				nightViews.write(gameId, { ...nightViews.read(gameId), day: night, done });
				if (!board) return;
				board.nightDay = night;
				board.nightDone = done;
			}
		},
		starts: {
			read(board) {
				// Kept apart from what the board watches, and only set as these change.
				void [board.nightDone, board.game];
				const { game, nights } = stageStarts.read(board.game.gameId);
				return { ...nights, ...(game !== undefined && { game }) };
			},
			keep(gameId, { game, ...nights }) {
				stageStarts.keep(gameId, parseStageStarts({ game, nights }));
			}
		},
		ended: {
			read(board) {
				void board.endings;
				return board.game.gameId in endedGames.read()
					? { ended: endedGames.read()[board.game.gameId] }
					: {};
			},
			keep(gameId, value, board) {
				const ended = parseEndedGame(value.ended);
				endedGames.set(gameId, ended);
				savedGameChanges.changed(gameId);
				if (!board) return;
				board.open.setViewOnly(!!ended);
				board.endings++;
			}
		},
		settings: {
			read: (board) => ({ ...gameSettings.of(board.game.gameId) }),
			keep: (gameId, value) =>
				gameSettings.set(gameId, parseGameSettings(value, gameSettings.of(gameId)))
		},
		// The mode it is played in, which the log doesn't have.
		mode: {
			read: (board) => whole(readGameMode(board.game.gameId)),
			keep(gameId, { one }) {
				const record = one as GameModeRecord | undefined;
				if (typeof record?.modeId !== 'string' || !Array.isArray(record.stacked)) return;
				writeGameMode(gameId, record);
				keepTownsMode(gameId, record.modeId);
			}
		},
		timer: {
			read(board) {
				const last = standing();
				return timer.read(last?.day.startsWith(`${board.game.gameId}:`) ? last : undefined);
			},
			keep(_gameId, value) {
				const { day, timer: sent, adjusted } = (value.one ?? {}) as Record<string, unknown>;
				const shared = parseSharedTimer(sent);
				if (shared && typeof day === 'string') {
					const { startedAt, ...rest } = shared;
					liveDayTimer.goOn({
						day,
						adjusted: adjusted === true,
						timer: {
							...rest,
							...(startedAt !== undefined && { startedAt: startedAt + timer.ahead(value) })
						}
					});
					stood = liveDayTimer.standing;
				}
				uses = liveDayTimer.uses;
				timer.heard(value, stood);
			}
		},
		town: {
			read: (board, host) => ofGame(board.game.gameId, host.phase.town),
			keep: (_gameId, { one }, _board, host) => isTownDay(one) && host.phase.townCalled(one)
		},
		nominations: {
			read: (board) => ofGame(board.game.gameId, playerNominations.opened),
			keep: (_gameId, { one }) => isTownDay(one) && playerNominations.open(one.gameId, one.number)
		},
		roles: {
			read: (board, host) => roles.read(rolesOf(host, board.game.gameId)),
			keep(gameId, value, _board, host) {
				const until = (value.one as { until?: unknown } | undefined)?.until;
				host.rolesShown.goOn(
					gameId,
					typeof until === 'number' ? until + roles.ahead(value) - Date.now() : undefined
				);
				roles.heard(value, rolesOf(host, gameId));
			}
		},
		look: {
			read: (board, host) => {
				const { given } = host.seatLooks;
				return look.read(given?.gameId === board.game.gameId ? given : undefined);
			},
			keep(gameId, value, _board, host) {
				const { seatId, memberId, at } = (value.one ?? {}) as Record<string, unknown>;
				if (typeof seatId !== 'string' || typeof memberId !== 'string') return;
				if (typeof at !== 'number' || at + look.ahead(value) < Date.now() - ROLES_SHOWN_MS) return;
				host.seatLooks.allow({ gameId, seatId, memberId });
				look.heard(value, host.seatLooks.given);
			}
		}
	};
}
