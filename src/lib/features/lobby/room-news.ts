import type { PlayerView } from '#lib/core/sync/room.ts';

/**
 * What happens in the Room that someone on another page would want to go back for: they were
 * asked to be its Storyteller, or its game started. The device that runs the room starts it.
 */
export function roomNews(
	view: PlayerView | undefined,
	hosting: boolean
): 'asked' | 'game' | undefined {
	if (!view) return undefined;
	const { lobby, party, me } = view;
	if (lobby?.offered && lobby.offered === me.memberId) return 'asked';
	const gathering = !!lobby?.open && !party && !lobby.table;
	return gathering || hosting ? undefined : 'game';
}
