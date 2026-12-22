import { describe, expect, it } from 'vitest';
import { changesWin } from './changes-win.ts';

describe('changesWin', () => {
	it('counts rules that end the game, flip or join the winner, or decide it', () => {
		expect(changesWin({ ends: [{ kind: 'executed-loses' }] })).toBe(true);
		expect(changesWin({ invertWinner: true })).toBe(true);
		expect(changesWin({ joinsWinner: true })).toBe(true);
		expect(changesWin({ alwaysWinsWith: 'good' })).toBe(true);
		expect(changesWin({ contest: { chooser: 'demon', tie: 'evil' } })).toBe(true);
		expect(changesWin({ decidedByStoryteller: true })).toBe(true);
		expect(changesWin({ winsAlone: { player: 'dead' } })).toBe(true);
	});

	it('leaves out rules that only keep the game going, and no rules at all', () => {
		expect(changesWin({ holds: [{ kind: 'death-passes', to: 'minion' }] })).toBe(false);
		expect(changesWin({ ends: [] })).toBe(false);
		expect(changesWin(undefined)).toBe(false);
		expect(changesWin(undefined, { token: 'Lover' })).toBe(false);
		expect(changesWin(undefined, { token: 'Lover', ownTeam: 'lovers' })).toBe(true);
	});
});
