import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { analyseSelection, planBag } from '#lib/core/rules/setup/bag-plan.ts';
import { scriptFacts } from '#lib/core/rules/setup/script-facts.ts';
import { buildErrors, setupWarningMessages } from './build-check.ts';

const data = testGameData();
const lookup = (id: string) => data.byId.get(id);

function check(
	players: number,
	ids: string[],
	standIns: Record<string, string> = {},
	travellerMax?: number
) {
	const selection: Record<string, number> = {};
	for (const id of ids) selection[id] = (selection[id] ?? 0) + 1;
	const scriptOrder = [...new Set(ids)];
	const analysis = analyseSelection({
		players,
		selection,
		scriptOrder,
		lookup,
		travellersInBag: travellerMax
	});
	const plan = planBag({
		selection,
		scriptCharacters: scriptOrder.map((id) => lookup(id)!),
		lookup,
		standIns,
		random: () => 0
	});
	const travellers = ids.filter((id) => lookup(id)?.type === 'traveller').length;
	return buildErrors({ analysis, issues: plan.issues, travellers, travellerMax });
}

describe('buildErrors', () => {
	// https://beardytas.com/garden-of-djinn/stowed-away/: up to 2 Travellers in the bag.
	it('flags more Travellers than a special rule lets into the bag', () => {
		const six = ['barkeep', 'pianoplayer', 'deputy', 'hiredhand', 'apothecary', 'outlaw'];
		expect(check(8, [...six, 'fallguy', 'quickdraw'], {}, 2)).toEqual([]);
		expect(check(9, [...six, 'fallguy', 'quickdraw', 'panhandler'], {}, 2)).toContain(
			'3 Travellers chosen; a special rule allows up to 2 in the bag.'
		);
	});

	it('is empty for a clean selection', () => {
		expect(check(5, ['barkeep', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'])).toEqual([]);
	});

	it('flags a missing Demon and the wrong bag size', () => {
		const errors = check(5, ['barkeep', 'pianoplayer', 'deputy', 'apothecary']);
		expect(errors.some((e) => /Demon/.test(e))).toBe(true);
		expect(errors.some((e) => /4 characters chosen for 5 players/.test(e))).toBe(true);
	});

	it('flags copies the rules do not allow', () => {
		const errors = check(5, ['barkeep', 'barkeep', 'deputy', 'apothecary', 'outlaw']);
		expect(errors.some((e) => /Barkeep is chosen 2 times/.test(e))).toBe(true);
	});

	it('flags counts that ignore a setup change (Railroad Tycoon: +2 Outsiders)', () => {
		expect(
			check(7, [
				'barkeep',
				'pianoplayer',
				'deputy',
				'cardcounter',
				'bookkeeper',
				'railroadtycoon',
				'outlaw'
			])
		).not.toEqual([]);
	});

	it('flags missing Travellers beyond 15 players', () => {
		const ids = [
			...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'],
			...['coroner', 'deputy', 'telegraphoperator'],
			...['hiredhand', 'folkhero'],
			...['apothecary', 'peepingtom', 'righthand', 'outlaw']
		];
		expect(check(16, ids).some((e) => /0 Travellers chosen; expected 1/.test(e))).toBe(true);
		expect(check(16, [...ids, 'votesnatcher'])).toEqual([]);
	});
});

describe('setupWarningMessages', () => {
	const name = (id: string) => lookup(id)?.name ?? id;
	const analyse = (ids: string[]) =>
		analyseSelection({
			players: 5,
			selection: Object.fromEntries(ids.map((id) => [id, 1])),
			scriptOrder: ids,
			lookup,
			findByName: (n) => [...data.byId.values()].find((c) => c.name === n)?.id
		});
	const chosen = ['bellringer', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'];

	// Bell Ringer: the Cattle Baron must be in play.
	it('keeps the swap advice when the Cattle Baron is on the script', () => {
		const script = [...chosen, 'cattlebaron'].map((id) => lookup(id)!);
		const reqs = scriptFacts(script, data.jinxes).requirements;
		const messages = setupWarningMessages(analyse(chosen).warnings, reqs, name);
		expect(messages.some((m) => /swap a Townsfolk for the Cattle Baron/.test(m))).toBe(true);
	});

	it('says the Cattle Baron is not on the script when it is not', () => {
		const reqs = scriptFacts(
			chosen.map((id) => lookup(id)!),
			data.jinxes
		).requirements;
		const messages = setupWarningMessages(analyse(chosen).warnings, reqs, name);
		expect(messages).toContain(
			'Bell Ringer needs the Cattle Baron in play, but the Cattle Baron isn’t on the script.'
		);
		expect(messages.some((m) => /swap a Townsfolk/.test(m))).toBe(false);
	});
});
