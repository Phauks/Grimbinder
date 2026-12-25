import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
import { withGainedSteps } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withGainedSteps',
	about:
		'The night steps added for the gained abilities held now, on the `first` or `other` nights, placed by the night sheet: { id, character, gained, reminder }.',
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		const sheet = nightSheetOf(rulesetOf(input.script), input.data);
		return withGainedSteps(
			[],
			at.game,
			at.characters,
			night as 'first' | 'other',
			night === 'first' ? sheet.firstNight : sheet.otherNight,
			sheet.firstNight
		);
	}
};
