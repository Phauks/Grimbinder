import { nightStepAlerts } from '#lib/core/rules/night/night-alerts.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightStepAlerts',
	about: "The alerts on `character`'s night step now, such as { kind: 'no-kill', source }.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return nightStepAlerts(at.game, character as string, at.characters);
	}
};
