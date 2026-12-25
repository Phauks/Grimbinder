import { t } from '#lib/i18n/locale.svelte.ts';
import type { RoomTemplate } from '#lib/ui/seating/room-map.ts';
import { laidOut, PICTURE_BOARD, templateName } from '#lib/ui/seating/room-templates.ts';
import { newRoomNumber, type Room, type RoomList } from '#lib/ui/seating/rooms.ts';

/** A room's name, or "Room" when it has none. */
export const roomName = (room: Room): string => room.name.trim() || t('room.rooms.unnamed');

/** What a room's picture shows: a ready-made layout is laid out for its seats. */
const drawn = (room: Room) => laidOut(room.map, room.seats, PICTURE_BOARD);

/** "10 seat spots" (New game's Room list, a room's card). */
export const spotsText = (room: Room): string => {
	const n = drawn(room).spots.length;
	return n === 1 ? t('room.rooms.spots.one') : t('room.rooms.spots', { n });
};

/** "2 blockers" (a room's card). */
export const blockersText = (room: Room): string => {
	const n = drawn(room).blockers.length;
	return n === 1 ? t('room.rooms.blockers.one') : t('room.rooms.blockers', { n });
};

/** "Room 3": a new room's name, the lowest number no room is named with. */
export const newRoomName = (list: RoomList): string =>
	t('room.rooms.defaultName', {
		n: newRoomNumber(list, (n) => t('room.rooms.defaultName', { n }))
	});

/** "Long table", then "Long table 2": a new room's name when it starts from a layout. */
export const layoutRoomName = (list: RoomList, template: RoomTemplate): string => {
	const name = templateName(template);
	const named = (n: number) => (n === 1 ? name : t('room.layout.another', { name, n }));
	return named(newRoomNumber(list, named));
};
