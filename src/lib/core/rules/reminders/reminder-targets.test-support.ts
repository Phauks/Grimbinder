import type { CharacterId } from '#lib/core/data/types.ts';
import { testGameRules } from '#lib/core/testing/game-data.ts';
import type { CharacterTargets } from './reminder-targets.ts';

/** The official characters' token rules, by character id. */
export const REMINDER_TARGETS: Readonly<Record<CharacterId, CharacterTargets>> = Object.fromEntries(
	[...testGameRules()].flatMap(([id, rules]) =>
		rules.reminderTargets ? [[id, { labels: rules.reminderTargets }]] : []
	)
);
