import { expect, it, vi } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { nightTalkOf, nightTalkSeen } from './night-talk.ts';

it('saves one choice beside the others, and shows it at once', () => {
	const save = vi.fn();
	const night = nightTalkOf(BOTC, { atNight: { voice: true } }, save);
	expect([night.on('voice'), night.on('chat'), night.allowed('chat')]).toEqual([true, false, true]);
	night.change?.('chat', true);
	expect(save).toHaveBeenCalledWith({ atNight: { voice: true, chat: true } });
});

it('has nothing to change in a game with no nights, or for a player', () => {
	const phases = BOTC.rounds.phases.filter((phase) => phase.runs === 'day');
	const noNights = { ...BOTC, rounds: { ...BOTC.rounds, phases } };
	expect(nightTalkOf(noNights, {}, vi.fn()).allowed('chat')).toBe(false);
	const seen = nightTalkSeen(BOTC.communication);
	expect([seen.on('chat'), seen.allowed('chat'), seen.change]).toEqual([false, false, undefined]);
});

it('has whom players may message, which the night’s private messages follow', () => {
	const save = vi.fn();
	expect(nightTalkOf(BOTC, {}, save).privateWith).toBe('neighbours');
	expect(nightTalkOf(BOTC, {}, save, 'anyone').privateWith).toBe('anyone');
	const none = nightTalkOf(BOTC, { privateWith: 'none' }, save, 'anyone');
	expect([none.privateWith, none.allowed('private')]).toEqual(['none', false]);
	none.changePrivateWith?.('anyone');
	expect(save).toHaveBeenCalledWith({ privateWith: 'anyone' });
	const seen = nightTalkSeen(BOTC.communication);
	expect([seen.privateWith, seen.changePrivateWith]).toEqual(['neighbours', undefined]);
});
