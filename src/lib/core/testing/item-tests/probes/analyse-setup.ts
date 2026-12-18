import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'analyseSetup',
	about:
		'The setup check of `inPlay` (character ids, one per token, rule characters too) for `players` players: expected counts, warnings ({ code, characters? }) and notes.',
	game: false,
	args: { players: { kind: 'players' }, inPlay: { kind: 'characters' } },
	run: (input, { players, inPlay }) => {
		const lookup = lookupOf(input);
		return analyseSetup({
			ruleset: rulesetOf(input.script),
			players: players as number,
			inPlay: (inPlay as string[]).map((id) => {
				const found = lookup.get(id);
				if (!found) throw new Error(`no character "${id}"`);
				return found;
			})
		});
	}
};
