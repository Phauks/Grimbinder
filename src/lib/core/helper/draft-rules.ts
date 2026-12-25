/** What the Helper may write, and what a new game starts from: read by the app and the server. */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { GAME_MODE_FORMAT } from '#lib/core/modes/types.ts';
import { builderRules } from '#lib/core/rules/character-builder-rules.ts';

/** A rule about two characters at once, which a draft of one can't write. */
const LEFT_OUT: ReadonlySet<string> = new Set(['jinxes']);

/** The rule parts the Helper may write for a character of `game`. */
export const helperRules = (game: Ruleset) =>
	builderRules(game).filter((rule) => !LEFT_OUT.has(rule.key));

/** The parts of a game file the Helper doesn't write, which every draft starts from. */
export const NEW_GAME_FILE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	version: 1,
	sources: [],
	setup: {}
} as const;
