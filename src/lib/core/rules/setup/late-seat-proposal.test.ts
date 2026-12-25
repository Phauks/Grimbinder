import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { newGame, run, testContext } from '#lib/core/model/fixtures.test-support.ts';
import type { Character, CharacterId } from '#lib/core/data/types.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { drawState, proposeLateSeat } from './late-seat-proposal.ts';
import { countByType } from './late-seat.ts';

const data = testGameData();
const lookup = (id: string) => data.byId.get(id);

/** Tile counts once the proposal's changes are made, to check against its `tileTarget`. */
function lateSeatCounts(
	game: Game,
	lookup: (id: CharacterId) => Character | undefined,
	changes: readonly { seatId: SeatId; to: CharacterId }[],
	bag: readonly CharacterId[]
) {
	const { seen, typeOf } = drawState(game, lookup);
	const to = new Map(changes.map((c) => [c.seatId, c.to]));
	return countByType([
		...seen.map((s) => typeOf(to.get(s.seatId) ?? s.characterId)),
		...bag.map(typeOf)
	]);
}
const TB = [
	'barkeep',
	'bookkeeper',
	'privateeye',
	'cardcounter',
	'pianoplayer',
	'cardreader',
	'coroner',
	'deputy',
	'telegraphoperator',
	'newlywed',
	'gunfighter',
	'sheriff',
	'saloonowner',
	'hiredhand',
	'impostor',
	'loner',
	'folkhero',
	'apothecary',
	'peepingtom',
	'righthand',
	'railroadtycoon',
	'outlaw'
].map((id) => data.byId.get(id)!);

function mulberry32(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A game whose bag holds `tiles` (in order), with the first `drawn` of them drawn. */
function draw(tiles: string[], drawn: number) {
	const names = tiles.map((_, i) => `P${i + 1}`);
	const { session, ctx, seats } = newGame(names, { ctx: testContext() });
	let s = run(session, ctx, {
		type: 'BuildBag',
		tiles: tiles.map((id) => ({ shows: id, grimoire: id })),
		includeTravellers: false,
		shuffle: false
	});
	const order = s.game.bag!.order;
	for (let i = 0; i < drawn; i++) {
		s = run(
			s,
			ctx,
			{ type: 'DrawTile', seatId: seats[i], tileId: order[i] },
			{ type: 'ConfirmDraw', tileId: order[i] }
		);
	}
	return s.game;
}

// Twelve players: 7 Townsfolk, 2 Outsiders, 2 Minions and the Demon. Thirteen is 9, 0, 3, 1
// (Setup), so both Outsiders have to go.
const TWELVE = [
	'barkeep',
	'outlaw',
	'loner',
	'cardcounter',
	'apothecary',
	'pianoplayer',
	'deputy',
	'folkhero',
	'peepingtom',
	'sheriff',
	'saloonowner',
	'gunfighter'
];

const propose = (game: ReturnType<typeof draw>, seed: number, ruleCharacters: string[] = []) =>
	proposeLateSeat({
		game,
		scriptCharacters: TB,
		lookup,
		ruleCharacters,
		random: mulberry32(seed)
	});

// The fair late seat (Trevor, 2026-10-30): a late player joins as one more player instead of
// as a Traveller.
describe('proposeLateSeat', () => {
	it('suggests a 12 to 13 change whose tiles add up to the counts for 13', () => {
		for (const drawn of [0, 6, 12]) {
			for (let seed = 1; seed <= 40; seed++) {
				const game = draw(TWELVE, drawn);
				const p = propose(game, seed);
				expect(p.before).toEqual({ townsfolk: 7, outsider: 2, minion: 2, demon: 1 });
				expect(p.after).toEqual({ townsfolk: 9, outsider: 0, minion: 3, demon: 1 });
				expect(lateSeatCounts(game, lookup, p.changes, p.bag)).toEqual(p.tileTarget);
				expect(p.bag).toHaveLength(13 - drawn);
				// The Demon never moves.
				expect(p.changes.map((c) => c.from)).not.toContain('outlaw');
			}
		}
	});

	it('makes room for two late players at once', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const game = draw(TWELVE, 6);
			const p = proposeLateSeat({
				game,
				scriptCharacters: TB,
				lookup,
				ruleCharacters: [],
				random: mulberry32(seed),
				extra: 2
			});
			// Fourteen players: 9, 1, 3, 1.
			expect(p.after).toEqual({ townsfolk: 9, outsider: 1, minion: 3, demon: 1 });
			expect(lateSeatCounts(game, lookup, p.changes, p.bag)).toEqual(p.tileTarget);
			expect(p.bag).toHaveLength(14 - 6);
		}
	});

	it('picks new characters that are on the script and not already in play', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const game = draw(TWELVE, 12);
			const p = propose(game, seed);
			const kept = new Set(TWELVE.filter((id) => !p.changes.some((c) => c.from === id)));
			for (const id of [...p.changes.map((c) => c.to), ...p.bag]) {
				expect(TB.map((c) => c.id)).toContain(id);
				expect(kept.has(id) && !p.bag.includes(id)).toBe(false);
				// Setup changers and characters with no tile of their own are the Storyteller's.
				expect(['railroadtycoon', 'impostor']).not.toContain(id);
			}
		}
	});

	it('uses the Loose Headcount to keep an Outsider, so fewer players change', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const game = draw(TWELVE, 12);
			const p = propose(game, seed, ['looseheadcount']);
			// Loose Headcount: one more or one fewer Outsider.
			expect(p.after).toEqual({ townsfolk: 8, outsider: 1, minion: 3, demon: 1 });
			expect(lateSeatCounts(game, lookup, p.changes, p.bag)).toEqual(p.tileTarget);
		}
	});

	it('keeps a Railroad Tycoon in play, and counts the Outsiders he adds', () => {
		// Ten players with the Railroad Tycoon: 5, 2, 2, 1. Eleven is 7, 1, 2, 1, so with him 5, 3, 2, 1
		// (Railroad Tycoon).
		const TEN = [
			'cardcounter',
			'railroadtycoon',
			'folkhero',
			'pianoplayer',
			'outlaw',
			'loner',
			'deputy',
			'sheriff',
			'saloonowner',
			'apothecary'
		];
		for (let seed = 1; seed <= 40; seed++) {
			const game = draw(TEN, 10);
			const p = propose(game, seed);
			expect(p.after).toEqual({ townsfolk: 5, outsider: 3, minion: 2, demon: 1 });
			// He may be moved back into the bag, but never out of play.
			expect(p.outOfPlay).not.toContain('railroadtycoon');
			const changed = p.changes.some((c) => c.from === 'railroadtycoon');
			expect(!changed || p.bag.includes('railroadtycoon')).toBe(true);
			expect(lateSeatCounts(game, lookup, p.changes, p.bag)).toEqual(p.tileTarget);
		}
	});
});
