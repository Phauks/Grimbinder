/**
 * The game's rulebook (Trevor, 2026-12-17: "replace with bundled rulebook"): its rules terms,
 * each with a definition in the game's own words. Game text marks a term where it appears, and
 * tapping one shows its definition; the Glossary dialog lists them all. A game that leaves it
 * out has none.
 */
import { about, list, obj, opt, STR, STRS } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const RULEBOOK = gamePart(
	about(
		'The rules terms, each with its definition.',
		list(
			obj({
				id: about('A short key, such as “poisoned”.', STR),
				term: about('The term as the rulebook names it.', STR),
				variants: opt(about('Other spellings that mean it in game text.', STRS)),
				text: about('Its definition.', STR)
			})
		)
	),
	[]
);
