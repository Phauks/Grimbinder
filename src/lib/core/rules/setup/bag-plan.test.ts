import { WEREWOLF } from '#lib/core/testing/games/index.ts';
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import {
	newGame,
	run,
	testCharacters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import type { PlayerName } from '#lib/core/data/index.ts';
import { loadScript } from '#lib/core/data/script.ts';
import { collectionScripts, SCRIPT_COLLECTIONS } from '#lib/core/data/script-collections.ts';
import type { ReminderId } from '#lib/core/model/types.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import { placeableSetupReminders, setupReminders } from './setup-reminders.ts';
import {
	analyseSelection,
	bagSlots,
	dealAgain,
	dealPairs,
	dealtTiles,
	nextDrawSeat,
	openDrawSeats,
	planBag,
	randomSelection,
	selectedIds,
	selectionProblems,
	standInKind,
	swapDealt,
	validRandomSelection,
	listMoreTravellers,
	moreTravellers,
	recommendedTravellers,
	travellerRange,
	type BagSelection
} from './bag-plan.ts';
import { scriptFacts } from './script-facts.ts';

const data = committedGameData();
const lookup = (id: string) => data.byId.get(id);
const script = (ids: string[]) => ids.map((id) => data.byId.get(id)!);

const TB = script([
	'washerwoman',
	'librarian',
	'investigator',
	'chef',
	'empath',
	'fortuneteller',
	'undertaker',
	'monk',
	'ravenkeeper',
	'virgin',
	'slayer',
	'soldier',
	'mayor',
	'butler',
	'drunk',
	'recluse',
	'saint',
	'poisoner',
	'spy',
	'scarletwoman',
	'baron',
	'imp'
]);
const pick = (...ids: string[]): BagSelection => Object.fromEntries(ids.map((id) => [id, 1]));
const plan = (selection: BagSelection, extra: Partial<Parameters<typeof planBag>[0]> = {}) =>
	planBag({ selection, scriptCharacters: TB, lookup, ...extra });

/** A fixed sequence of random numbers, repeating. */
const sequence =
	(...values: number[]) =>
	() => {
		const v = values.shift()!;
		values.push(v);
		return v;
	};

describe('planBag', () => {
	it('puts one tile per selected character, showing itself', () => {
		const result = plan(pick('chef', 'empath', 'monk', 'poisoner', 'imp'));
		expect(result.tiles).toEqual([
			{ shows: 'chef', grimoire: 'chef' },
			{ shows: 'empath', grimoire: 'empath' },
			{ shows: 'monk', grimoire: 'monk' },
			{ shows: 'poisoner', grimoire: 'poisoner' },
			{ shows: 'imp', grimoire: 'imp' }
		]);
		expect(result.issues).toEqual([]);
		expect(result.includeTravellers).toBe(false);
	});

	// https://wiki.bloodontheclocktower.com/Drunk: the Drunk's token is never in the bag; the
	// Drunk's player holds a Townsfolk token. The Storyteller adds that Townsfolk like any
	// other and decides who is the Drunk after the draw (Trevor, 2026-10-16).
	it('Drunk: no tile of its own, and "Is The Drunk" waits for the draw', () => {
		const result = plan(pick('chef', 'empath', 'monk', 'drunk', 'poisoner', 'imp'));
		expect(result.tiles.map((t) => t.grimoire)).toEqual([
			'chef',
			'empath',
			'monk',
			'poisoner',
			'imp'
		]);
		expect(result.tiles.every((t) => t.shows === t.grimoire)).toBe(true);
		expect(result.unseated).toEqual([{ characterId: 'drunk', label: 'Is The Drunk' }]);
		expect(result.standIns).toEqual([]);
		expect(result.issues).toEqual([]);
	});

	// https://wiki.bloodontheclocktower.com/Philosopher: the Philosopher's own token is in the
	// bag; "Is The Philosopher" only matters once they gain an ability, so nothing waits on it.
	it('Philosopher: an ordinary tile, and no "Is The …" token waits for the draw', () => {
		const result = planBag({
			selection: pick('philosopher', 'imp'),
			scriptCharacters: script(['philosopher', 'chef', 'imp']),
			lookup
		});
		expect(result.tiles).toEqual([
			{ shows: 'philosopher', grimoire: 'philosopher' },
			{ shows: 'imp', grimoire: 'imp' }
		]);
		expect(result.unseated).toEqual([]);
	});

	// https://wiki.bloodontheclocktower.com/Marionette: the Marionette thinks they are a good
	// character and neighbours the Demon; their token is not in the bag.
	it('Marionette: no tile of its own, and "Is The Marionette" waits for the draw', () => {
		const result = planBag({
			selection: pick('chef', 'saint', 'marionette', 'imp'),
			scriptCharacters: script(['chef', 'empath', 'saint', 'marionette', 'imp']),
			lookup
		});
		expect(result.tiles.map((t) => t.grimoire)).toEqual(['chef', 'saint', 'imp']);
		expect(result.unseated).toEqual([{ characterId: 'marionette', label: 'Is The Marionette' }]);
	});

	// https://wiki.bloodontheclocktower.com/Lunatic: the Lunatic is shown a Demon token.
	it('Lunatic: shown the Demon in play, with the Lunatic in the grimoire', () => {
		const result = planBag({
			selection: pick('lunatic', 'nodashii'),
			scriptCharacters: script(['chef', 'lunatic', 'imp', 'nodashii']),
			lookup
		});
		expect(result.tiles[0]).toEqual({ shows: 'nodashii', grimoire: 'lunatic' });
		expect(result.standIns[0]).toMatchObject({ kind: 'demon', options: ['imp', 'nodashii'] });
	});

	// https://wiki.bloodontheclocktower.com/Hermit, second example: a Hermit with the Drunk's
	// ability thinks they are a Townsfolk (M22).
	it('Hermit with the Drunk on the script: shown a Townsfolk not in play, Hermit in the grimoire', () => {
		const result = planBag({
			selection: pick('chef', 'hermit', 'imp'),
			scriptCharacters: script(['chef', 'empath', 'hermit', 'drunk', 'imp']),
			lookup
		});
		expect(result.tiles[1]).toEqual({ shows: 'empath', grimoire: 'hermit' });
		expect(result.standIns[0]).toMatchObject({ kind: 'townsfolk', options: ['chef', 'empath'] });
	});

	it('Hermit without the Drunk on the script: its own tile', () => {
		const result = planBag({
			selection: pick('chef', 'hermit', 'imp'),
			scriptCharacters: script(['chef', 'empath', 'hermit', 'saint', 'imp']),
			lookup
		});
		expect(result.tiles[1]).toEqual({ shows: 'hermit', grimoire: 'hermit' });
		expect(result.standIns).toEqual([]);
	});

	// https://wiki.bloodontheclocktower.com/Lil%27_Monsta: no Demon is dealt.
	it("Lil' Monsta: no tile, and an issue says so", () => {
		const result = planBag({
			selection: pick('chef', 'poisoner', 'lilmonsta'),
			scriptCharacters: script(['chef', 'poisoner', 'lilmonsta']),
			lookup
		});
		expect(result.tiles.map((t) => t.shows)).toEqual(['chef', 'poisoner']);
		expect(result.issues.map((i) => i.code)).toEqual(['not-dealt']);
	});

	it('Fabled and Loric never go in the bag; Travellers set includeTravellers', () => {
		const result = planBag({
			selection: pick('chef', 'gunslinger', 'sentinel'),
			scriptCharacters: script(['chef', 'gunslinger', 'sentinel']),
			lookup
		});
		expect(result.tiles.map((t) => t.shows)).toEqual(['chef', 'gunslinger']);
		expect(result.includeTravellers).toBe(true);
		expect(result.issues.map((i) => i.code)).toEqual(['rule-character']);
	});

	// https://wiki.bloodontheclocktower.com/Village_Idiot: up to two extra Village Idiots.
	it('copies are separate tiles', () => {
		expect(selectedIds({ villageidiot: 3, chef: 1 }, ['chef', 'villageidiot'])).toEqual([
			'chef',
			'villageidiot',
			'villageidiot',
			'villageidiot'
		]);
	});
});

describe('analyseSelection', () => {
	const analyse = (players: number, selection: BagSelection, order = TB.map((c) => c.id)) =>
		analyseSelection({ players, selection, scriptOrder: order, lookup });

	it('counts the selection against the setup sheet', () => {
		const result = analyse(5, pick('chef', 'empath', 'monk', 'poisoner', 'imp'));
		expect(result.chosen).toEqual({ townsfolk: 3, outsider: 0, minion: 1, demon: 1 });
		expect(result.warnings).toEqual([]);
	});

	// https://wiki.bloodontheclocktower.com/Lil%27_Monsta
	it("Lil' Monsta changes the counts without being counted", () => {
		const result = analyse(
			8,
			pick('chef', 'empath', 'monk', 'soldier', 'mayor', 'saint', 'poisoner', 'spy', 'lilmonsta'),
			[...TB.map((c) => c.id), 'lilmonsta']
		);
		expect(result.chosen.demon).toBe(0);
		expect(result.warnings).toEqual([]);
	});

	// https://wiki.bloodontheclocktower.com/Travellers: a Traveller joins on top of the players
	// and leaves the setup counts alone.
	it('a selected Traveller is one more player, leaving the counts as they are', () => {
		const without = analyse(7, pick('chef', 'empath', 'monk', 'poisoner', 'imp'));
		const result = analyse(7, pick('chef', 'empath', 'monk', 'poisoner', 'imp', 'gunslinger'));
		expect(result.dealt).toBe(7);
		expect(result.travellers).toBe(1);
		expect(result.players).toBe(8);
		expect(result.expected).toEqual(without.expected);
	});

	it('players beyond 15 are the Travellers, and only extra Travellers add players', () => {
		const travellers = pick('gunslinger', 'beggar', 'thief');
		expect(analyse(17, travellers)).toMatchObject({ dealt: 15, travellers: 3, players: 18 });
		expect(analyse(17, pick('gunslinger'))).toMatchObject({
			dealt: 15,
			travellers: 2,
			players: 17
		});
	});

	// https://beardytas.com/garden-of-djinn/stowed-away/: Travellers in the bag lower the count.
	it('with Stowed Away, selected Travellers are counted among the players', () => {
		const result = analyseSelection({
			players: 8,
			selection: pick('chef', 'empath', 'monk', 'poisoner', 'imp', 'gunslinger'),
			scriptOrder: TB.map((c) => c.id),
			lookup,
			travellersInBag: 2
		});
		expect(result).toMatchObject({ dealt: 7, travellers: 1, players: 8 });
	});

	// https://wiki.bloodontheclocktower.com/Bootlegger: the script's rules can change setup, as
	// Binary Supernovae's "[+1 Demon]" does (https://beardytas.com/garden-of-djinn/binary-supernovae/).
	it("applies a bracket in the script's rules, carried by the Bootlegger", () => {
		const bootlegger = { ...lookup('bootlegger')!, ability: 'Two Demons. [+1 Demon]' };
		const result = analyseSelection({
			players: 7,
			selection: pick('chef', 'empath', 'monk', 'soldier', 'poisoner', 'imp', 'nodashii'),
			ruleCharacters: ['bootlegger'],
			scriptOrder: [...TB.map((c) => c.id), 'nodashii'],
			lookup: (id) => (id === 'bootlegger' ? bootlegger : lookup(id))
		});
		expect(result.expected.demon).toEqual([2]);
		expect(result.warnings).toEqual([]);
	});
});

describe('randomSelection', () => {
	const fill = (players: number, selection: BagSelection = {}, random = sequence(0.1, 0.7, 0.4)) =>
		randomSelection({
			players,
			selection,
			scriptCharacters: TB,
			scriptOrder: TB.map((c) => c.id),
			lookup,
			random
		});

	it.each([5, 7, 8, 10, 12, 15])('fills %i players to the setup sheet', (players) => {
		const selection = fill(players);
		const result = analyseSelection({
			players,
			selection,
			scriptOrder: TB.map((c) => c.id),
			lookup
		});
		expect(result.warnings).toEqual([]);
	});

	it('keeps what was already selected', () => {
		const selection = fill(9, pick('baron', 'virgin'));
		expect(selection.baron).toBe(1);
		expect(selection.virgin).toBe(1);
		// https://wiki.bloodontheclocktower.com/Baron: +2 Outsiders.
		const result = analyseSelection({
			players: 9,
			selection,
			scriptOrder: TB.map((c) => c.id),
			lookup
		});
		expect(result.chosen.outsider).toBe(4);
		expect(result.warnings).toEqual([]);
	});

	it('fills players beyond 15 with Travellers from the script', () => {
		const withTravellers = [...TB, ...script(['gunslinger', 'beggar', 'thief'])];
		const selection = randomSelection({
			players: 17,
			selection: {},
			scriptCharacters: withTravellers,
			scriptOrder: withTravellers.map((c) => c.id),
			lookup,
			random: sequence(0.3, 0.6)
		});
		const travellers = Object.keys(selection).filter((id) => lookup(id)?.type === 'traveller');
		expect(travellers).toHaveLength(2);
	});

	// https://beardytas.com/garden-of-djinn/stowed-away/: up to 2 Travellers in the bag, the
	// other counts for that many fewer players.
	it.each([
		[0.1, 0],
		[0.5, 1],
		[0.9, 2]
	])('with Stowed Away, a draw of %f puts %i Travellers in the bag', (first, expected) => {
		const withTravellers = [...TB, ...script(['gunslinger', 'beggar', 'thief'])];
		const input = {
			players: 8,
			scriptOrder: withTravellers.map((c) => c.id),
			lookup,
			travellersInBag: 2
		};
		const selection = randomSelection({
			...input,
			selection: {},
			scriptCharacters: withTravellers,
			random: sequence(first, 0.3, 0.6)
		});
		const travellers = Object.keys(selection).filter((id) => lookup(id)?.type === 'traveller');
		expect(travellers).toHaveLength(expected);
		const result = analyseSelection({ ...input, selection });
		expect(result.dealt).toBe(8 - expected);
		expect(result.warnings).toEqual([]);
	});

	it('with Stowed Away, Travellers already chosen count toward the 2', () => {
		const withTravellers = [...TB, ...script(['gunslinger', 'beggar', 'thief'])];
		const selection = randomSelection({
			players: 8,
			selection: pick('gunslinger', 'beggar'),
			scriptCharacters: withTravellers,
			scriptOrder: withTravellers.map((c) => c.id),
			lookup,
			travellersInBag: 2,
			random: sequence(0.9, 0.3)
		});
		expect(selection.thief).toBeUndefined();
	});
});

describe('travellerRange', () => {
	// https://wiki.bloodontheclocktower.com/Setup: players beyond 15 are Travellers.
	it('needs a Traveller for each player beyond 15', () => {
		expect(travellerRange(10)).toEqual({ min: 0, max: 0 });
		expect(travellerRange(17)).toEqual({ min: 2, max: 2 });
	});

	// https://beardytas.com/garden-of-djinn/stowed-away/
	it('allows up to the rule’s Travellers in the bag', () => {
		expect(travellerRange(8, 2)).toEqual({ min: 0, max: 2 });
		expect(travellerRange(18, 2)).toEqual({ min: 3, max: 3 });
	});
});

// The holder also has a dealt role (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook,
// The Charm), so the character is on no seat and its token comes from what the bag noted.
describe('a character picked and never dealt that has its own setup token', () => {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'ultimate-werewolf')!;
	const { script: werewolf } = loadScript(collectionScripts(collection)[0].json, data);
	const characters = new Map(werewolf!.characters.map((c) => [c.id, c]));
	const bag = planBag({
		selection: pick('werewolf', 'seer', 'villager', 'charm'),
		scriptCharacters: werewolf!.characters,
		lookup: (id) => characters.get(id)
	});
	const { session, seats } = newGame(3);
	const game = {
		...session.game,
		bag: { tiles: {}, order: [], includeTravellers: false, unseated: bag.unseated }
	};

	it('is offered to any player once', () => {
		expect(bag.unseated).toEqual([{ characterId: 'charm', label: 'Charm' }]);
		const offered = setupReminders(game, characters).filter((r) => r.characterId === 'charm');
		expect(offered).toMatchObject([{ label: 'Charm', candidates: seats }]);
	});

	it('is not offered again once a player holds it', () => {
		const held = structuredClone(game);
		held.seats[seats[1]].reminders.push({
			reminderId: 'r1' as ReminderId,
			...bag.unseated[0]
		});
		expect(setupReminders(held, characters).filter((r) => r.characterId === 'charm')).toEqual([]);
	});
});

describe('the draw', () => {
	// A 5-player Trouble Brewing-style bag with a Drunk, built with BuildBag.
	function drawGame() {
		const { session, ctx, seats } = newGame(5, { ctx: testContext({ seed: 7 }) });
		const bag = plan(pick('chef', 'empath', 'monk', 'drunk', 'poisoner', 'imp'));
		const built = run(session, ctx, {
			type: 'BuildBag',
			tiles: bag.tiles,
			includeTravellers: bag.includeTravellers,
			unseated: bag.unseated
		});
		return { session: built, ctx, seats };
	}

	it('draws go to empty seats in seating order', () => {
		const { session, ctx, seats } = drawGame();
		expect(nextDrawSeat(session.game)).toBe(seats[0]);
		const held = run(session, ctx, { type: 'DrawTile', seatId: seats[0] });
		// A seat holding a tile is skipped until the draw is confirmed or put back.
		expect(nextDrawSeat(held.game)).toBe(seats[1]);
	});

	it('draws go to an unnamed empty seat first, then to named ones', () => {
		const { session, ctx, seats } = drawGame();
		const named = run(
			session,
			ctx,
			{ type: 'RenameSeat', seatId: seats[0], playerName: 'Bea' as PlayerName },
			{ type: 'RenameSeat', seatId: seats[1], playerName: 'Cal' as PlayerName }
		);
		expect(openDrawSeats(named.game)).toEqual(seats);
		expect(nextDrawSeat(named.game)).toBe(seats[2]);
		const rest = run(
			named,
			ctx,
			...seats
				.slice(2)
				.flatMap((seatId) => [
					{ type: 'RenameSeat' as const, seatId, playerName: `P${seatId}` as PlayerName }
				])
		);
		// Every empty seat has a name: the first of them.
		expect(nextDrawSeat(rest.game)).toBe(seats[0]);
	});

	it('deals every tile in the bag to an empty seat, skipping a seat that holds one', () => {
		const { session, ctx, seats } = drawGame();
		const held = run(session, ctx, { type: 'DrawTile', seatId: seats[1] });
		const { pairs, seatsShort } = dealPairs(held.game, () => 0.5);
		expect(seatsShort).toBe(0);
		expect(pairs.map((p) => p.seatId)).toEqual([seats[0], seats[2], seats[3], seats[4]]);
		expect(new Set(pairs.map((p) => p.tileId))).toEqual(new Set(held.game.bag!.order));
		const dealt = run(
			held,
			ctx,
			...pairs.flatMap((p) => [
				{ type: 'DrawTile' as const, seatId: p.seatId, tileId: p.tileId },
				{ type: 'ConfirmDraw' as const, tileId: p.tileId }
			])
		);
		expect(seats.filter((id) => dealt.game.seats[id].characterId)).toHaveLength(4);
		expect(dealt.game.bag!.order).toEqual([]);
	});

	// Trevor, 2026-10-31: a seat choosing a Traveller on its phone takes no tile.
	it('deals no tile to a seat choosing a Traveller', () => {
		const { session, seats } = drawGame();
		const { pairs, seatsShort } = dealPairs(session.game, () => 0.5, new Set([seats[0]]));
		expect(pairs.map((p) => p.seatId)).not.toContain(seats[0]);
		expect(seatsShort).toBe(1);
	});

	// Trevor, 2026-12-22: the deal is checked before anyone sees theirs.
	it('swaps two dealt tiles, or deals them all again, among the seats that hold them', () => {
		const { session, ctx, seats } = drawGame();
		const { pairs } = dealPairs(session.game, () => 0.5);
		const dealt = run(
			session,
			ctx,
			...pairs.flatMap((p) => [
				{ type: 'DrawTile' as const, seatId: p.seatId, tileId: p.tileId },
				{ type: 'ConfirmDraw' as const, tileId: p.tileId }
			])
		);
		const had = (id: string) => dealt.game.seats[id].characterId;
		const [a, b] = dealtTiles(dealt.game).map((d) => d.seatId);
		const swapped = run(dealt, ctx, { type: 'MoveDealtTiles', moves: swapDealt(dealt.game, a, b) });
		expect(swapped.game.seats[a].characterId).toBe(had(b));
		expect(swapped.game.seats[b].characterId).toBe(had(a));
		// The tile goes too, so each player is shown the character they now have.
		expect(dealtTiles(swapped.game)).toHaveLength(dealtTiles(dealt.game).length);

		const again = run(dealt, ctx, {
			type: 'MoveDealtTiles',
			moves: dealAgain(dealt.game, () => 0)
		});
		expect(seats.map((id) => again.game.seats[id].characterId)).not.toEqual(seats.map(had));
		expect(seats.map((id) => again.game.seats[id].characterId).sort()).toEqual(
			seats.map(had).sort()
		);

		// A seat whose character came another way has no tile to swap.
		const changed = run(dealt, ctx, { type: 'ClearCharacter', seatId: a });
		expect(swapDealt(changed.game, a, b)).toEqual([]);
		expect(swapDealt(dealt.game, a, a)).toEqual([]);
	});

	it('deals in an order set by the random numbers, not the bag order', () => {
		const { session } = drawGame();
		const first = dealPairs(session.game, () => 0).pairs.map((p) => p.tileId);
		const other = dealPairs(session.game, () => 0.99).pairs.map((p) => p.tileId);
		expect(first).not.toEqual(other);
	});

	it('says how many tiles have no empty seat', () => {
		const { session, ctx, seats } = drawGame();
		const removed = run(session, ctx, { type: 'RemoveSeat', seatId: seats[4] });
		expect(dealPairs(removed.game, Math.random).seatsShort).toBe(1);
	});

	it('numbers every tile once and keeps the numbers through the draw', () => {
		const { session, ctx, seats } = drawGame();
		const before = bagSlots(session.game.bag!);
		expect(before.map((s) => s.number)).toEqual([1, 2, 3, 4, 5]);
		const tileId = before[2].tileId;
		const held = run(session, ctx, { type: 'DrawTile', seatId: seats[0], tileId });
		const after = bagSlots(held.game.bag!);
		expect(after.map((s) => s.tileId)).toEqual(before.map((s) => s.tileId));
		expect(after[2]).toEqual({ tileId, number: 3, state: 'held', seatId: seats[0] });
		const confirmed = run(held, ctx, { type: 'ConfirmDraw', tileId });
		expect(bagSlots(confirmed.game.bag!)[2].state).toBe('drawn');
	});

	// https://wiki.bloodontheclocktower.com/Drunk: the Drunk's player believes they are the
	// Townsfolk they hold; the grimoire records the truth once the Storyteller marks them.
	it('drawing every tile seats everyone, with the Drunk marked', () => {
		const { session: start, ctx } = drawGame();
		let session = start;
		for (let seat = nextDrawSeat(session.game); seat; seat = nextDrawSeat(session.game)) {
			session = run(session, ctx, { type: 'DrawTile', seatId: seat });
			const tileId = Object.values(session.game.bag!.tiles).find(
				(t) => t.drawnBySeat === seat
			)!.tileId;
			session = run(session, ctx, { type: 'ConfirmDraw', tileId });
		}
		// The Drunk's token is suggested for any Townsfolk; the Storyteller picks who.
		const suggested = setupReminders(session.game, testCharacters).filter(
			(r) => r.label === 'Is The Drunk'
		);
		expect(suggested).toHaveLength(1);
		expect(suggested[0].seatId).toBeUndefined();
		const townsfolk = session.game.seating.filter((id) =>
			['chef', 'empath', 'monk'].includes(session.game.seats[id].characterId!)
		);
		expect([...suggested[0].candidates].sort()).toEqual([...townsfolk].sort());
		expect(placeableSetupReminders(suggested)).toEqual([]);
		const empath = townsfolk.find((id) => session.game.seats[id].characterId === 'empath')!;
		session = run(session, ctx, {
			type: 'ApplySetupReminders',
			placements: [{ seatId: empath, reminder: { characterId: 'drunk', label: 'Is The Drunk' } }]
		});
		expect(
			setupReminders(session.game, testCharacters).some((r) => r.label === 'Is The Drunk')
		).toBe(false);
		const truths = session.game.seating.map((id) =>
			trueCharacter(session.game, id, testCharacters)
		);
		expect([...truths].sort()).toEqual(['chef', 'drunk', 'imp', 'monk', 'poisoner']);
		expect(session.game.bag!.order).toEqual([]);
	});
});

// Trevor, 2026-10-19: Random never lands on a selection the page would warn about, whatever
// the setup changes (https://wiki.bloodontheclocktower.com/Baron,
// https://wiki.bloodontheclocktower.com/Huntsman) or exclusive jinxes in play.
describe('validRandomSelection', () => {
	const editions = ['tb', 'bmr', 'snv'] as const;
	const seeded = (seed: number) => () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
	for (const edition of editions) {
		const characters = [...data.byId.values()].filter(
			(c) => c.edition === edition && c.type !== 'traveller'
		);
		const scriptOrder = characters.map((c) => c.id);
		const jinxes = scriptFacts(characters, data.jinxes).jinxes;
		it.each([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])(
			`${edition}: every random selection for %i players is valid`,
			(players) => {
				const random = seeded(players * 31 + edition.length);
				for (let i = 0; i < 60; i++) {
					const input = { players, scriptCharacters: characters, scriptOrder, lookup, jinxes };
					const result = validRandomSelection({ ...input, selection: {}, random });
					expect(result.ok).toBe(true);
					if (result.ok)
						expect(selectionProblems({ ...input, selection: result.selection })).toEqual([]);
				}
			}
		);
	}

	// Trevor, 2026-10-31: everyone past 15 is a Traveller
	// (https://wiki.bloodontheclocktower.com/Setup), from any edition
	// (https://wiki.bloodontheclocktower.com/Travellers): a script listing none still gets them.
	it.each([16, 18, 20])('a script with no Travellers still fills %i players', (players) => {
		const travellers = [...data.byId.values()].filter((c) => c.type === 'traveller');
		const tb = travellers.filter((c) => c.edition === 'tb');
		const others = travellers.filter((c) => c.edition !== 'tb');
		const random = seeded(players);
		for (let i = 0; i < 20; i++) {
			const input = { players, scriptCharacters: TB, scriptOrder: TB.map((c) => c.id), lookup };
			const result = validRandomSelection({
				...input,
				selection: {},
				random,
				fallbackTravellers: [tb, others]
			});
			expect(result.ok).toBe(true);
			if (!result.ok) continue;
			const picked = Object.keys(result.selection).filter((id) => lookup(id)?.type === 'traveller');
			expect(picked).toHaveLength(players - 15);
			// The edition's Travellers come first, the rest only once they run out.
			expect(picked.filter((id) => lookup(id)?.edition === 'tb')).toHaveLength(
				Math.min(players - 15, tb.length)
			);
		}
	});

	it("uses the script's own Travellers before any other", () => {
		const scapegoat = data.byId.get('scapegoat')!;
		const others = [...data.byId.values()].filter(
			(c) => c.type === 'traveller' && c.id !== 'scapegoat'
		);
		const characters = [...TB, scapegoat];
		const result = validRandomSelection({
			players: 17,
			selection: {},
			scriptCharacters: characters,
			scriptOrder: characters.map((c) => c.id),
			lookup,
			random: seeded(4),
			fallbackTravellers: [others]
		});
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.selection.scapegoat).toBe(1);
	});

	it('lists every other Traveller only when the recommended ones are too few', () => {
		const all = [...data.byId.values()];
		const scapegoat = data.byId.get('scapegoat')!;
		const more = moreTravellers([...TB, scapegoat], all);
		expect(more.some((c) => c.id === 'scapegoat')).toBe(false);
		expect(more.every((c) => c.type === 'traveller')).toBe(true);
		expect(listMoreTravellers(TB, 0)).toBe(false);
		expect(listMoreTravellers(TB, 1)).toBe(true);
		expect(listMoreTravellers([...TB, scapegoat], 1)).toBe(false);
		expect(listMoreTravellers([...TB, scapegoat], 2)).toBe(true);
	});

	it('a game whose types all come from the bag has no one to add beyond the table', () => {
		const all = [...data.byId.values()];
		const scapegoat = data.byId.get('scapegoat')!;
		expect(recommendedTravellers([scapegoat], 'tb', all, WEREWOLF)).toEqual([]);
		expect(moreTravellers([], all, WEREWOLF)).toEqual([]);
	});

	it("lists the recommended Travellers: the script's own, then its edition's", () => {
		const all = [...data.byId.values()];
		const harlot = data.byId.get('harlot')!;
		const ids = recommendedTravellers([...TB, harlot], 'tb', all).map((c) => c.id);
		expect(ids[0]).toBe('harlot');
		expect(ids.slice(1).sort()).toEqual(
			all
				.filter((c) => c.type === 'traveller' && c.edition === 'tb')
				.map((c) => c.id)
				.sort()
		);
		expect(recommendedTravellers(TB, undefined, all)).toEqual([]);
	});

	it('says why instead of choosing when nothing fits', () => {
		// Two Townsfolk and an Imp can't fill seven seats.
		const result = validRandomSelection({
			players: 7,
			selection: {},
			scriptCharacters: script(['washerwoman', 'chef', 'imp']),
			scriptOrder: ['washerwoman', 'chef', 'imp'],
			lookup,
			random: sequence(0.3),
			tries: 5
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.problems.length).toBeGreaterThan(0);
	});

	// Trevor, 2026-10-19: locked characters stay in play through every Random.
	it('keeps locked characters and stays valid around them', () => {
		const characters = [...data.byId.values()].filter(
			(c) => c.edition === 'tb' && c.type !== 'traveller'
		);
		const scriptOrder = characters.map((c) => c.id);
		const locked = { baron: 1, drunk: 1, empath: 1 };
		for (let i = 0; i < 60; i++) {
			const input = { players: 9, scriptCharacters: characters, scriptOrder, lookup };
			const result = validRandomSelection({ ...input, selection: locked, random: seeded(i + 3) });
			expect(result.ok).toBe(true);
			if (!result.ok) continue;
			expect(result.selection).toMatchObject(locked);
			expect(selectionProblems({ ...input, selection: result.selection })).toEqual([]);
		}
	});

	it('says why when the locked characters make a valid selection impossible', () => {
		const characters = [...data.byId.values()].filter((c) => c.edition === 'tb');
		const result = validRandomSelection({
			players: 7,
			selection: { imp: 1, poisoner: 1, spy: 1 },
			scriptCharacters: characters,
			scriptOrder: characters.map((c) => c.id),
			lookup,
			random: seeded(1),
			tries: 5
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.problems.length).toBeGreaterThan(0);
	});

	it('finds the Damsel for a Huntsman, or leaves the Huntsman out', () => {
		const characters = script([
			'huntsman',
			'chef',
			'empath',
			'monk',
			'soldier',
			'mayor',
			'damsel',
			'saint',
			'poisoner',
			'imp'
		]);
		const scriptOrder = characters.map((c) => c.id);
		for (let i = 0; i < 40; i++) {
			const result = validRandomSelection({
				players: 6,
				selection: {},
				scriptCharacters: characters,
				scriptOrder,
				lookup,
				random: seeded(i + 7)
			});
			expect(result.ok).toBe(true);
			if (result.ok && result.selection.huntsman) expect(result.selection.damsel).toBe(1);
		}
	});
});

// https://wiki.bloodontheclocktower.com/Lunatic: the Lunatic is shown a Demon token.
describe('standInKind (its believesType rule)', () => {
	it('asks for a Demon for the Lunatic, nothing for others', () => {
		expect(standInKind(data.byId.get('lunatic')!)).toBe('demon');
		expect(standInKind(data.byId.get('chef')!)).toBeUndefined();
	});

	it('asks for a Demon for a custom character with the same rule', () => {
		const dreamer = {
			...data.byId.get('chef')!,
			id: 'daydreamer',
			type: 'outsider' as const,
			rules: { believesType: 'demon' as const }
		};
		expect(standInKind(dreamer)).toBe('demon');
	});
});
