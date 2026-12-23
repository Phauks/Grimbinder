/**
 * Whether a room's game has Pro, and whose plan it is. Pro's features reach everyone in a game
 * (Trevor, 2026-12-22: "All Pro functionality extends to all players in a game. As long as 1 pro
 * player is playing, functionality will exist"), and stay for ten minutes after the last Pro
 * member goes, so a dropped phone has time to come back (Trevor's pick, the same day). The room
 * server alone knows whose plan it is; devices hear only that the game has Pro.
 */

/** How long a game keeps Pro once no Pro member is playing. */
export const PRO_GRACE_MS = 10 * 60 * 1000;

/** What a room keeps of its Pro; empty while the game has none. */
export interface RoomPro {
	/** The account whose plan the game has. */
	payer?: string;
	/** Nobody with Pro is playing: when the game loses it. */
	until?: number;
}

/** Whether the game has Pro at `now`. */
export function hasPro(pro: RoomPro | undefined, now: number): boolean {
	return pro?.payer !== undefined && (pro.until === undefined || now < pro.until);
}

/**
 * The room's Pro once `paying`, the accounts with a plan playing now, are who they are. The one
 * whose plan it is keeps it while they play; then it passes to the next, or runs out.
 */
export function followPaying(
	pro: RoomPro | undefined,
	paying: readonly string[],
	now: number
): RoomPro {
	const payer = pro?.payer !== undefined && paying.includes(pro.payer) ? pro.payer : paying[0];
	if (payer !== undefined) return { payer };
	if (!hasPro(pro, now)) return {};
	return { payer: pro?.payer, until: pro?.until ?? now + PRO_GRACE_MS };
}
