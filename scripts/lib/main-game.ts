/** The part of a game's file that says how it is played, with the cards its rules name. */
export function mainGameRules(file: unknown): Record<string, unknown> {
	const { id, name, version, categories, game, infoTokens } = file as Record<string, unknown>;
	const rules = game as Record<string, unknown>;
	return { id, name, version, source: '', categories, ...rules, infoTokens };
}
