/**
 * Tokens an execution death places by itself (`afterExecution`): the Banjo Player's Everyone Is
 * Drunk after a Minion dies by execution, never after a Traveller's exile, and only while the
 * Banjo Player lives and has their ability. Banjo Player
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';

const drunkTokens = (s: Scenario) =>
	s.game.seats[s.seat('banjoplayer')].reminders.filter((r) => r.label === 'Everyone Is Drunk');

describe('afterExecution', () => {
	const cast = ['banjoplayer', 'apothecary', 'cardcounter', 'pianoplayer', 'outlaw', 'panhandler'];
	const table = () =>
		scenario(cast).becomes('panhandler', 'panhandler', 'evil').becomes('apothecary', 'apothecary');

	it('places the token when a Minion dies by execution, once', () => {
		const s = table().execute('apothecary');
		expect(drunkTokens(s)).toMatchObject([{ characterId: 'banjoplayer' }]);
		// Already on: a second Minion's execution adds none.
		const again = s.becomes('cardcounter', 'peepingtom', 'evil').execute('cardcounter');
		expect(drunkTokens(again)).toHaveLength(1);
	});

	it('places none for a Townsfolk, a surviving Minion or a Traveller', () => {
		expect(drunkTokens(table().execute('cardcounter'))).toEqual([]);
		expect(drunkTokens(table().dies('apothecary').execute('apothecary'))).toEqual([]);
		expect(
			drunkTokens(table().do((at) => ({ type: 'Exile', seatId: at.seat('panhandler') })))
		).toEqual([]);
	});

	it('places none while the Banjo Player is dead or has no ability', () => {
		expect(drunkTokens(table().dies('banjoplayer').execute('apothecary'))).toEqual([]);
		expect(drunkTokens(table().drunk('banjoplayer').execute('apothecary'))).toEqual([]);
	});

	it('reads a character type and one of its own tokens', () => {
		const issues = new Issues();
		const ok = parseCharacterRules(
			{ afterExecution: { of: 'minion', token: 'Drunk' } },
			'x',
			issues,
			['Drunk']
		);
		expect(ok?.afterExecution).toEqual({ of: 'minion', token: 'Drunk' });
		expect(issues.list).toEqual([]);
		const bad = parseCharacterRules(
			{ afterExecution: { of: 'bluffer', token: 'Other' } },
			'x',
			issues,
			['Drunk']
		);
		expect(bad?.afterExecution).toBeUndefined();
		expect(issues.list.length).toBeGreaterThan(0);
	});

	it('reads a token for the executed player, with moves and marksSelf only alongside it', () => {
		const issues = new Issues();
		const ok = parseCharacterRules(
			{
				afterExecution: {
					on: 'executed',
					token: 'Lunch',
					moves: true,
					marksSelf: { token: 'Poisoned', alignment: 'evil' }
				}
			},
			'x',
			issues,
			['Lunch', 'Poisoned']
		);
		expect(ok?.afterExecution).toEqual({
			on: 'executed',
			token: 'Lunch',
			moves: true,
			marksSelf: { token: 'Poisoned', alignment: 'evil' }
		});
		expect(issues.list).toEqual([]);
		parseCharacterRules({ afterExecution: { token: 'Lunch', moves: true } }, 'x', issues, [
			'Lunch'
		]);
		expect(issues.list.join(' ')).toContain('only with');
	});
});
