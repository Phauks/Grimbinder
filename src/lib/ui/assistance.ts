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
		description: 'For the Undertaker, Oracle and others.'
	},
	infoSuggestions: {
		label: 'Suggest information',
		description: 'Lists true answers first.'
	},
	preDayReminders: {
		label: 'Morning reminders',
		description: 'What to watch for today, like an unused Slayer shot.'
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
		label: 'Ask to take the earlier token off',
		description: 'Like the Pixie’s Mad, once they have the ability.'
	},
	demonVotedButton: {
		label: 'Demon voted and Minion nominated buttons',
		description: 'For the Flowergirl and Town Crier.'
	},
	savantInfo: {
		label: 'Suggest Savant information',
		description: 'One true and one false, before each dawn.'
	},
	playerClaims: {
		label: 'Log player claims',
		description: 'For the Juggler, Gossip and Amnesiac.'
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
 * Help that works from these characters only, as its description says: a game's Settings tab
 * shows it when the game has one of them (Trevor, 2026-12-18), so Werewolf has no Savant switch.
 */
export const ASSIST_CHARACTERS: Partial<Record<AssistKey, readonly string[]>> = {
	nightAnswers: ['towncrier', 'flowergirl', 'undertaker', 'juggler', 'gossip', 'oracle'],
	infoSuggestions: ['washerwoman', 'librarian', 'investigator'],
	demonVotedButton: ['flowergirl', 'towncrier'],
	savantInfo: ['savant'],
	playerClaims: ['juggler', 'gossip', 'amnesiac']
};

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
