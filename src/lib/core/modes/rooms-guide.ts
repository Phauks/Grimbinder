/**
 * How to write a whole game of two rooms (Trevor, 2026-12-22, the plan for every game in one
 * format), for the format guide: every object of the file's `game`, drawn from the specs its
 * reader checks (`data/ruleset/rooms-parts.ts`).
 */
import { ROOMS_PARTS } from '#lib/core/data/ruleset/rooms-parts.ts';
import twoRooms from '#lib/core/data/ruleset/two-rooms.json' with { type: 'json' };
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export const ROOMS_GUIDE_INTRO = [
	'Two Rooms and a Boom is a game of two rooms: everyone has a card, each round the rooms’ leaders send players to the other room, and where two of the cards end decides which side wins. The app deals and keeps the clock, so nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with the four parts below: alignments, types, setup and rooms.',
	'types are the cards. The two that rooms.meet names are always dealt. One card on each side is for everyone with no other card, and one more is dealt when those don’t come out even. The host may add any of the rest, one of each.',
	'A card on one of the two sides wins with its side. Any other card says how it wins by itself, in wins.',
	'Everyone plays on their own device. The app runs the whole game, so the file has no setup sections, rules, characters, scripts or info tokens of its own.'
];

/** Every object of a game of two rooms, outermost first, in the order a file is written. */
export const ROOMS_GUIDE: GuideObject[] = partObjects(ROOMS_PARTS);

const { alignments, types, setup, rooms, source } = twoRooms;

/** A whole file to start from: Two Rooms and a Boom's own parts. */
export const ROOMS_EXAMPLE = {
	kind: 'game',
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-two-rooms',
	name: 'My Two Rooms',
	version: 1,
	sources: [{ title: 'Two Rooms and a Boom’s rulebook', url: source }],
	game: { alignments, types, setup, rooms }
};
