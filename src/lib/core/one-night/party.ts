/** A one night game as a party game, whichever its night holds: cards or dice. */
import type { AnyPartyRules } from '../party/types.ts';
import { cardParty } from './cards-party.ts';
import { diceParty } from './dice-party.ts';
import type { NightRules } from './rules.ts';

export const nightParty = (rules: NightRules): AnyPartyRules =>
	rules.night.cards ? cardParty(rules) : diceParty(rules);
