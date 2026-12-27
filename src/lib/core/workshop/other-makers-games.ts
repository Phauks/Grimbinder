/** The game the scripts on BotC Scripts are for. */
export const BOTC_SCRIPTS_GAME = 'botc';

/**
 * Games by other makers that Workshop items are for (converters, connectors, special rules) and the
 * app doesn't bring: their names, by the id those items' files give them.
 */
export const OTHER_MAKERS_GAMES: ReadonlyMap<string, string> = new Map([
	[BOTC_SCRIPTS_GAME, 'Blood on the Clocktower']
]);
