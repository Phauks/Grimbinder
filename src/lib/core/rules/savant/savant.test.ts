/**
 * Snake Oil Seller information worked out from the grimoire. Each scenario paraphrases the rules as
 * the wiki states them:
 * - Snake Oil Seller (one true and one false each day; drunk or
 *   poisoned may hear two of a kind)
 * - Liar King (a sober Snake Oil Seller hears two false statements)
 * - Loner (might register as evil and as a Minion or Demon)
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	castWith,
	newGame,
	run,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import {
	partnerTruth,
	pickStatement,
	savantPair,
	savantSituation,
	savantStatements,
	holdsAsGiven,
	pairFits,
	typedStatement,
	type SavantStatement
} from './savant.ts';
import { dawnGames } from '#lib/core/engine/index.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay', 'Gus', 'Hal'];

/** A seeded generator, so picks are repeatable. */
function seeded(seed = 7) {
	let x = seed;
	return () => {
		x = (x * 1103515245 + 12345) % 2 ** 31;
		return x / 2 ** 31;
	};
}

const cast = [
	'snakeoilseller',
	'cardcounter',
	'pianoplayer',
	'hiredhand',
	'apothecary',
	'outlaw',
	'deputy'
];
const byKey = (all: SavantStatement[], key: string) => all.find((s) => s.key === key);

describe('Snake Oil Seller statements', () => {
	it('waits until every seat has a character', () => {
		const { game: g, seats } = castGame([
			'snakeoilseller',
			'cardcounter',
			'pianoplayer',
			'hiredhand'
		]);
		expect(savantStatements(g, seats[0], characters)).toEqual([]);
	});

	it('works out which characters are in play', () => {
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		expect(byKey(all, 'in-play:cardcounter')?.truth).toBe('true');
		expect(byKey(all, 'not-in-play:cardcounter')?.truth).toBe('false');
		expect(byKey(all, 'in-play:barkeep')?.truth).toBe('false');
		// Never "the Outlaw is in play": the Demon has its own lines.
		expect(byKey(all, 'in-play:outlaw')).toBeUndefined();
	});

	it('counts like the Piano Player from the Snake Oil Seller’s living neighbours', () => {
		// Seat 0's neighbours are the Deputy (seat 6) and the Card Counter (seat 1): none evil.
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		expect(byKey(all, 'evil-neighbours:0')?.truth).toBe('true');
		expect(byKey(all, 'evil-neighbours:1')?.truth).toBe('false');
	});

	it('counts adjacent evil pairs like the Card Counter', () => {
		// The Apothecary (4) sits beside the Outlaw (5): one pair.
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		expect(byKey(all, 'evil-pairs:1')?.truth).toBe('true');
		expect(byKey(all, 'evil-pairs:0')?.truth).toBe('false');
		expect(byKey(all, 'demon-beside:minion|yes')?.truth).toBe('true');
		expect(byKey(all, 'demon-minion-distance:1')?.truth).toBe('true');
	});

	it('never makes the Snake Oil Seller’s own seat a blank', () => {
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		expect(all.some((s) => s.parts.some((p) => 'seat' in p && p.seat === seats[0]))).toBe(false);
	});

	it('leaves out what everyone knows: one Demon on the script names no Demon', () => {
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		// The test script has the Outlaw, Revenant and The Posse, so the Demon line is offered.
		expect(byKey(all, 'demon-is:outlaw')?.truth).toBe('true');
		expect(byKey(all, 'demon-is:revenant')?.truth).toBe('false');
	});

	it('says why each line holds or not (L49)', () => {
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		// A wrong count names the true one.
		expect(byKey(all, 'evil-pairs:0')?.why).toEqual([byKey(all, 'evil-pairs:1')?.parts]);
		// A character named: where it is, or that it is not in play.
		expect(byKey(all, 'in-play:cardcounter')?.why).toEqual([
			[{ character: 'cardcounter' }, { text: ': ' }, { seat: seats[1] }]
		]);
		expect(byKey(all, 'in-play:barkeep')?.why).toEqual([
			[{ character: 'barkeep' }, { text: ': not in play' }]
		]);
		// A player named: their character.
		const seat = byKey(all, `alignment:${seats[4]}|good`);
		expect(seat?.truth).toBe('false');
		expect(seat?.why).toContainEqual([
			{ seat: seats[4] },
			{ text: ' (' },
			{ character: 'apothecary' },
			{ text: ')' }
		]);
		// A character type spoken of: who holds it.
		expect(byKey(all, 'demon-beside:outsider|no')?.why).toContainEqual([
			{ type: 'outsider' },
			{ text: ': ' },
			{ seat: seats[3] },
			{ text: ' (' },
			{ character: 'hiredhand' },
			{ text: ')' }
		]);
	});

	it('marks a line that depends on how the Loner registers', () => {
		const { game: g, seats } = castGame([
			'snakeoilseller',
			'loner',
			'pianoplayer',
			'cardcounter',
			'apothecary',
			'outlaw'
		]);
		const all = savantStatements(g, seats[0], characters);
		const line = byKey(all, `alignment:${seats[1]}|evil`);
		expect(line?.truth).toBe('either');
		expect(line?.byDefault).toBe(false);
		expect(line?.dependsOn).toEqual([seats[1]]);
	});
});

describe('Snake Oil Seller situation', () => {
	it('is one true and one false for a sober Snake Oil Seller', () => {
		const { game: g, seats } = castGame(cast);
		expect(savantSituation(g, seats[0], characters)).toEqual({ mode: 'one-each' });
	});

	it('allows any mix while the Snake Oil Seller is poisoned', () => {
		const { game: g, seats } = castGame(cast, (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		}));
		expect(savantSituation(g, seats[0], characters).impaired).toBe('poisoned');
	});

	it('is both false with a working Liar King', () => {
		const { game: g, seats } = castGame([
			'snakeoilseller',
			'cardcounter',
			'pianoplayer',
			'hiredhand',
			'apothecary',
			'liarking'
		]);
		expect(savantSituation(g, seats[0], characters)).toMatchObject({
			falseSeat: seats[5],
			mode: 'both-false'
		});
	});
});

describe('Snake Oil Seller pairs', () => {
	const { game: g, seats } = castGame(cast);
	const pool = savantStatements(g, seats[0], characters);

	it('gives one true and one false from different groups', () => {
		for (let seed = 1; seed < 30; seed++) {
			const pair = savantPair(pool, 'one-each', seeded(seed));
			expect(pair.map((s) => s.truth).sort()).toEqual(['false', 'true']);
			expect(pair[0].group).not.toBe(pair[1].group);
		}
	});

	it('gives two of a kind when asked', () => {
		expect(savantPair(pool, 'both-false', seeded()).map((s) => s.truth)).toEqual([
			'false',
			'false'
		]);
		expect(savantPair(pool, 'both-true', seeded()).map((s) => s.truth)).toEqual(['true', 'true']);
	});

	it('cycles the free line to the opposite of the locked one', () => {
		const [kept] = savantPair(pool, 'one-each', seeded(3));
		const want = partnerTruth(kept, 'one-each');
		const next = pickStatement(pool, want, [kept], seeded(4));
		expect(next?.truth).toBe(kept.truth === 'true' ? 'false' : 'true');
		expect(next?.key).not.toBe(kept.key);
	});
});

// Whether the Demon could pass to another player, from the rules data of the Demon and the
// living players: Outlaw (to a Minion),
// /Fang_Gu (to an Outsider), /Scarlet_Woman (with 5 or more alive), /Taxidermist (makes a Demon).
describe('The Demon cannot pass to another player', () => {
	const truth = (castIds: string[], ...steps: ((seats: string[]) => Command)[]) => {
		const { session, ctx, seats } = newGame(names.slice(0, castIds.length));
		const s = run(
			session,
			ctx,
			...castIds.map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			})),
			...steps.map((f) => f(seats))
		);
		return byKey(savantStatements(s.game, seats[0], characters), 'demon-cannot-pass:')?.truth;
	};
	const dead =
		(i: number) =>
		(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true });

	it('is false while the Outlaw has a living Minion', () => {
		expect(truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'])).toBe(
			'false'
		);
	});
	it('is true once the Outlaw has none', () => {
		expect(
			truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'], dead(3))
		).toBe('true');
	});
	it('is false while the Body Hopper has a living Outsider', () => {
		expect(truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'hiredhand', 'bodyhopper'])).toBe(
			'false'
		);
	});
	it('is false while a Right Hand lives with 4 others besides the Demon', () => {
		expect(
			truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'righthand', 'bonerancher'])
		).toBe('false');
		expect(
			truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'righthand', 'bonerancher'], dead(1))
		).toBe('true');
	});
	it('is false while a Taxidermist lives', () => {
		expect(
			truth(['snakeoilseller', 'cardcounter', 'pianoplayer', 'taxidermist', 'bonerancher'])
		).toBe('false');
	});
});

describe('Snake Oil Seller statements from the game so far', () => {
	/** Seats, then nights: each night's commands run, then New day. */
	function played(castIds: string[], nights: ((seats: string[]) => Command)[][]) {
		const { session, ctx, seats } = newGame(names.slice(0, castIds.length));
		let s = run(
			session,
			ctx,
			...castIds.map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			}))
		);
		for (const night of nights) {
			s = run(s, ctx, ...night.map((f) => f(seats)), { type: 'NewDay' });
		}
		return { game: s.game, seats, dawns: dawnGames(s.log) };
	}

	const poisonOn =
		(i: number) =>
		(s: string[]): Command => ({
			type: 'AddReminder',
			seatId: s[i],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});

	it('knows the Apothecary chose the same player every night', () => {
		const same = played(cast, [[poisonOn(1)], []]);
		const all = savantStatements(same.game, same.seats[0], characters, same.dawns);
		expect(byKey(all, 'minion-same-player:apothecary')?.truth).toBe('true');
		expect(byKey(all, 'minion-chose:apothecary|cardcounter')?.truth).toBe('true');
	});

	it('sees a character change overnight', () => {
		const g = played(cast, [
			[],
			[(s) => ({ type: 'AssignCharacter', seatId: s[4], characterId: 'outlaw' })]
		]);
		const all = savantStatements(g.game, g.seats[0], characters, g.dawns);
		expect(byKey(all, 'changed-since:character')?.truth).toBe('true');
		expect(byKey(all, 'changed-since:new')?.truth).toBe('true');
	});

	it('says a Minion missed the Demon in a game under 7 players (Glossary, Minion Info)', () => {
		const g = played(
			['snakeoilseller', 'cardcounter', 'pianoplayer', 'hiredhand', 'apothecary', 'outlaw'],
			[[]]
		);
		const all = savantStatements(g.game, g.seats[0], characters, g.dawns);
		expect(byKey(all, 'minion-unaware:')?.truth).toBe('true');
	});

	it('leaves only the Rattlesnake Handler and declined lines for the Storyteller to check', () => {
		const g = played(cast, [[]]);
		const checks = savantStatements(g.game, g.seats[0], characters, g.dawns).filter(
			(s) => s.truth === 'check'
		);
		expect(checks.map((s) => s.template)).toEqual(['declined']);
	});
});

// Statements about the players as people in the room, which the Storyteller types and marks
// (Snake Oil Seller, Examples: what players wear, where they sit).
describe('typed Snake Oil Seller statements', () => {
	it('is unknown until marked, then holds as marked', () => {
		const { game: g } = castGame(cast);
		const open = typedStatement(g, characters, { words: '  Someone in red is evil. ' });
		expect(open.truth).toBe('unknown');
		expect(open.parts).toEqual([{ text: 'Someone in red is evil.' }]);
		expect(open.why).toEqual([]);
		expect(holdsAsGiven(open, false)).toBe(false);
		expect(typedStatement(g, characters, { words: 'x', marked: false }).truth).toBe('false');
		expect(typedStatement(g, characters, { words: 'x', marked: true }).truth).toBe('true');
	});

	it('names who sits in a linked seat', () => {
		const { game: g, seats } = castGame(cast);
		const s = typedStatement(g, characters, {
			words: 'This player wears a hat.',
			about: { seat: seats[3] },
			marked: true
		});
		expect(s.about).toEqual({ seat: seats[3] });
		expect(s.why).toEqual([
			[{ seat: seats[3] }, { text: ' (' }, { character: 'hiredhand' }, { text: ')' }]
		]);
		expect(s.key).not.toBe(
			typedStatement(g, characters, { words: 'This player wears a hat.' }).key
		);
	});

	it('pairs with a worked-out statement by the mode', () => {
		const { game: g, seats } = castGame(cast);
		const all = savantStatements(g, seats[0], characters);
		const yes = byKey(all, 'in-play:cardcounter')!;
		const no = byKey(all, 'in-play:barkeep')!;
		const typedFalse = typedStatement(g, characters, { words: 'x', marked: false });
		expect(pairFits(typedFalse, yes, 'one-each')).toBe(true);
		expect(pairFits(typedFalse, no, 'one-each')).toBe(false);
		expect(pairFits(typedFalse, no, 'both-false')).toBe(true);
		expect(pairFits(typedFalse, yes, 'both-true')).toBe(false);
		expect(
			pairFits(typedStatement(g, characters, { words: 'x' }), yes, 'one-each')
		).toBeUndefined();
	});
});

// A homebrew character whose rules ask for the Snake Oil Seller's two statements a day
// (Snake Oil Seller) is treated as the Snake Oil Seller, by its rules block.
describe('a custom character with statements', () => {
	const issues = new Issues();
	const retiredranger = parseCharacter(
		{
			id: 'sageofdays',
			name: 'Retired Ranger of Days',
			team: 'townsfolk',
			ability: 'Each day, you may visit the Storyteller to learn 2 things in private.',
			rules: { dayClaim: 'statements' }
		},
		'[0]',
		issues,
		{ scriptFields: true }
	)!;
	const all = new Map([...characters, [retiredranger.id, retiredranger]]);
	const castCustom = castWith({ characters: all });

	it('parses without issues', () => {
		expect(issues.list).toEqual([]);
	});

	it('hears statements about every other character, but not about itself', () => {
		const { game: g, seats } = castCustom([
			retiredranger.id,
			'cardcounter',
			'pianoplayer',
			'hiredhand',
			'apothecary',
			'outlaw'
		]);
		const keys = savantStatements(g, seats[0], all).map((s) => s.key);
		expect(keys).toContain('character-impaired:cardcounter');
		expect(keys.some((k) => k.endsWith(`:${retiredranger.id}`) && k.startsWith('character-'))).toBe(
			false
		);
	});

	it('is both false with a working Liar King, as a Townsfolk', () => {
		const { game: g, seats } = castCustom([
			retiredranger.id,
			'cardcounter',
			'pianoplayer',
			'hiredhand',
			'apothecary',
			'liarking'
		]);
		expect(savantSituation(g, seats[0], all).mode).toBe('both-false');
	});
});
