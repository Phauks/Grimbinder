import { loadScript, type GameData } from '#lib/core/data/index.ts';
import { DEFAULT_GAME, gameCharacterEntries } from '#lib/core/data/game-characters.ts';
import { gameLabData, withCustomCharacters, type LabData } from '#lib/core/lab/lab-game.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';

/**
 * The lab's characters (plan M63, Trevor 2026-11-05: "functionality available to test custom
 * characters"): the game's own ones (Trevor 2026-12-18: the Character analyzer chooses its game), plus
 * the characters made in the Character builder on this device for that game, read as a
 * script's homebrew characters are, with their own jinxes.
 */
export function labData(official: GameData, game = DEFAULT_GAME): LabData {
	const read = (entries: readonly unknown[]) =>
		loadScript([{ id: '_meta', name: '', ruleset: game }, ...entries], official).script;
	const whole = game === DEFAULT_GAME ? undefined : read([...gameCharacterEntries(game).values()]);
	const base = whole ? gameLabData(official, whole.characters, whole.homebrewJinxes) : official;
	const saved = savedCharacters.list.filter((c) => (c.game ?? DEFAULT_GAME) === game);
	if (!saved.length) return base;
	const script = read(saved.map((c) => c.entry));
	if (!script) return base;
	const homebrew = new Set(script.homebrew);
	return withCustomCharacters(
		base,
		script.characters.filter((c) => homebrew.has(c.id)),
		script.homebrewJinxes
	);
}
