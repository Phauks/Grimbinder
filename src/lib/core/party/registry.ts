/**
 * Every party game the app runs (types.ts), by its kind: the room server looks a game up here
 * for each message, so a game is added by adding its rules to this list.
 */
import { AVALON, SECRET_HITLER } from '#lib/core/elections/party.ts';
import { CHEESE_PARTY } from '#lib/core/one-night/cheese-party.ts';
import { ONE_NIGHT_PARTY } from '#lib/core/one-night/one-night-party.ts';
import { TWO_ROOMS } from '#lib/core/two-rooms/two-rooms.ts';
import { FAKE_ARTIST_PARTY } from '#lib/core/word-games/fake-artist-party.ts';
import type { AnyPartyRules } from './types.ts';

export const PARTY_RULES: Readonly<Record<string, AnyPartyRules>> = {
	[TWO_ROOMS.kind]: TWO_ROOMS,
	[SECRET_HITLER.kind]: SECRET_HITLER,
	[AVALON.kind]: AVALON,
	[ONE_NIGHT_PARTY.kind]: ONE_NIGHT_PARTY,
	[CHEESE_PARTY.kind]: CHEESE_PARTY,
	[FAKE_ARTIST_PARTY.kind]: FAKE_ARTIST_PARTY
};

export const partyRules = (kind: unknown): AnyPartyRules | undefined =>
	typeof kind === 'string' && Object.hasOwn(PARTY_RULES, kind) ? PARTY_RULES[kind] : undefined;
