import { describe, expect, it } from 'vitest';
import { achievementSetFile, readAchievementSet } from './achievement-set.ts';

const file = (achievements: unknown[], extra: Record<string, unknown> = {}) => ({
	kind: 'achievements',
	format: 1,
	id: 'milestones',
	name: 'Milestones',
	game: 'botc',
	achievements,
	...extra
});

const regular = {
	id: 'regular',
	name: 'Regular',
	check: { kind: 'gamesPlayed', count: 10, as: 'player', where: { minPlayers: 7 } }
};

describe('readAchievementSet', () => {
	it('reads every kind of check', () => {
		const read = readAchievementSet(
			file([
				regular,
				{
					id: 'as',
					name: 'Listener',
					character: 'pianoplayer',
					check: { kind: 'playedAs', character: 'pianoplayer' }
				},
				{ id: 'type', name: 'Demon', check: { kind: 'playedType', type: 'demon', won: true } },
				{ id: 'team', name: 'Evil', check: { kind: 'playedTeam', team: 'evil' } },
				{ id: 'turned', name: 'Turned', check: { kind: 'changed', what: 'alignment' } },
				{
					id: 'folkhero',
					name: 'Folk Hero',
					about: 'Be there when it happens.',
					check: { kind: 'inGame', where: { endReason: 'character:folkhero', finalThree: true } }
				}
			])
		);
		expect(read.ok).toBe(true);
		if (!read.ok) return;
		expect(read.set.game).toBe('botc');
		expect(read.set.achievements.map((a) => a.check.kind)).toEqual([
			'gamesPlayed',
			'playedAs',
			'playedType',
			'playedTeam',
			'changed',
			'inGame'
		]);
		expect(readAchievementSet(achievementSetFile(read.set))).toEqual(read);
	});

	it('keeps checks to the app’s own: no unknown kind, field or fact', () => {
		const bad = (check: unknown) => readAchievementSet(file([{ id: 'x', name: 'X', check }]));
		expect(bad({ kind: 'nominated' })).toMatchObject({
			ok: false,
			problem: 'bad-achievement',
			where: 'x'
		});
		expect(bad({ kind: 'playedAs', character: 'outlaw', run: 'alert(1)' }).ok).toBe(false);
		expect(bad({ kind: 'inGame', where: { votes: 3 } }).ok).toBe(false);
		expect(bad({ kind: 'inGame', where: {} }).ok).toBe(false);
		expect(bad({ kind: 'gamesPlayed', count: 0 }).ok).toBe(false);
		expect(bad({ kind: 'playedType', type: 'demon', won: false }).ok).toBe(false);
	});

	// Trevor, 2026-12-24: "Allow achievements to be hidden".
	it('keeps an achievement its maker hid, and leaves out one that says it is not', () => {
		const read = readAchievementSet(
			file([
				{ ...regular, hidden: true },
				{ ...regular, id: 'open', hidden: false }
			])
		);
		if (!read.ok) throw new Error(read.problem);
		expect(read.set.achievements.map((a) => a.hidden)).toEqual([true, undefined]);
		expect(readAchievementSet(achievementSetFile(read.set))).toEqual(read);
		expect(readAchievementSet(file([{ ...regular, hidden: 'yes' }])).ok).toBe(false);
	});

	it('names what is wrong with the file itself', () => {
		expect(readAchievementSet({ kind: 'art-pack' })).toEqual({
			ok: false,
			problem: 'not-achievements'
		});
		expect(readAchievementSet(file([regular], { format: 2 }))).toMatchObject({
			problem: 'other-format'
		});
		expect(readAchievementSet(file([regular], { game: 'Not a game!' }))).toMatchObject({
			problem: 'no-game'
		});
		expect(readAchievementSet(file([]))).toMatchObject({ problem: 'none' });
		expect(readAchievementSet(file([regular], { id: 'Bad id' }))).toMatchObject({
			problem: 'no-id'
		});
		expect(readAchievementSet(file([regular], { name: ' ' }))).toMatchObject({
			problem: 'no-name'
		});
		expect(readAchievementSet(file([regular, regular]))).toMatchObject({
			problem: 'same-id',
			where: 'regular'
		});
		expect(readAchievementSet(file([{ ...regular, name: '' }]))).toMatchObject({
			problem: 'bad-achievement'
		});
	});
});
