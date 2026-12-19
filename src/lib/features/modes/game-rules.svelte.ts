/**
 * A game's special rules changed on Character selection before it begins (Trevor, 2026-10-29:
 * "special rules implement into the character selection screen"; New game chose them until
 * then). The game keeps the rules itself (`Game.rules`, M103 step 2c) and in its script's
 * Bootlegger lines (`scriptForRules`), as a game started with them does; the screen opens again on the
 * new rules, since what it shows (duplicates, hidden characters, required characters) follows
 * from them.
 */
import { inPlayFor, scriptForRules, withRules, type SpecialRule } from '#lib/core/modes/index.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { scriptRules, scriptRulesCarrier } from '#lib/core/data/script-rules.ts';
import type { SetupGamePort } from '#lib/features/setup/game-port.ts';
import { setupSelection } from '#lib/features/setup/selection.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { findRule } from './custom-rules.svelte.ts';
import { gameRuleOf } from '#lib/core/modes/kept-files.ts';
import { specialRulesOf } from './game-mode.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';
import { readExtras, writeExtras } from './mode-extras.ts';
import { saveDraft } from './new-game-draft.ts';
import { switched, type SwitchChoices } from './rule-switches.ts';

/** Bumped as a game's rules change, so Character selection opens again on them. */
export const gameRules = $state({ version: 0 });

/** The rules a game has, switched as the Storyteller set them. */
export function rulesOf(ids: readonly string[], choices: SwitchChoices): SpecialRule[] {
	return ids.flatMap((id) => findRule(id) ?? []).map((r) => switched(r, choices));
}

export async function applyGameRules(
	port: SetupGamePort,
	ids: readonly string[],
	choices: SwitchChoices
): Promise<void> {
	const game = port.game;
	if (!game) return;
	const gameId = game.gameId;
	const record = readGameMode(gameId);
	// The game modes stacked on New game stay; only the game's special rules change here.
	const stacked = record?.stacked ?? [];
	const had = specialRulesOf(game);
	const rules = rulesOf(ids, choices);
	if (JSON.stringify(rules) === JSON.stringify(had)) return;
	const script = scriptForRules(game.script, [...stacked, ...had], [...stacked, ...rules]);
	if (JSON.stringify(script) !== JSON.stringify(game.script)) {
		if (!run(port, { type: 'ChangeScript', script })) return;
		// The Bootlegger carries the lines in play, as a game started with them has it
		// (startingRuleCharacters), and leaves with them unless the script lists it.
		const carrier = port.lookup ? scriptRulesCarrier(port.lookup) : undefined;
		if (carrier) {
			const has = ruleCharacterIds(game).includes(carrier.id);
			const lines = scriptRules(script.meta).length > 0;
			const listed = script.entries.some((e) => e.kind === 'official' && e.id === carrier.id);
			const characterId = carrier.id;
			if (lines && !has && !run(port, { type: 'AddRuleCharacter', characterId })) return;
			if (!lines && has && !listed) run(port, { type: 'RemoveRuleCharacter', characterId });
		}
	}
	// The game keeps its special rules (M103 step 2c): each one dropped leaves, each chosen goes in.
	for (const rule of had)
		if (!rules.some((r) => r.id === rule.id) && !run(port, { type: 'RemoveRule', ruleId: rule.id }))
			return;
	for (const rule of rules) {
		const kept = had.find((r) => r.id === rule.id);
		if (kept && JSON.stringify(kept) === JSON.stringify(rule)) continue;
		if (!run(port, { type: 'AddRule', rule: gameRuleOf(rule) })) return;
	}
	const base = modeOfRecord(record);
	const before = withRules(base, [...stacked, ...had]);
	const after = withRules(base, [...stacked, ...rules]);
	setupSelection.open(gameId, game.seating.length);
	// What a new rule always has in play goes in once, as at Start game (seedInPlay).
	const seeded = inPlayFor(before);
	for (const id of inPlayFor(after))
		if (!seeded.includes(id) && setupSelection.copies(id) === 0) setupSelection.setCopies(id, 1);
	// Hidden characters leave with the rule that added them.
	if (
		before.setup.pool?.kind === 'script-plus-hidden' &&
		after.setup.pool?.kind !== 'script-plus-hidden'
	) {
		for (const id of readExtras(gameId) ?? []) setupSelection.setCopies(id, 0);
		writeExtras(gameId, []);
	}
	// Back to New game keeps them for the next game, as it keeps the script.
	saveDraft({ ruleIds: [...ids], switchChoices: { ...choices } });
	// The screen opens the saved game again, so the new script must be saved first.
	await port.flush();
	gameRules.version++;
}

function run(port: SetupGamePort, command: Parameters<SetupGamePort['dispatch']>[0]): boolean {
	const result = port.dispatch(command);
	if (!result.ok) reportError(new Error(result.error.message), { area: 'setup' });
	return result.ok;
}
