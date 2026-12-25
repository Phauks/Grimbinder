/**
 * The game with no Demon yet (`gameEnd.ends` kind `dead-without-demon`, with `night`), M15j.
 * The Rainmaker starts a game with no Demon and makes one on its 3rd night
 * (Rainmaker): until then the game goes on without a
 * Demon; if the Rainmaker dies first, or that night passes with no Demon made, good wins.
 */
import { describe, expect, it } from 'vitest';
import { Issues } from '#lib/core/data/validate.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { gameEnds } from './game-end.ts';

// Seating: Ana Barkeep, Ben Card Counter, Cat Piano Player, Dan Deputy, Eve Rainmaker.
const start = () => scenario(['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'rainmaker']);
/** Dawn after `n` nights: day `n` has begun. */
const afterNight = (n: number) => {
	let s = start();
	for (let i = 0; i < n; i++) s = s.newDay();
	return s;
};
const ends = (s: ReturnType<typeof start>) => gameEnds(s.game, s.characters);

describe('dead-without-demon with night', () => {
	it('goes on with no Demon through day 2 and night 3', () => {
		expect(ends(start())).toEqual([]);
		expect(ends(afterNight(1))).toEqual([]);
		expect(ends(afterNight(2))).toEqual([]);
	});

	it('ends for good once night 3 is over and still no Demon was made', () => {
		// The Rainmaker was drunk on night 3, so nobody became the Demon.
		expect(ends(afterNight(3))).toMatchObject([
			{ rule: 'dead-without-demon', winner: 'good', characterId: 'rainmaker', day: 3 }
		]);
	});

	it('ends for good when the Rainmaker dies before night 3', () => {
		expect(ends(afterNight(1).execute('rainmaker'))).toMatchObject([
			{ rule: 'dead-without-demon', winner: 'good' }
		]);
	});

	it('does not end once the Rainmaker has made a Demon', () => {
		const s = afterNight(2).becomes('cardcounter', 'outlaw', 'evil').newDay();
		expect(ends(s)).toEqual([]);
		// That Demon dying ends it as usual.
		expect(ends(s.execute('cardcounter'))).toMatchObject([{ rule: 'demon-dead', winner: 'good' }]);
	});

	it('reads night as an optional number', () => {
		const issues = new Issues();
		expect(
			parseCharacterRules(
				{ gameEnd: { ends: [{ kind: 'dead-without-demon', winner: 'good', night: 3 }] } },
				'rules',
				issues
			)?.gameEnd
		).toEqual({
			ends: [
				{
					kind: 'condition',
					preset: 'dead-without-demon',
					event: 'no-demon',
					night: 3,
					winner: 'good'
				}
			]
		});
		parseCharacterRules(
			{ gameEnd: { ends: [{ kind: 'dead-without-demon', winner: 'good' }] } },
			'rules',
			issues
		);
		expect(issues.list).toEqual([]);
	});
});
