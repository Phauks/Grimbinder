/**
 * Every party game the app runs (types.ts), by its kind: the room server looks a game up here
 * for each message, so a game is added by adding its rules to this list.
 */
import { DRY_COUNTY, electionParty, CROOKED_COUNCIL } from '#lib/core/elections/party.ts';
import { CHEESE_PARTY } from '#lib/core/one-night/dice-party.ts';
import { ONE_NIGHT_PARTY } from '#lib/core/one-night/cards-party.ts';
import { nightParty } from '#lib/core/one-night/party.ts';
import { ROOMS_GAMES } from '#lib/core/two-rooms/rules.ts';
import { roomsParty } from '#lib/core/two-rooms/two-rooms.ts';
import { TABLE_READERS, tableKindOf, type TableRules } from '#lib/core/data/ruleset/table-kinds.ts';
import { askParty } from '#lib/core/word-games/ask-party.ts';
import { ASK_GAMES } from '#lib/core/word-games/ask-rules.ts';
import { bluffParty } from '#lib/core/word-games/bluff-party.ts';
import { BLUFF_GAMES } from '#lib/core/word-games/bluff-rules.ts';
import { clueParty } from '#lib/core/word-games/clues-party.ts';
import { placeParty } from '#lib/core/word-games/place-party.ts';
import { PLACE_GAMES } from '#lib/core/word-games/place-rules.ts';
import { quickParty } from '#lib/core/word-games/quick-party.ts';
import { QUICK_GAMES } from '#lib/core/word-games/quick-rules.ts';
import { WORD_GAMES } from '#lib/core/word-games/rules.ts';
import type { AnyPartyRules } from './types.ts';

export const PARTY_RULES: Readonly<Record<string, AnyPartyRules>> = {
	[CROOKED_COUNCIL.kind]: CROOKED_COUNCIL,
	[DRY_COUNTY.kind]: DRY_COUNTY,
	[ONE_NIGHT_PARTY.kind]: ONE_NIGHT_PARTY,
	[CHEESE_PARTY.kind]: CHEESE_PARTY,
	...Object.fromEntries(WORD_GAMES.map((rules) => [rules.id, clueParty(rules)])),
	...Object.fromEntries(ASK_GAMES.map((rules) => [rules.id, askParty(rules)])),
	...Object.fromEntries(PLACE_GAMES.map((rules) => [rules.id, placeParty(rules)])),
	...Object.fromEntries(BLUFF_GAMES.map((rules) => [rules.id, bluffParty(rules)])),
	...Object.fromEntries(QUICK_GAMES.map((rules) => [rules.id, quickParty(rules)])),
	...Object.fromEntries(ROOMS_GAMES.map((rules) => [rules.id, roomsParty(rules)]))
};

export const partyRules = (kind: unknown): AnyPartyRules | undefined =>
	typeof kind === 'string' && Object.hasOwn(PARTY_RULES, kind) ? PARTY_RULES[kind] : undefined;

/** A game a room plays from its own file: one the app runs, of any kind. */
export type PartyFile = TableRules;

function partyOf(file: PartyFile): AnyPartyRules {
	if ('election' in file) return electionParty(file);
	if ('places' in file) return placeParty(file);
	if ('questions' in file) return askParty(file);
	if ('rooms' in file) return roomsParty(file);
	if ('answers' in file) return bluffParty(file);
	if ('words' in file) return quickParty(file);
	return 'word' in file ? clueParty(file) : nightParty(file);
}

/** The longest a game's file may be, written as JSON: the bundled ones are under 6 KB. */
const MAX_FILE_LENGTH = 32 * 1024;

/**
 * The game a host sent to be played from its own file, read again here since the room server
 * trusts no device's check; undefined when it doesn't read, is too long, or takes the id of a
 * game the app brings.
 */
export function readPartyFile(raw: unknown): PartyFile | undefined {
	if (JSON.stringify(raw).length > MAX_FILE_LENGTH) return undefined;
	const kind = tableKindOf(raw);
	const read = kind && TABLE_READERS[kind].rules(raw);
	return read?.ok && !partyRules(read.rules.id) ? read.rules : undefined;
}

/** The rules a room's game plays by: its own file's, or those of a game the app brings. */
export const rulesOfParty = (
	party: { kind: string; file?: PartyFile } | undefined
): AnyPartyRules | undefined => (party?.file ? partyOf(party.file) : partyRules(party?.kind));
