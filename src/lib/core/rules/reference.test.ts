/**
 * The Character reference is built from the main game's data and our rules code. Rules cited:
 * - Hexer (the Cursed player; Hexer day reminder)
 * - Character Types (alignment from type)
 * - Glossary (Dusk, Dawn)
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { characterReference, nightPositions } from './reference.ts';
import { fullNightOrder, referenceText, sheetPosition } from '#lib/core/testing/reference.ts';

const data = testGameData();
const entries = characterReference(data);
const entry = (id: string) => entries.find((e) => e.character.id === id)!;
const name = (id: string) => data.byId.get(id)?.name ?? id;

describe('characterReference', () => {
	it('has every character once', () => {
		expect(entries).toHaveLength(data.characters.length);
		expect(new Set(entries.map((e) => e.character.id)).size).toBe(entries.length);
	});

	// Whispering Canyon
	it('shows the Whispering Canyon’s phrase as a value entered during prep', () => {
		expect(referenceText(entry('whisperingcanyon').dayReminders[0].segments, name)).toBe(
			'[Whispering Canyon] secret phrase is (PHRASE)'
		);
	});

	it('collects everything for the Hexer', () => {
		const hexer = entry('hexer');
		expect(hexer.alignment).toBe('evil');
		expect(hexer.jinxes).toEqual([]);
		expect(hexer.firstNight.position).toBe(data.nightSheet.firstNight.indexOf('hexer') + 1);
		expect(hexer.otherNight.position).toBe(data.nightSheet.otherNight.indexOf('hexer') + 1);
		expect(hexer.firstNight.text).toBe(data.byId.get('hexer')!.firstNightReminder);
		const texts = hexer.dayReminders.map((r) => referenceText(r.segments, name));
		expect(texts).toContain('[Hexer] has chosen [player with “Cursed”]');
		expect(texts).toContain('[Hexer] is poisoned / is drunk');
		expect(hexer.filters.has('day')).toBe(true);
		expect(hexer.filters.has('jinxes')).toBe(false);
	});

	it('gives setup modifiers, jinxes and the no-day reason', () => {
		expect(entry('railroadtycoon').setup?.summary).toBe('+2 Outcasts');
		expect(entry('railroadtycoon').noDayReason).toBe('setup only');
		expect(entry('railroadtycoon').filters.has('setup')).toBe(true);
		const spy = entry('peepingtom');
		expect(spy.jinxes.length).toBeGreaterThan(0);
		expect(spy.jinxes.every((j) => j.with !== 'peepingtom' && j.reason.length > 0)).toBe(true);
	});

	it('leaves alignment to the Storyteller for Travellers and to nobody for rule characters', () => {
		expect(entry('quickdraw').alignment).toBeUndefined();
		expect(entry('quickdraw').alignmentNote).toBe('Storyteller chooses');
		expect(entry('luckyhorseshoe').alignmentNote).toBe('None');
		expect(entry('hexer').alignmentNote).toBe('Evil');
	});
});

describe('nightPositions', () => {
	it('numbers each step from 1, counting Dusk', () => {
		const out = nightPositions(['dusk', 'a', 'b', 'dawn']);
		expect(out.get('dusk')).toBe(1);
		expect(out.get('b')).toBe(3);
		expect(out.get('z')).toBeUndefined();
	});
});

describe('fullNightOrder', () => {
	it('starts at Dusk and keeps the sheet’s order, with announcements after Dawn', () => {
		for (const night of ['first', 'other'] as const) {
			const steps = fullNightOrder(data, night).steps;
			expect(steps[0].id).toBe('dusk');
			const dawn = steps.findIndex((s) => s.id === 'dawn');
			expect(steps.slice(dawn + 1).every((s) => s.afterDawn)).toBe(true);
			const positions = steps.map((s) => sheetPosition(data.nightSheet, night, s.id)!);
			expect(positions).toEqual([...positions].sort((a, b) => a - b));
		}
		const first = fullNightOrder(data, 'first').steps.map((s) => s.id);
		expect(first).toContain('minioninfo');
		expect(first).toContain('demoninfo');
	});
});

describe('reference tokens', () => {
	it('groups the copies of a token and counts those the setup reminders place', () => {
		// The Plague Rider lists Poisoned twice and setup poisons both its Townsfolk neighbours.
		expect(entry('plaguerider').tokens).toEqual([
			{ label: 'Dead', global: false, copies: 1, setup: 0, firstDay: 0 },
			{ label: 'Poisoned', global: false, copies: 2, setup: 2, firstDay: 0 }
		]);
		// The Barkeep's two tokens both go down before the first night.
		expect(entry('barkeep').tokens.map((t) => [t.label, t.setup])).toEqual([
			['Citizen', 1],
			['Wrong', 1]
		]);
	});

	it('never places more of a token at setup than the character lists', () => {
		const over = entries.flatMap((e) =>
			e.problems.filter((p) => p.startsWith('Setup places')).map((p) => `${e.character.id}: ${p}`)
		);
		expect(over).toEqual([]);
	});
});
