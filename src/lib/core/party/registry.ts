/**
 * Every party game the app runs (types.ts), by its kind: the room server looks a game up here
 * for each message, so a game is added by adding its rules to this list.
 */
import { AVALON, electionParty, CROOKED_COUNCIL } from '#lib/core/elections/party.ts';
import { CHEESE_PARTY } from '#lib/core/one-night/dice-party.ts';
import { ONE_NIGHT_PARTY } from '#lib/core/one-night/cards-party.ts';
import { nightParty } from '#lib/core/one-night/party.ts';
import { TWO_ROOMS } from '#lib/core/two-rooms/two-rooms.ts';
import { FAKE_ARTIST_PARTY } from '#lib/core/word-games/fake-artist-party.ts';
import { readElection, type ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
import { readNight, type NightRules } from '#lib/core/data/ruleset/read-night.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { HEADS_UP_PARTY } from '#lib/core/word-games/heads-up-party.ts';
import { IMPOSTER_PARTY } from '#lib/core/word-games/imposter-party.ts';
import { INSIDER_PARTY } from '#lib/core/word-games/insider-party.ts';
import { SOUNDS_FISHY_PARTY } from '#lib/core/word-games/sounds-fishy-party.ts';
import { SPYFALL_PARTY } from '#lib/core/word-games/spyfall-party.ts';
import { UNDERCOVER_PARTY } from '#lib/core/word-games/undercover-party.ts';
import { WEREWORDS_PARTY } from '#lib/core/word-games/werewords-party.ts';
import type { AnyPartyRules } from './types.ts';

export const PARTY_RULES: Readonly<Record<string, AnyPartyRules>> = {
	[TWO_ROOMS.kind]: TWO_ROOMS,
	[CROOKED_COUNCIL.kind]: CROOKED_COUNCIL,
	[AVALON.kind]: AVALON,
	[ONE_NIGHT_PARTY.kind]: ONE_NIGHT_PARTY,
	[CHEESE_PARTY.kind]: CHEESE_PARTY,
	[FAKE_ARTIST_PARTY.kind]: FAKE_ARTIST_PARTY,
	[HEADS_UP_PARTY.kind]: HEADS_UP_PARTY,
	[IMPOSTER_PARTY.kind]: IMPOSTER_PARTY,
	[INSIDER_PARTY.kind]: INSIDER_PARTY,
	[SOUNDS_FISHY_PARTY.kind]: SOUNDS_FISHY_PARTY,
	[SPYFALL_PARTY.kind]: SPYFALL_PARTY,
	[UNDERCOVER_PARTY.kind]: UNDERCOVER_PARTY,
	[WEREWORDS_PARTY.kind]: WEREWORDS_PARTY
};

export const partyRules = (kind: unknown): AnyPartyRules | undefined =>
	typeof kind === 'string' && Object.hasOwn(PARTY_RULES, kind) ? PARTY_RULES[kind] : undefined;

/** A game a room plays from its own file: one the app runs, of elections or one night. */
export type PartyFile = ElectionRules | NightRules;

const partyOf = (file: PartyFile): AnyPartyRules =>
	'election' in file ? electionParty(file) : nightParty(file);

/** The longest a game's file may be, written as JSON: the bundled ones are under 6 KB. */
const MAX_FILE_LENGTH = 32 * 1024;

/**
 * The game a host sent to be played from its own file, read again here since the room server
 * trusts no device's check; undefined when it doesn't read, is too long, or takes the id of a
 * game the app brings.
 */
export function readPartyFile(raw: unknown): PartyFile | undefined {
	if (JSON.stringify(raw).length > MAX_FILE_LENGTH) return undefined;
	const read = isObject(raw) && 'election' in raw ? readElection(raw) : readNight(raw);
	return read.ok && !partyRules(read.rules.id) ? read.rules : undefined;
}

/** The rules a room's game plays by: its own file's, or those of a game the app brings. */
export const rulesOfParty = (
	party: { kind: string; file?: PartyFile } | undefined
): AnyPartyRules | undefined => (party?.file ? partyOf(party.file) : partyRules(party?.kind));
