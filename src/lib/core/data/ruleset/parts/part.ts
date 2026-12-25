/**
 * One part of a game (Trevor, 2026-12-17: "design it modularly to enable removing or adding
 * parts as necessary"): its shape as a field spec (`data/field-spec.ts`), from which the
 * reader checks a game file, the Game designer draws its settings and the part's type comes,
 * and what a game that leaves it out plays with. A part is one file in this folder and one line
 * in `GAME_PARTS` (`index.ts`); deleting both removes it everywhere.
 */
import type { FieldSpec, SpecValue } from '#lib/core/data/field-spec.ts';

export interface GamePart<S extends FieldSpec = FieldSpec> {
	spec: S;
	/**
	 * What a game that leaves the part out plays with. A part with none is required: every game
	 * sets it.
	 */
	fallback?: SpecValue<S>;
}

/** A part of the game, typed by its spec. */
export const gamePart = <S extends FieldSpec>(spec: S, fallback?: SpecValue<S>): GamePart<S> =>
	fallback === undefined ? { spec } : { spec, fallback };
