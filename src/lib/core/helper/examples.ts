/**
 * What the Helper's model learns from: the smallest of our own Workshop games, and the one whose
 * characters use the most rules. Only the server reads these, so the app still brings neither
 * (Trevor, 2026-12-23: "All games are workshop items").
 */
import barTheDoors from '#lib/core/testing/games/bar-the-doors.game.json' with { type: 'json' };
import mafia from '#lib/core/testing/games/mafia.game.json' with { type: 'json' };
import werewolf from '#lib/core/testing/games/werewolf.game.json' with { type: 'json' };

interface ExampleGame {
	id: string;
	name: string;
	about: string;
	game: Readonly<Record<string, unknown>>;
}

/** Whole games in few words. */
export const EXAMPLE_GAMES: readonly ExampleGame[] = [werewolf, mafia];

/** A game's characters as its file writes them, to show how rules fit together. */
export const EXAMPLE_CHARACTERS: readonly Readonly<Record<string, unknown>>[] =
	barTheDoors.characters;
