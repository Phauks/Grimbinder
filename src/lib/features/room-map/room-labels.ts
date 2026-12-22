import { t } from '#lib/i18n/locale.svelte.ts';
import { newRoomNumber, type Room, type RoomList } from '#lib/ui/seating/rooms.ts';

/** A room's name, or "Room" when it has none. */
export const roomName = (room: Room): string => room.name.trim() || t('room.rooms.unnamed');

/** "10 seat spots" (New game's Room list, a room's card). */
export const spotsText = (room: Room): string => {
	const n = room.map.spots.length;
	return n === 1 ? t('room.rooms.spots.one') : t('room.rooms.spots', { n });
};

/** "2 blockers" (a room's card). */
export const blockersText = (room: Room): string => {
	const n = room.map.blockers.length;
	return n === 1 ? t('room.rooms.blockers.one') : t('room.rooms.blockers', { n });
};

/** "Room 3": a new room's name, the lowest number no room is named with. */
export const newRoomName = (list: RoomList): string =>
	t('room.rooms.defaultName', {
		n: newRoomNumber(list, (n) => t('room.rooms.defaultName', { n }))
	});
