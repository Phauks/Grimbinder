/**
 * The games whose roles are not characters on a script (One Night and Cheese Thief, Trevor
 * 2026-12-18) but still get an emoji each, as a game's own characters do (Trevor, 2026-12-17:
 * "emoji for our games' roles"): `character-emoji.json` names them `<game>/<role>`, and each one's
 * icon is `<game>/<role>.svg`, as `characterIcon` names a game's own character's.
 */
import { ONE_NIGHT_ROLES } from './one-night.ts';

export const CHEESE_ROLES = ['thief', 'sleepyhead', 'fallmouse'] as const;

/** Every such role, as `<game>/<role>`. */
export const TABLE_GAME_ROLES: readonly string[] = [
	...ONE_NIGHT_ROLES.map((role) => `one-night/${role}`),
	...CHEESE_ROLES.map((role) => `cheese-thief/${role}`)
];
