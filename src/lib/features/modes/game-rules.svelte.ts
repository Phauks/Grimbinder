/**
 * A game's special rules changed on Character selection before it begins (Trevor, 2026-10-29:
 * "special rules implement into the character selection screen"; New game chose them until
 * then). The game keeps the rules itself (`Game.rules`, M103 step 2c) and in its script's
 * Bootlegger lines (`scriptForRules`), as a game started with them does; the screen opens again on the
 * new rules, since what it shows (duplicates, hidden characters, required characters) follows
 * from them.
 */
import {
	inPlayFor,
	scriptForRules,
	withRules,
	type SpecialRule,
	type StackedPick
} from '#lib/core/modes/index.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import {
	ownScriptText,
	scriptRulesCarrier,
	setScriptText,
	startingRuleCharacters
} from '#lib/core/data/script-rules.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import type { SetupGamePort } from '#lib/features/setup/game-port.ts';
import { setupSelection } from '#lib/features/setup/selection.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { findRule } from './custom-rules.svelte.ts';
import { gameRuleOf } from '#lib/core/modes/kept-files.ts';
import { picksOf, specialRulesOf } from './game-mode.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';
import { readExtras, writeExtras } from './mode-extras.ts';
import { saveDraft } from './new-game-draft.ts';
import { switched, type SwitchChoices } from './rule-switches.ts';
import { rulesFromScripts, rulesKey, SCRIPT_TEXT } from './script-rules.ts';

/** Bumped as a game's rules change, so Character selection opens again on them. */
export const gameRules = $state({ version: 0 });

/** The lines the game's modes and special rules put among its script's own. */
const addedLines = (picks: readonly StackedPick[]): string[] =>
	picks.flatMap((p) => p.setup.text ?? []);

/** The rules the game's script brought, on or off (script-rules.ts). */
export function gameScriptRules(game: Pick<Game, 'gameId' | 'rules' | 'script'>): SpecialRule[] {
	return rulesFromScripts([game.script.meta], rulesetOf(game.script), addedLines(picksOf(game)));
}

/** The ids of the rules on in a game: its script's own lines, then the rules it keeps. */
export function gameRuleIds(game: Pick<Game, 'gameId' | 'rules' | 'script'>): string[] {
	const text = ownScriptText(game.script.meta, addedLines(picksOf(game)));
	return [
		...(text.on && text.lines.length ? [SCRIPT_TEXT] : []),
		...specialRulesOf(game).map((r) => r.id)
	];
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
	const brought = gameScriptRules(game);
	const rules = ids
		.flatMap((id) => brought.find((r) => r.id === id) ?? findRule(id) ?? [])
		.filter((r) => r.id !== SCRIPT_TEXT)
		.map((r) => switched(r, choices));
	const meta =
		game.script.meta &&
		setScriptText(game.script.meta, ids.includes(SCRIPT_TEXT), addedLines([...stacked, ...had]));
	if (JSON.stringify(rules) === JSON.stringify(had) && meta === game.script.meta) return;
	const own = meta ? { ...game.script, meta } : game.script;
	const script = scriptForRules(own, [...stacked, ...had], [...stacked, ...rules]);
	if (JSON.stringify(script) !== JSON.stringify(game.script)) {
		if (!run(port, { type: 'ChangeScript', script })) return;
		// The Bootlegger carries the lines in play, as a game started with them has it
		// (startingRuleCharacters), and leaves with them unless the script still needs it.
		const { lookup } = port;
		const carrier = lookup && scriptRulesCarrier(lookup);
		if (lookup && carrier) {
			const has = ruleCharacterIds(game).includes(carrier.id);
			const wanted = startingRuleCharacters(script, lookup).includes(carrier.id);
			const characterId = carrier.id;
			if (wanted && !has && !run(port, { type: 'AddRuleCharacter', characterId })) return;
			if (!wanted && has) run(port, { type: 'RemoveRuleCharacter', characterId });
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
	const from = brought.map((r) => r.id);
	saveDraft({
		ruleIds: ids.filter((id) => !from.includes(id)),
		switchChoices: { ...choices },
		rulesOff: {
			key: rulesKey([game.script.meta?.name ?? ''], brought),
			ids: from.filter((id) => !ids.includes(id))
		}
	});
	// The screen opens the saved game again, so the new script must be saved first.
	await port.flush();
	gameRules.version++;
}

function run(port: SetupGamePort, command: Parameters<SetupGamePort['dispatch']>[0]): boolean {
	const result = port.dispatch(command);
	if (!result.ok) reportError(new Error(result.error.message), { area: 'setup' });
	return result.ok;
}
