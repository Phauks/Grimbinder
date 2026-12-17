/**
 * The parts of a game, part by part, for the format guide and the Mode builder (Trevor,
 * 2026-12-17: one builder for games and modes, "designed modularly to enable removing or adding
 * parts as necessary"). Each is drawn from its spec in `data/ruleset/parts/`, so a part added
 * there appears here with no further work.
 */
import { GAME_PARTS, type GamePartKey } from '#lib/core/data/ruleset/parts/index.ts';
import type { GuideSection } from './guide-fields.ts';
import { gamePartSection } from './setup-guide.ts';

export const GAME_GUIDE_SECTIONS: GuideSection[] = (Object.keys(GAME_PARTS) as GamePartKey[]).map(
	gamePartSection
);

/** Whether a whole game must set the part (it has no fallback). */
export const requiredGamePart = (part: string): boolean =>
	part in GAME_PARTS && GAME_PARTS[part as GamePartKey].fallback === undefined;
