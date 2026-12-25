import { roleKey } from '#lib/core/sync/seat-roles.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';

/**
 * One showing of this player's own character, by name: a new character, or Show characters
 * pressed again, is another, so a card closed for the last one opens for it. None while they
 * may not see it.
 */
export function characterShowing(
	view: Pick<PlayerView, 'role' | 'roleUntil'> | undefined
): string | undefined {
	return view?.role && `${roleKey(view.role)}@${view.roleUntil ?? ''}`;
}
