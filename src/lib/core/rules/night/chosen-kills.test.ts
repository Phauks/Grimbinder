/**
 * Night kills that choose something other than a player (`kills.chooses`): a named character
 * (Wanted Poster) or players who each choose to live or die
 * (Deal Maker).
 */
import { plainGame, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	killChoice,
	liveOrDieChosen,
	namedCharacterKill,
	resolveLiveOrDie
} from './chosen-kills.ts';

describe('killChoice', () => {
	it('reads what the kill chooses from the rules block', () => {
		expect(killChoice(plainGame(), 'wantedposter', testCharacters)).toBe('character');
		expect(killChoice(plainGame(), 'dealmaker', testCharacters)).toBe('live-or-die');
		expect(killChoice(plainGame(), 'outlaw', testCharacters)).toBeUndefined();
	});

	it('refuses an unknown choice', () => {
		const issues = new Issues();
		parseCharacterRules({ kills: { by: 'demon', chooses: 'seat' } }, 'x', issues);
		expect(issues.list).toHaveLength(1);
		expect(issues.list[0]).toMatch(/^x\.kills\.chooses/);
	});
});

describe('namedCharacterKill', () => {
	const s = scenario(['wantedposter', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary']);

	it('finds the player whose true character it is, dead or alive', () => {
		expect(namedCharacterKill(s.game, 'cardcounter', s.characters)).toEqual({
			storytellerChooses: false,
			seats: [s.seat('cardcounter')]
		});
		const dead = s.dies('pianoplayer', 'wantedposter');
		expect(namedCharacterKill(dead.game, 'pianoplayer', dead.characters).seats).toEqual([
			dead.seat('pianoplayer')
		]);
	});

	it('goes by the true character, not the token the player sees', () => {
		// The Drunk's player sees the Saloon Owner's token.
		const placed = scenario([
			'wantedposter',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'apothecary',
			'saloonowner'
		]).reminder('saloonowner', 'impostor', 'Is The Impostor');
		const real = placed.seat('saloonowner');
		expect(namedCharacterKill(placed.game, 'impostor', placed.characters).seats).toEqual([real]);
		expect(
			namedCharacterKill(placed.game, 'saloonowner', placed.characters).storytellerChooses
		).toBe(true);
	});

	it('lets the Storyteller choose anyone when the character is not in play', () => {
		expect(namedCharacterKill(s.game, 'newlywed', s.characters)).toEqual({
			storytellerChooses: true,
			seats: s.game.seating
		});
	});
});

describe('liveOrDieChosen', () => {
	it('lists the marked players in the order of the reminders', () => {
		const s = scenario(['dealmaker', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary'])
			.reminder('deputy', 'dealmaker', '1')
			.reminder('cardcounter', 'dealmaker', '3')
			.reminder('pianoplayer', 'dealmaker', '2');
		expect(liveOrDieChosen(s.game, 'dealmaker', s.characters)).toEqual([
			s.seat('deputy'),
			s.seat('pianoplayer'),
			s.seat('cardcounter')
		]);
	});
});

describe('resolveLiveOrDie', () => {
	const s = scenario(['dealmaker', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary']);
	const [chef, empath, monk] = [s.seat('cardcounter'), s.seat('pianoplayer'), s.seat('deputy')];

	it('kills those who choose death, when someone chooses it', () => {
		const out = resolveLiveOrDie(s.game, [
			{ seatId: chef, lives: false },
			{ seatId: empath, lives: true },
			{ seatId: monk, lives: true }
		]);
		expect(out.allDie).toBe(false);
		expect(out.results.map((r) => [r.dead, r.died, r.revived])).toEqual([
			[true, true, false],
			[false, false, false],
			[false, false, false]
		]);
	});

	it('kills everyone when everyone lives', () => {
		const out = resolveLiveOrDie(s.game, [
			{ seatId: chef, lives: true },
			{ seatId: empath, lives: true },
			{ seatId: monk, lives: true }
		]);
		expect(out.allDie).toBe(true);
		expect(out.results.every((r) => r.dead && r.died)).toBe(true);
	});

	it('counts a player who chose death but survived as alive', () => {
		const out = resolveLiveOrDie(s.game, [
			{ seatId: chef, lives: false, survives: true },
			{ seatId: empath, lives: true },
			{ seatId: monk, lives: true }
		]);
		expect(out.allDie).toBe(true);
		expect(out.results.map((r) => r.dead)).toEqual([false, true, true]);
	});

	it('brings back a dead player who chooses life, and leaves one who chooses death dead', () => {
		const dead = s.dies('cardcounter', 'dealmaker').dies('pianoplayer', 'dealmaker');
		const out = resolveLiveOrDie(dead.game, [
			{ seatId: chef, lives: true },
			{ seatId: empath, lives: false },
			{ seatId: monk, lives: true }
		]);
		expect(out.allDie).toBe(false);
		expect(out.results.map((r) => [r.dead, r.died, r.revived])).toEqual([
			[false, false, true],
			[true, false, false],
			[false, false, false]
		]);
	});

	it('chooses nobody: nobody dies', () => {
		expect(resolveLiveOrDie(s.game, [])).toEqual({ allDie: false, results: [] });
	});
});
