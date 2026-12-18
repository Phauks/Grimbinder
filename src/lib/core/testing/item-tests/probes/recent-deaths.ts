import { recentDeaths } from '#lib/core/engine/index.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'recentDeaths',
	about: 'The seats that died last night, to announce at dawn, in the order they died.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return recentDeaths(at.session.log, at.game).map((d) => d.seatId);
	}
};
