import { loadScript, type GameData } from '#lib/core/data/index.ts';
import { DEFAULT_GAME, gameCharacters } from '#lib/core/data/game-characters.ts';
import { gameLabData, withCustomCharacters, type LabData } from '#lib/core/lab/lab-game.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';

/**
 * The lab's characters (plan M63, Trevor 2026-11-05: "functionality available to test custom
 * characters"): the game's own ones (TPI's for Blood on the Clocktower, another game's as its
 * bundled scripts write them; Trevor 2026-12-18: the Character analyzer chooses its game), plus
 * the characters made in the Character builder on this device for that game, read as a
 * script's homebrew characters are, with their own jinxes.
 */
export function labData(official: GameData, game = DEFAULT_GAME): LabData {
	const base =
		game === DEFAULT_GAME ? official : gameLabData(official, gameCharacters(game, official));
	const saved = savedCharacters.list.filter((c) => (c.game ?? DEFAULT_GAME) === game);
	if (!saved.length) return base;
	const { script } = loadScript(
		[
			{ id: '_meta', name: '', ...(game === DEFAULT_GAME ? {} : { ruleset: game }) },
			...saved.map((c) => c.entry)
		],
		official
	);
	if (!script) return base;
	const homebrew = new Set(script.homebrew);
	return withCustomCharacters(
		base,
		script.characters.filter((c) => homebrew.has(c.id)),
		script.homebrewJinxes
	);
}
