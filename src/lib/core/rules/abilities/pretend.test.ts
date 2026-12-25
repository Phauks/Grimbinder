/**
 * The Storyteller's pretend evil team (M26). With the Sceptic in play there are no evil
 * players, and the Storyteller simulates evil characters that are not in play
 * (Sceptic). The pretend team lets information fit them.
 */
import { describe, expect, it } from 'vitest';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { publicProjection } from '#lib/core/sync/public-projection.ts';
import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { pretendChoices, pretendGame, pretendTeam } from './pretend.ts';
import { validInformation } from '#lib/core/rules/night/info/valid-info.ts';

// Seats in a circle: the Sceptic, the Piano Player, the Card Counter, the Deputy.
const cast = ['sceptic', 'pianoplayer', 'cardcounter', 'deputy'];

describe('setting the pretend team', () => {
	it('records and clears a seat’s pretend character', () => {
		const s = scenario(cast).do((at) => ({
			type: 'SetPretend',
			seatId: at.seat('cardcounter'),
			characterId: 'outlaw'
		}));
		expect(pretendTeam(s.game, s.characters)).toEqual([
			{ seatId: s.seat('cardcounter'), characterId: 'outlaw' }
		]);
		const cleared = s.do({ type: 'SetPretend', seatId: s.seat('cardcounter') });
		expect(cleared.game.pretend).toBeUndefined();
	});

	it('warns without a character that allows it, or for a character that is not evil', () => {
		const s = scenario(['pianoplayer', 'cardcounter', 'deputy']);
		expect(
			warned(s.session, s.ctx, {
				type: 'SetPretend',
				seatId: s.seat('cardcounter'),
				characterId: 'outlaw'
			})
		).toContain('no-pretend-team');
		const a = scenario(cast);
		expect(
			warned(a.session, a.ctx, {
				type: 'SetPretend',
				seatId: a.seat('cardcounter'),
				characterId: 'barkeep'
			})
		).toContain('not-pretend-type');
	});

	it('counts for nothing once no character that allows it is in play', () => {
		const s = scenario(cast)
			.do((at) => ({ type: 'SetPretend', seatId: at.seat('cardcounter'), characterId: 'outlaw' }))
			.do((at) => ({
				type: 'AssignCharacter',
				seatId: at.seat('sceptic'),
				characterId: 'saloonowner'
			}));
		expect(pretendTeam(s.game, s.characters)).toEqual([]);
		expect(pretendGame(s.game, s.characters)).toBeUndefined();
	});
});

describe('information that fits the pretend team', () => {
	it('suggests the Piano Player’s number as if the pretend Outlaw were evil', () => {
		const s = scenario(cast).do((at) => ({
			type: 'SetPretend',
			seatId: at.seat('cardcounter'),
			characterId: 'outlaw'
		}));
		const picker = infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters)!;
		expect(picker.options.map((o) => o.number)).toContain(0);
		expect(picker.pretend?.map((o) => o.number)).toEqual([1]);
		expect(picker.anyAllowed).toBe(true);
	});

	it('has no pretend options without a pretend team', () => {
		const s = scenario(cast);
		expect(
			infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters)!.pretend
		).toBeUndefined();
	});
});

describe('secrecy and the game’s end', () => {
	it('never reaches the players’ phones', () => {
		const s = scenario(cast).do((at) => ({
			type: 'SetPretend',
			seatId: at.seat('cardcounter'),
			characterId: 'outlaw'
		}));
		expect(JSON.stringify(publicProjection(s.game))).not.toContain('outlaw');
	});

	it('a dead pretend Demon does not end the game', () => {
		const s = scenario(cast)
			.do((at) => ({ type: 'SetPretend', seatId: at.seat('cardcounter'), characterId: 'outlaw' }))
			.dies('cardcounter');
		expect(gameEnds(s.game, s.characters)).toEqual([]);
	});
});

describe('fake team choices and information', () => {
	it('offers the script’s Minions, then its Demons', () => {
		const s = scenario(cast);
		const types = pretendChoices(s.game, s.characters).map((id) => s.characters.get(id)?.type);
		expect(types.length).toBeGreaterThan(0);
		expect(types).toEqual(
			[...types].sort((a, b) => (a === 'minion' ? -1 : b === 'minion' ? 1 : 0))
		);
		expect(new Set(types)).toEqual(new Set(['minion', 'demon']));
	});

	it('lists the information that fits the fake team first, once', () => {
		const s = scenario(cast).do((at) => ({
			type: 'SetPretend',
			seatId: at.seat('cardcounter'),
			characterId: 'outlaw'
		}));
		const valid = validInformation(
			s.game,
			infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters)!
		);
		expect(valid[0]).toMatchObject({ reason: 'pretend', number: 1 });
		expect(valid.filter((v) => v.number === 1)).toHaveLength(1);
		expect(valid.find((v) => v.number === 0)?.reason).toBe('true');
	});
});
