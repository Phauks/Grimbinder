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

export const ASSIST_LABELS: Record<AssistKey, { label: string; description: string }> = {
	nightWalkthrough: {
		label: 'Walk me through the night',
		description:
			'Tonight as a checklist to tick off, with who wakes marked on the board. Off shows the night order alone.'
	},
	nightAnswers: {
		label: 'Work out night answers',
		description:
			'Town Crier, Flowergirl, Undertaker, Juggler, Gossip and Oracle answers from the grimoire and day log.'
	},
	infoSuggestions: {
		label: 'Suggest information',
		description: 'Washerwoman, Librarian, Investigator and similar steps list true options first.'
	},
	preDayReminders: {
		label: 'Pre-day reminders',
		description: 'After the night, list what to watch for today, like an unused Slayer shot.'
	},
	deathCause: {
		label: 'Ask how players died',
		description: 'Offer a cause when you mark someone dead. You can always set it later.'
	},
	deathReminderMarks: {
		label: 'Dead reminders mark players dead',
		description:
			'A Dead or Died Today reminder put on a living player marks them dead at once, with Undo.'
	},
	reviveReminderAsk: {
		label: 'Ask to revive',
		description: 'When an Alive reminder goes on a dead player, offer to bring them back.'
	},
	deadReminderAsk: {
		label: "Ask before a dead character's reminder",
		description:
			'When a reminder goes on the board for a character whose player is dead, confirm it first.'
	},
	flowReminderAsk: {
		label: 'Ask to take the earlier token off',
		description:
			"When a token that follows another goes on the same player, such as the Pixie's Has Ability after Mad, offer to take the earlier one off."
	},
	demonVotedButton: {
		label: 'Demon voted and Minion nominated buttons',
		description:
			'While a Flowergirl or Town Crier is in play, a button on their row of the day for their night answer.'
	},
	savantInfo: {
		label: 'Suggest Savant information',
		description:
			"One true and one false statement for the Savant, worked out from the grimoire, in the Savant seat's ⋯ menu, and offered before each Dawn."
	},
	playerClaims: {
		label: 'Log player claims',
		description:
			"Guesses on the Juggler's row of the day, Statement on the Gossip's and Guess on the Amnesiac's, also in their seat's ⋯ menu, for their answers."
	},
	trackNominations: {
		label: 'Track nominations',
		description:
			"Over the top left of a seat's token, whether the player nominated today and was nominated."
	},
	gameEndPrompts: {
		label: 'Game end prompts',
		description:
			'When a win condition is met, such as the Saint executed, list why and offer to end the game.'
	},
	dayAfterNight: {
		label: 'Open the day after End night',
		description: 'Open Day View'
	},
	stackReminders: {
		label: 'Stack duplicate reminders',
		description:
			'Show several copies of one reminder as a single token with a count. Off shows each copy.'
	},
	characterTokens: {
		label: 'Show characters as tokens',
		description:
			'When you show a player one character, such as You are, a big token with its name and ability. Off lists it as the script does.'
	},
	// Shown in Settings › Rules terms, not Storyteller settings: players use it too (Trevor).
	explainTerms: {
		label: 'Underline rules terms with glossary definitions',
		description:
			'A dotted underline on rules words such as poisoned, drunk or might, on every screen. Tap one for its definition. Off shows plain text.'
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
