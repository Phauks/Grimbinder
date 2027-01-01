import { sharedSeats, type SeatLayout, type SeatPoint } from '#lib/ui/seating/seat-layout.ts';
import type { StatsRoom } from '#lib/ui/seating/stats-room.ts';
import { reminderChip } from './player-reminders.ts';

/** The tray's height over its tokens, as the board's bank (GrimoireBoard `--tray-h`), in px. */
export const TRAY_EXTRA = 30;
/** Its gaps above and below inside the town, in px. */
const TRAY_GAPS = 16;
/**
 * How far the tray's handle, a tap target centred on the tray's top edge, reaches above it,
 * in px: the ring keeps clear of it too, so the seat at the foot is never under it (Trevor,
 * 2026-11-10).
 */
const HANDLE_OVER = 22;

/**
 * A player's ring of seats above the reminder tray docked at the town's foot (Trevor,
 * 2026-10-31: the Storyteller's bank's own tray) and the line of game info under it, `under` px
 * tall, as the board's ring keeps clear of its bank; a Public Town display has no tray (`tray`
 * false), only the line.
 * `ring` is the town above them, and `ringPoints` the seats in % of it; `points` are the same
 * seats in % of the whole town.
 */
export function ringAboveTray(
	{
		seats,
		layout,
		board,
		aspect,
		fit,
		tools,
		tray,
		under = 0,
		stats
	}: {
		seats: readonly { seatId: string }[];
		layout: SeatLayout;
		board: { width: number; height: number };
		aspect: number | undefined;
		fit: boolean;
		tools: { w: number; h: number } | undefined;
		tray: boolean;
		/** The line of game info at the town's foot, in px (TownInfoLine). */
		under?: number;
		/** The players' stats this grim shows under the names. */
		stats?: StatsRoom;
	},
	preferences: { tokenAppearance: { tokenScale: number; reminderScale: number } }
) {
	const scale = preferences.tokenAppearance.reminderScale;
	const chip = reminderChip(
		sharedSeats(seats, layout, board, aspect, fit, preferences, undefined, stats).size,
		scale
	);
	const trayH = chip + TRAY_EXTRA;
	const foot = (tray ? trayH + TRAY_GAPS + HANDLE_OVER : 0) + under;
	const ring = { width: board.width, height: Math.max(0, board.height - foot) };
	const { size, points: ringPoints } = sharedSeats(
		seats,
		layout,
		ring,
		aspect,
		fit,
		preferences,
		tools,
		stats
	);
	const points: SeatPoint[] =
		board.height > 0 && foot > 0
			? ringPoints.map((p) => ({ ...p, y: (p.y * ring.height) / board.height }))
			: ringPoints;
	return { chip, trayH, foot, ring, ringPoints, size, points };
}
