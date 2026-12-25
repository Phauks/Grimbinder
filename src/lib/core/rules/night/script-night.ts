/**
 * A night's order for the whole script (Trevor, 2026-12-23: "show the night order for the whole
 * script, even those not in play"): the game's own steps as they are, and between them, in their
 * place on the sheet, every other character of the script that acts that night. Only to read:
 * the night the Storyteller runs keeps its own steps (`boardNightSteps`).
 */
import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
import { joinsGame } from '#lib/core/data/ruleset/ports.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Character, GameData } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Night } from '#lib/core/model/overrides.ts';
import type { Game } from '#lib/core/model/types.ts';
import { MAX_DEALT_PLAYERS } from '#lib/core/rules/setup/distribution.ts';
import { duskToDawn, stepHolders } from './board-steps.ts';
import { sheetStepId } from './copy-steps.ts';
import { nightOrder, noTeamInfo, type NightStep } from './night-order.ts';

/**
 * A step's place in the game: it wakes someone; everyone it would wake is dead; it is in play
 * but wakes no one (its ability is used, or waits for something); or no one has the character.
 */
export type ScriptNightState = 'wakes' | 'dead' | 'asleep' | 'notInPlay';

export interface ScriptNightRow {
	step: NightStep;
	state: ScriptNightState;
}

/** `steps` are the game's own for `night`, and `wakes` says which of them wake someone. */
export function scriptNight(
	game: Game,
	characters: CharacterLookup,
	night: Night,
	data: GameData,
	steps: readonly NightStep[],
	wakes: (step: NightStep) => boolean
): ScriptNightRow[] {
	const ruleset = rulesetOf(game.script);
	// A Traveller has a night step only once in play, as on the players' night order.
	const script = game.script.entries.flatMap((entry): Character[] => {
		const c = characters.get(entry.kind === 'custom' ? entry.character.id : entry.id);
		return c && !joinsGame(ruleset, c.type) ? [c] : [];
	});
	const { meta } = game.script;
	const sheet = duskToDawn(
		nightOrder({
			night,
			sheet: nightSheetOf(ruleset, data),
			official: data.byId,
			inPlay: [...script, ...steps.flatMap((s) => s.character ?? [])],
			players: MAX_DEALT_PLAYERS,
			customOrder: night === 'first' ? meta?.firstNight : meta?.otherNight,
			overrides: game.nightOrderOverrides,
			wholeSheet: true,
			...noTeamInfo(game.script)
		}).steps
	);
	const state = (step: NightStep): ScriptNightState => {
		if (wakes(step)) return 'wakes';
		const holders = stepHolders(game, step, characters);
		return holders.length > 0 && holders.every((s) => game.seats[s]?.dead) ? 'dead' : 'asleep';
	};
	const rows = steps.map((step): ScriptNightRow => ({ step, state: state(step) }));
	const before = new Set<string>();
	for (const step of sheet) {
		if (!rows.some((r) => sheetStepId(r.step) === step.id)) {
			const at = rows.findLastIndex((r) => before.has(sheetStepId(r.step)));
			// Minion info and Demon info belong to no one character: left out tonight, not absent.
			const missing = step.kind === 'marker' ? 'asleep' : 'notInPlay';
			rows.splice(at + 1, 0, { step, state: missing });
		}
		before.add(step.id);
	}
	return rows;
}
