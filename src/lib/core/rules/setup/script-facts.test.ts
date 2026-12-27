/**
 * Script facts. Each test cites the wiki page whose rule it relies on.
 */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scriptFacts } from './script-facts.ts';

const data = testGameData();
const chars = (...ids: string[]) => ids.map((id) => data.byId.get(id)!);

describe('scriptFacts', () => {
	it('counts Trouble Brewing by type, with no jinxes', () => {
		const tb = testGameScript('first-round');
		const facts = scriptFacts(tb.characters, data.jinxes);
		expect(facts.counts).toMatchObject({ townsfolk: 13, outsider: 4, minion: 4, demon: 1 });
		expect(facts.jinxes).toEqual([]);
	});

	// Drunk and Railroad Tycoon
	// both change setup (TPI's [bracketed] setup text).
	it('names the characters that change setup, in script order', () => {
		const tb = testGameScript('first-round');
		expect(scriptFacts(tb.characters, data.jinxes).modifiers.map((m) => m.id)).toEqual([
			'impostor',
			'railroadtycoon'
		]);
	});

	// Peeping Tom: the Peeping Tom and the Illusionist are jinxed.
	it('lists jinxed pairs', () => {
		const facts = scriptFacts(
			chars('peepingtom', 'illusionist', 'cardcounter', 'outlaw'),
			data.jinxes
		);
		expect(facts.jinxes.map((j) => [...j.characters].sort().join('+'))).toEqual([
			'illusionist+peepingtom'
		]);
	});

	// Bell Ringer: needs the Cattle Baron in play.
	it('flags a required character missing from the script', () => {
		expect(
			scriptFacts(chars('bellringer', 'cardcounter', 'outlaw'), data.jinxes).requirements
		).toEqual([{ id: 'bellringer', requires: 'cattlebaron', onScript: false }]);
		expect(
			scriptFacts(chars('bellringer', 'cattlebaron', 'outlaw'), data.jinxes).requirements
		).toEqual([{ id: 'bellringer', requires: 'cattlebaron', onScript: true }]);
	});
});
