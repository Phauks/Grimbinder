import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { SeatId } from '#lib/core/model/index.ts';

/** A secret choice as a game's file has it (data/ruleset/parts/secretChoices.ts). */
export type SecretChoiceRule = Ruleset['secretChoices'][number];

/** The Storyteller, who plays when a player nominated themselves or had no nominator. */
export const STORYTELLER_CHOOSES = 'storyteller';
/** Who chooses: a seat, or the Storyteller. */
export type Chooser = SeatId | typeof STORYTELLER_CHOOSES;

/** What was chosen: an option's id, a number in digits or a seat. */
export type Picks = Readonly<Partial<Record<Chooser, string>>>;
