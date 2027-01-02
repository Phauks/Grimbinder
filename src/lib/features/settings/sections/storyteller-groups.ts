import type { GameFeature } from '#lib/core/data/ruleset/features.ts';
import type { AssistKey } from '#lib/ui/assistance.ts';

/** Storyteller settings under plain headings (Trevor, 2026-10-17); Setup and the bag draw's own settings sit between Night and Day,
 * and the reminder switches have their own heading after Day (Trevor, 2026-11-06).
 * Setup reminders and setup and jinx warnings are always on (Trevor, 2026-10-20). */
export const STORYTELLER_GROUPS = {
	night: ['nightWalkthrough', 'nightAnswers', 'infoSuggestions', 'characterTokens'],
	day: [
		'dayAfterNight',
		'preDayReminders',
		'deathCause',
		'demonVotedButton',
		'savantInfo',
		'playerClaims',
		'trackNominations',
		'gameEndPrompts'
	],
	reminders: ['deathReminderMarks', 'reviveReminderAsk', 'deadReminderAsk', 'flowReminderAsk'],
	board: ['stackReminders']
} as const satisfies Record<string, readonly AssistKey[]>;

/** What a game needs for a switch to do anything in it (Trevor, 2027-01-02). */
export const ASSIST_NEEDS: Partial<Record<AssistKey, GameFeature>> = {
	nightWalkthrough: 'night',
	nightAnswers: 'night',
	infoSuggestions: 'night',
	dayAfterNight: 'night',
	deathCause: 'death',
	demonVotedButton: 'vote',
	trackNominations: 'nominations'
};
