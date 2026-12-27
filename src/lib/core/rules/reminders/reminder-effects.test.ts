/**
 * Effects the Storyteller picks for a reminder (`pickedEffect`): the Lucky Horseshoe's Something Bad
 * (Lucky Horseshoe). How to Run lists poisoned, mad or no vote today
 * and recommends death, no ability for a day or no vote for a day; its example has the Demon
 * kill no one on the next night.
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { undo } from '#lib/core/engine/log.ts';
import { refused, warned } from '#lib/core/model/fixtures.test-support.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import type { ReminderEffectKind } from '#lib/core/data/parts/picked-effect.ts';
import { abilityState } from '#lib/core/rules/abilities/ability.ts';
import { dayReminders, dayStateFromGame } from '#lib/core/rules/day/day-reminders.ts';
import { nightStepAlerts } from '#lib/core/rules/night/night-alerts.ts';
import {
	effectDeath,
	effectNight,
	pickedEffectOf,
	stopsKillingTonight
} from './reminder-effects.ts';

describe('pickedEffect', () => {
	const base = scenario(['cardcounter', 'pianoplayer', 'outlaw'])
		.rule('luckyhorseshoe')
		.newDay()
		.reminder('outlaw', 'luckyhorseshoe', 'Something Bad')
		.reminder('cardcounter', 'luckyhorseshoe', 'Protected');
	const bad = base.game.seats[base.seat('outlaw')].reminders[0];
	const protectedToken = base.game.seats[base.seat('cardcounter')].reminders[0];
	const pick = (
		night: number,
		reminderId = bad.reminderId,
		kind: ReminderEffectKind = 'no-kill'
	) => ({
		type: 'SetReminderEffect' as const,
		reminderId,
		effect: { kind, night }
	});
	const outlaw = base.seat('outlaw');
	/** The day view's lines about the marked player, as plain text. */
	const lines = (s: typeof base) =>
		dayReminders(dayStateFromGame(s.game, (id) => s.characters.get(id), undefined, s.characters))
			.groups.flatMap((g) => g.reminders.map((r) => ({ group: g.group, r })))
			.filter(({ r }) => /^luckyhorseshoe#(mad|no-vote-today|dies)@/.test(r.key))
			.map(({ group, r }) => [
				group,
				r.segments
					.map((x) =>
						x.kind === 'text' ? x.text : x.kind === 'character' ? x.ref.characterId : ''
					)
					.join(' ')
			]);

	it('is offered on its token only', () => {
		expect(pickedEffectOf(base.game, bad, base.characters)).toEqual({
			token: 'Something Bad',
			effects: ['no-kill', 'poisoned', 'mad', 'no-vote-today', 'no-ability-today', 'dies']
		});
		expect(pickedEffectOf(base.game, protectedToken, base.characters)).toBeUndefined();
	});

	it('acts on the next night: the coming one by day, the one after tonight at night', () => {
		expect(effectNight(base.game, false)).toBe(2);
		expect(effectNight(base.game, true)).toBe(3);
	});

	it('stops the marked player killing on its night only', () => {
		const picked = base.do(pick(2));
		expect(picked.game.seats[base.seat('outlaw')].reminders[0].effect).toEqual({
			kind: 'no-kill',
			night: 2
		});
		expect(stopsKillingTonight({ kind: 'no-kill', night: 2 }, picked.game)).toBe(true);
		expect(nightStepAlerts(picked.game, 'outlaw', picked.characters).map((a) => a.kind)).toEqual([
			'no-kill'
		]);
		const later = base.do(pick(3));
		expect(
			nightStepAlerts(later.game, 'outlaw', later.characters).map((a) => a.kind)
		).not.toContain('no-kill');
	});

	it('poisons the marked player while it is marked', () => {
		const picked = base.do(pick(2, bad.reminderId, 'poisoned'));
		const state = abilityState(picked.game, outlaw, picked.characters);
		expect(state.works).toBe(false);
		expect(state.impairments.map((i) => [i.reason, i.source.characterId])).toEqual([
			['poisoned', 'luckyhorseshoe']
		]);
		// No time limit: still poisoned days later, until the Storyteller clears it.
		expect(abilityState(picked.newDay().newDay().game, outlaw, picked.characters).works).toBe(
			false
		);
		const cleared = picked.do({ type: 'SetReminderEffect', reminderId: bad.reminderId });
		expect(abilityState(cleared.game, outlaw, cleared.characters).works).toBe(true);
	});

	it('takes the ability away for a day, ending at the next New day', () => {
		const picked = base.do(pick(2, bad.reminderId, 'no-ability-today'));
		expect(
			abilityState(picked.game, outlaw, picked.characters).impairments.map((i) => i.reason)
		).toEqual(['no-ability']);
		expect(abilityState(picked.newDay().game, outlaw, picked.characters).works).toBe(true);
		// Picked at night, it waits for the coming day.
		const atNight = base.do(pick(3, bad.reminderId, 'no-ability-today'));
		expect(abilityState(atNight.game, outlaw, atNight.characters).works).toBe(true);
		expect(abilityState(atNight.newDay().game, outlaw, atNight.characters).works).toBe(false);
	});

	it('lists a player who may not vote today, for that day only', () => {
		const picked = base.do(pick(2, bad.reminderId, 'no-vote-today'));
		expect(lines(picked)).toEqual([
			['vote', 'outlaw may not vote today, because of luckyhorseshoe']
		]);
		expect(lines(picked.newDay())).toEqual([]);
	});

	it('lists a mad player while it is marked', () => {
		const picked = base.do(pick(2, bad.reminderId, 'mad'));
		expect(lines(picked)).toEqual([['madness', 'outlaw must bluff, because of luckyhorseshoe']]);
		expect(lines(picked.newDay())).toEqual([
			['madness', 'outlaw must bluff, because of luckyhorseshoe']
		]);
	});

	it('offers marking the player dead by the Lucky Horseshoe, until they die', () => {
		expect(effectDeath(base.game, bad.reminderId)).toBeUndefined();
		const picked = base.do(pick(2, bad.reminderId, 'dies'));
		expect(effectDeath(picked.game, bad.reminderId)).toBe(outlaw);
		expect(lines(picked)).toEqual([['execution-death', 'outlaw dies, because of luckyhorseshoe']]);
		const dead = picked.do({
			type: 'SetDead',
			seatId: outlaw,
			dead: true,
			cause: 'luckyhorseshoe'
		});
		expect(dead.game.seats[outlaw].deathCause).toBe('luckyhorseshoe');
		expect(effectDeath(dead.game, bad.reminderId)).toBeUndefined();
		expect(lines(dead)).toEqual([]);
	});

	it('clears and undoes, and warns on a token whose rules do not list it', () => {
		const picked = base.do(pick(2));
		const cleared = picked.do({ type: 'SetReminderEffect', reminderId: bad.reminderId });
		expect('effect' in cleared.game.seats[base.seat('outlaw')].reminders[0]).toBe(false);
		expect(
			undo(picked.session).game.seats[base.seat('outlaw')].reminders[0].effect
		).toBeUndefined();
		expect(warned(picked.session, picked.ctx, pick(2))).toEqual(['no-change']);
		expect(warned(base.session, base.ctx, pick(2, protectedToken.reminderId))).toEqual([
			'effect-not-listed'
		]);
		expect(refused(base.session, base.ctx, pick(0))).toBe('invalid-effect');
	});

	// Trevor, 2026-11-02: "Allow for something not hard coded for something bad as well".
	it('takes something else the Storyteller writes, without acting on it', () => {
		const other = pick(2, bad.reminderId, 'other');
		expect(warned(base.session, base.ctx, other)).toEqual([]);
		const s = base.do(other).do({
			type: 'SetReminderNote',
			reminderId: bad.reminderId,
			note: 'Swaps seats with the Card Counter'
		});
		const token = s.game.seats[outlaw].reminders[0];
		expect(token).toMatchObject({
			effect: { kind: 'other' },
			note: 'Swaps seats with the Card Counter'
		});
		expect(abilityState(s.game, outlaw, s.characters).works).toBe(true);
		expect(stopsKillingTonight(token.effect, s.game)).toBe(false);
		expect(effectDeath(s.game, bad.reminderId)).toBeUndefined();
		expect(lines(s)).toEqual([]);
	});

	it('reads its token and known effects', () => {
		const issues = new Issues();
		parseCharacterRules({ pickedEffect: { token: 'B', effects: ['x'] } }, 'y', issues, ['A']);
		expect(issues.list).toEqual([
			'y.pickedEffect.token: not one of this character’s reminders',
			'y.pickedEffect.effects[0]: unknown value "x"'
		]);
	});
});
