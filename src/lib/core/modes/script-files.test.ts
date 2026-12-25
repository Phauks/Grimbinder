/** Special rules inside a script (Trevor, 2026-12-22): read, kept whole and written back out. */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { loadScript, scriptToJson, toScript } from '#lib/core/data/script.ts';
import { ownScriptText, setScriptText } from '#lib/core/data/script-rules.ts';
import { readScriptRules, scriptRuleFiles } from './script-files.ts';
import { SPECIAL_RULE_FORMAT, type SpecialRule } from './types.ts';

const data = testGameData();

const quiet: SpecialRule = {
	kind: 'special-rule',
	format: SPECIAL_RULE_FORMAT,
	id: 'quiet-days',
	name: 'Quiet days',
	games: [{ id: 'botc', version: 1 }],
	sources: [],
	setup: { text: ['Nobody whispers.'] }
};
const json = (meta: object) => [
	{ id: '_meta', name: 'Dry Gulch', ...meta },
	'cardcounter',
	'outlaw'
];

describe('special rules inside a script', () => {
	it('reads each rule file, and writes them back out with the script', () => {
		const script = loadScript(json({ specialRules: scriptRuleFiles([quiet]) }), data).script;
		expect(readScriptRules(script?.meta)).toEqual({ rules: [quiet], problems: [] });
		const again = script && loadScript(scriptToJson(script), data).script;
		expect(readScriptRules(again?.meta).rules).toEqual([quiet]);
	});

	it('leaves out a rule it can’t read, saying which, and keeps the script', () => {
		const specialRules = [{ ...quiet, id: 'Not An Id' }, ...scriptRuleFiles([quiet, quiet]), 'x'];
		const { script, problems } = loadScript(json({ specialRules }), data);
		expect(script?.characters).toHaveLength(2);
		expect(problems.map((p) => p.message)).toEqual([
			'Ignored a special rule (specialRules) that is not a rule file.'
		]);
		const read = readScriptRules(script?.meta);
		expect(read.rules).toEqual([quiet]);
		expect(read.problems.map((p) => p.where)).toEqual(['Special rule Quiet days']);
	});

	it('says so when the list isn’t one', () => {
		const { script, problems } = loadScript(json({ specialRules: quiet }), data);
		expect(script?.meta.specialRules).toBeUndefined();
		expect(problems).toHaveLength(1);
	});
});

describe('a script’s own lines switched off in a game', () => {
	const meta = {
		name: 'Dry Gulch',
		bootlegger: ['Own rule.', 'Nobody whispers.'],
		bootleggerRules: { setupModifier: { outsider: 1 } } as never
	};
	const added = ['Nobody whispers.'];

	it('takes out its lines and their block, keeps the added ones, and puts them back', () => {
		const off = setScriptText(meta, false, added);
		expect(off.bootlegger).toEqual(['Nobody whispers.']);
		expect(off.bootleggerRules).toBeUndefined();
		expect(ownScriptText(off, added)).toEqual({ lines: ['Own rule.'], on: false });
		expect(setScriptText(off, true, added)).toEqual(meta);
	});

	it('changes nothing when already so, or when the script has none', () => {
		expect(setScriptText(meta, true, added)).toBe(meta);
		const none = { name: 'Plain' };
		expect(setScriptText(none, false)).toBe(none);
	});

	it('never travels with a copy of the script', () => {
		const loaded = loadScript(json({ bootlegger: ['Own rule.'] }), data).script;
		if (!loaded) throw new Error('loads');
		const off = { ...loaded, meta: setScriptText(loaded.meta, false) };
		expect(toScript(off).meta?.textOff).toBeDefined();
		expect(scriptToJson(off)[0]).not.toHaveProperty('textOff');
	});
});
