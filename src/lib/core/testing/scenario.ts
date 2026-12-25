/**
 * Test support only (never import from app code): the one way the rules tests write a wiki
 * example (Trevor, 2026-10-31: "a unified framework for making these example tests", M13a).
 *
 * An example is three parts, in this order:
 * 1. who sits where: `scenario([...characters])`, one named seat per character in seating
 *    order (Ana, Ben, Cat, ...), on the test script;
 * 2. what has happened: steps such as `.drunk('chef')`, `.poisoned(1)`, `.dies('king')`,
 *    `.nominate('chef', 'imp')`, `.execute('imp')`, `.dusk()`, `.newDay()`, `.moves(...)`, or any engine
 *    command with `.do(...)`;
 * 3. what the rules say now: `expect` on the scenario's `game`, calling the rule under test
 *    (`infoPicker`, `gameEnds`, `madnessOffer`, ...) with `characters`.
 *
 * A seat is named by its place in the cast (0 is the first) or by the character sitting there
 * ('imp'), whichever reads better. Each step returns a new scenario, so one game can branch
 * into a before and an after. A refused command throws, naming it.
 *
 *   it('Example 2: Drunk Choirboy wrongly names the General', () => {
 *     // Wiki: "..." (the example, word for word)
 *     const s = scenario(['choirboy', 'king', 'shabaloth', 'general']).drunk('choirboy').dies('king');
 *     const picker = infoPicker(s.game, s.seat('choirboy'), 'choirboy', s.characters)!;
 *     expect(isAllowed(picker, { seats: [s.seat('general')] })).toBe(true);
 *   });
 *
 * An example the engine can't pass yet is still written, as `it.fails` (Trevor, 2026-11-01:
 * "We can let these tests fail while we are building the rest of the components"), with a
 * note naming the plan ID that owns the gap: `// Waits on the engine (M15k): ...`. Use `bug`
 * for an engine bug and `unplanned` when no plan owns it yet. When the rule it needs doesn't
 * exist yet, the test sets up the scenario, says what it should find, and ends with
 * `engineGap('M9', ...)`. `npm run check:rules-coverage -- --gaps` lists them all by plan ID.
 *
 * The scaffold (`npm run scaffold:rules-tests`) writes new test files with this import.
 */
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { characterLookup, type CharacterLookup } from '#lib/core/model/characters.ts';
import * as fixtures from '#lib/core/model/fixtures.test-support.ts';
import type { tablesFor } from '#lib/core/model/tables.test-support.ts';
import { castScenario, type Scenario } from '#lib/core/item-tests/table.ts';

export { Scenario, type SeatRef } from '#lib/core/item-tests/table.ts';

type Tables = Pick<ReturnType<typeof tablesFor>, 'gameData' | 'testCharacters' | 'testScript'>;

/** {@link scenario} on another set of characters. */
export const scenarioOn =
	({ gameData, testCharacters, testScript }: Tables) =>
	(
		cast: CharacterId[],
		options: { script?: Script; characters?: CharacterLookup } = {}
	): Scenario => {
		const characters =
			options.characters ??
			(options.script ? characterLookup(gameData, options.script) : testCharacters);
		return castScenario(cast, options.script ?? testScript, characters);
	};

/**
 * A scenario: one named seat per character in `cast`, in seating order, on the test script
 * (or `options.script`, whose characters are used unless `options.characters` is given).
 */
export const scenario = scenarioOn(fixtures);

/**
 * Ends an `it.fails` example whose rule the engine doesn't have yet: `gap` is its roadmap ID
 * (src/lib/features/about/roadmap.ts), `needs` what the rule must answer. Always throws.
 * Kept while no example waits on the engine, for the next one that does.
 *
 * @public
 */
export function engineGap(gap: string, needs: string): never {
	throw new Error(`waits on the engine (${gap}): ${needs}`);
}
