/**
 * What the board shows with the script's name (BoardInfoLine, BoardCorner), worked out
 * once so the Storyteller's board and every phone's grim show the same lines (Trevor,
 * 2026-10-24: the player grim must show "the same information in the bottom left"). The
 * board sends it to phones in the room's public state (public-projection.ts).
 */
import type { GameId } from '#lib/core/model/index.ts';
import type { PublicCorner, PublicPhase } from '#lib/core/sync/public-projection.ts';
import { CORNER_LINES, type CornerLine } from '#lib/core/sync/corner-lines.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { gameModeParts } from '#lib/features/game/game-mode-name.ts';

/**
 * The game's info, and the lines of it this device keeps off the board (Theme > Board; Trevor,
 * 2026-10-24). A spectator's board (`watching`) has no join code or Game time of its own.
 */
export function cornerLines(options: {
	gameId: GameId;
	/** The names of the game's special rules (`specialRulesOf`). */
	ruleNames: readonly string[];
	phase: PublicPhase;
	startedAt?: number;
	endedAt?: number;
	watchers: number;
	watching: boolean;
	/** The game being played, by name (rulesetOf). */
	game?: string;
	/** The script's version and the players line, as Game info gives them. */
	version?: string;
	players?: string;
}): PublicCorner {
	const { game, version, players, phase, startedAt, endedAt, watchers, watching } = options;
	const lines = preferences.current.cornerLines;
	const notHere: readonly CornerLine[] = watching ? ['join-code', 'game-time'] : [];
	const hidden = CORNER_LINES.filter((line) => !lines[line] || notHere.includes(line));
	return {
		...gameModeParts(options.gameId, options.ruleNames),
		...(game ? { game } : {}),
		...(version ? { version } : {}),
		...(players ? { players } : {}),
		phase,
		gameTime: {
			begun: phase.kind !== 'setup',
			...(startedAt !== undefined ? { startedAt } : {}),
			...(endedAt !== undefined ? { endedAt } : {})
		},
		...(lines.watchers && watchers > 0 ? { watchers } : {}),
		...(hidden.length ? { hidden } : {})
	};
}
