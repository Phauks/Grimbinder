/**
 * The party games the app runs (types.ts): each is played from the file its host sent, which says
 * what kind it is. The room server looks its rules up here for each message.
 */
import { electionParty } from '#lib/core/elections/party.ts';
import { nightParty } from '#lib/core/one-night/party.ts';
import { roomsParty } from '#lib/core/two-rooms/two-rooms.ts';
import { TABLE_READERS, tableKindOf, type TableRules } from '#lib/core/data/ruleset/table-kinds.ts';
import { trickParty } from '#lib/core/trick-games/party.ts';
import { askParty } from '#lib/core/word-games/ask-party.ts';
import { bluffParty } from '#lib/core/word-games/bluff-party.ts';
import { clueParty } from '#lib/core/word-games/clues-party.ts';
import { placeParty } from '#lib/core/word-games/place-party.ts';
import { quickParty } from '#lib/core/word-games/quick-party.ts';
import type { AnyPartyRules } from './types.ts';

/** A game a room plays from its own file: one the app runs, of any kind. */
export type PartyFile = TableRules;

function partyOf(file: PartyFile): AnyPartyRules {
	if ('election' in file) return electionParty(file);
	if ('places' in file) return placeParty(file);
	if ('questions' in file) return askParty(file);
	if ('rooms' in file) return roomsParty(file);
	if ('answers' in file) return bluffParty(file);
	if ('deck' in file) return trickParty(file);
	if ('words' in file) return quickParty(file);
	return 'word' in file ? clueParty(file) : nightParty(file);
}

/** The longest a game's file may be, written as JSON: the ones on the Workshop are under 6 KB. */
const MAX_FILE_LENGTH = 32 * 1024;

/**
 * The game a host sent to be played from its own file, read again here since the room server
 * trusts no device's check; undefined when it doesn't read or is too long.
 */
export function readPartyFile(raw: unknown): PartyFile | undefined {
	const kind = tableKindOf(raw);
	if (!kind || JSON.stringify(raw).length > MAX_FILE_LENGTH) return undefined;
	const read = TABLE_READERS[kind].rules(raw);
	return read.ok ? read.rules : undefined;
}

/** The rules a room's game plays by: its own file's. */
export const rulesOfParty = (party: { file?: PartyFile } | undefined): AnyPartyRules | undefined =>
	party?.file && partyOf(party.file);
