import { isReplacedAfterDraw } from '#lib/core/rules/setup/bag-characters.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'isReplacedAfterDraw',
	about:
		'Whether `character` never goes in the bag, another token taking its place, and is set up after the draw.',
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return isReplacedAfterDraw(found);
	}
};
