/**
 * How much the app walks the Storyteller through the game (Trevor, 2026-10-15: "users can
 * control the handholding in settings ... power storytellers don't want to be walked
 * through the night"). Each kind of help is its own switch; there are no presets (Trevor:
 * "only granular tools").
 */
export const ASSIST_KEYS = [
	'nightWalkthrough',
	'nightAnswers',
	'infoSuggestions',
	'preDayReminders',
	'deathCause',
	'deathReminderMarks',
	'reviveReminderAsk',
	'deadReminderAsk',
	'flowReminderAsk',
	'demonVotedButton',
	'gameEndPrompts',
	'savantInfo',
	'playerClaims',
	'trackNominations',
	'dayAfterNight',
	'stackReminders',
	'characterTokens',
	'explainTerms'
] as const;
export type AssistKey = (typeof ASSIST_KEYS)[number];
export type Assistance = Record<AssistKey, boolean>;

/**
 * The help each game keeps for itself, in its own Settings tab (Trevor, 2026-12-18: "allow
 * games to get their own settings tab"): the night, day and reminder switches. Stacking
 * reminders and underlining rules terms are how this device shows things, for every game.
 */
export const GAME_ASSIST_KEYS: readonly AssistKey[] = ASSIST_KEYS.filter(
	(key) => key !== 'stackReminders' && key !== 'explainTerms'
);

export const ASSIST_LABELS: Record<AssistKey, { label: string; description?: string }> = {
	nightWalkthrough: {
		label: 'Walk me through the night',
		description: 'A checklist of who to wake.'
	},
	nightAnswers: {
		label: 'Work out night answers',
		description: 'For characters who learn something each night.'
	},
	infoSuggestions: {
		label: 'Suggest information',
		description: 'Lists true answers first.'
	},
	preDayReminders: {
		label: 'Morning reminders',
		description: 'What to watch for today.'
	},
	deathCause: {
		label: 'Ask how players died'
	},
	deathReminderMarks: {
		label: 'Dead reminders mark players dead'
	},
	reviveReminderAsk: {
		label: 'Ask to revive',
		description: 'When you put Alive on a dead player.'
	},
	deadReminderAsk: {
		label: "Ask before a dead character's reminder"
	},
	flowReminderAsk: {
		label: 'Ask to take the earlier token off'
	},
	demonVotedButton: {
		label: 'Vote and nomination token buttons',
		description: 'For characters who learn who voted or nominated.'
	},
	savantInfo: {
		label: 'Suggest two statements',
		description: 'One true and one false, before each dawn.'
	},
	playerClaims: {
		label: 'Log player claims',
		description: 'For guesses and statements made by day.'
	},
	trackNominations: {
		label: 'Track nominations'
	},
	gameEndPrompts: {
		label: 'Game end prompts',
		description: 'Asks to end the game when a team has won.'
	},
	dayAfterNight: {
		label: 'Open the day after End night'
	},
	stackReminders: {
		label: 'Stack duplicate reminders',
		description: 'Shows copies as one token with a count.'
	},
	characterTokens: {
		label: 'Show characters as tokens',
		description: 'Shows players a big token, not a line of text.'
	},
	// Shown in Settings › Rules terms, not Storyteller settings: players use it too (Trevor).
	explainTerms: {
		label: 'Underline rules terms',
		description: 'Press one for its definition.'
	}
};

/**
 * Help that works only from characters with this rule: a game's Settings tab shows it when one of
 * its characters has it (Trevor, 2026-12-18), so Werewolf has no switch for two statements.
 */
export const ASSIST_RULES = {
	nightAnswers: 'answers',
	infoSuggestions: 'learns',
	demonVotedButton: 'dayMark',
	savantInfo: 'dayClaim',
	playerClaims: 'dayClaim'
} as const satisfies Partial<Record<AssistKey, string>>;

/**
 * New Storytellers get every kind of help; each switch turns one off. Stacking reminders is
 * a way of showing them, not help, so it starts off (Trevor, 2026-10-16). Tracking nominations
 * is extra record-keeping, so it starts off too (Trevor, 2026-10-22: "make nomination tracking a
 * setting").
 */
export const DEFAULT_ASSISTANCE: Assistance = Object.fromEntries(
	ASSIST_KEYS.map((key) => [key, key !== 'stackReminders' && key !== 'trackNominations'])
) as Assistance;

/** Saved switches, with any missing or invalid ones taking their default. */
export function parseAssistance(raw: unknown): Assistance {
	const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const out: Assistance = { ...DEFAULT_ASSISTANCE };
	for (const key of ASSIST_KEYS) if (typeof input[key] === 'boolean') out[key] = input[key];
	return out;
}
