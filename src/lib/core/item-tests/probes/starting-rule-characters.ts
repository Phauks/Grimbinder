import { loadScript, toScript } from '#lib/core/data/index.ts';
import { startingRuleCharacters } from '#lib/core/data/script-rules.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'startingRuleCharacters',
	about:
		"The rule characters (Fabled, Loric) a game on the script starts with, by id; `script`, a script's JSON as a script file holds it (homebrew characters and _meta included), in place of the tests' script.",
	game: false,
	args: { script: { kind: 'any', optional: true } },
	run: (input, { script }) => {
		if (script === undefined) {
			return startingRuleCharacters(input.script, characterLookup(input.data, input.script));
		}
		const loaded = loadScript(script, input.data);
		if (!loaded.script) throw new Error('the script did not load');
		const given = toScript(loaded.script);
		return startingRuleCharacters(given, characterLookup(input.data, given));
	}
};
