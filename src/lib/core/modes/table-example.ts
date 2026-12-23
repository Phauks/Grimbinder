import { GAME_MODE_REVISION } from './guide-fields.ts';
import { GAME_MODE_FORMAT } from './types.ts';

/** A whole file to start from, in the guide to each kind of game the app runs itself. */
export const exampleFile = <G extends object>(game: G) => ({
	kind: 'game' as const,
	format: GAME_MODE_FORMAT,
	revision: GAME_MODE_REVISION,
	id: 'my-game',
	name: 'My Game',
	version: 1,
	sources: [],
	game
});
