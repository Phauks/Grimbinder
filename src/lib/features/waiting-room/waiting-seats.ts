import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import type { TableSeat } from '#lib/features/table-game/TableGameScreen.svelte';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The waiting room's ring: the Storyteller first while they are in it, then everyone waiting. */
export function waitingSeats(
	code: string,
	people: readonly LobbyPerson[],
	storyteller: Omit<LobbyPerson, 'id'> | undefined,
	you: string
): TableSeat[] {
	const seat = ({ id, name, avatar, picture }: LobbyPerson): TableSeat => ({
		seat: id,
		name,
		own: id === you,
		avatar: avatar ?? 'initials',
		...(picture ? { picture: roomImagePath(code, picture) } : {}),
		marks: id === STORYTELLER ? [{ text: t('room.lobby.storyteller'), kind: 'now' }] : []
	});
	return [...(storyteller ? [{ ...storyteller, id: STORYTELLER }] : []), ...people].map(seat);
}

/** How many people wait, as the waiting room's status line. */
export function waitingCount(count: number): string {
	return count ? t('room.waiting.people', { count }) : t('room.waiting.nobody');
}
