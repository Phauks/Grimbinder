import { expect, it, vi } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { nightTalkOf, nightTalkSeen } from './night-talk.ts';

it('saves one choice beside the others, and shows it at once', () => {
	const save = vi.fn();
	const night = nightTalkOf(MAIN_GAME, { atNight: { voice: true } }, save);
	expect([night.on('voice'), night.on('chat'), night.allowed('chat')]).toEqual([true, false, true]);
	night.change?.('chat', true);
	expect(save).toHaveBeenCalledWith({ atNight: { voice: true, chat: true } });
});

it('has nothing to change in a game with no nights, or for a player', () => {
	const phases = MAIN_GAME.rounds.phases.filter((phase) => phase.runs === 'day');
	const noNights = { ...MAIN_GAME, rounds: { ...MAIN_GAME.rounds, phases } };
	expect(nightTalkOf(noNights, {}, vi.fn()).allowed('chat')).toBe(false);
	const seen = nightTalkSeen(MAIN_GAME.communication);
	expect([seen.on('chat'), seen.allowed('chat'), seen.change]).toEqual([false, false, undefined]);
});

it('has whom players may message, which the night’s private messages follow', () => {
	const save = vi.fn();
	expect(nightTalkOf(MAIN_GAME, {}, save).privateWith).toBe('neighbours');
	expect(nightTalkOf(MAIN_GAME, {}, save, 'anyone').privateWith).toBe('anyone');
	const none = nightTalkOf(MAIN_GAME, { privateWith: 'none' }, save, 'anyone');
	expect([none.privateWith, none.allowed('private')]).toEqual(['none', false]);
	none.changePrivateWith?.('anyone');
	expect(save).toHaveBeenCalledWith({ privateWith: 'anyone' });
	const seen = nightTalkSeen(MAIN_GAME.communication);
	expect([seen.privateWith, seen.changePrivateWith]).toEqual(['neighbours', undefined]);
});
