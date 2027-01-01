/**
 * Players' own avatar pictures in a live room (Trevor, 2026-10-27: "allow setting users
 * profile/icon in the player settings ... report image ... which will then show the image to
 * the storyteller, who can either decide to let it stand, or to remove/revoke avatar for that
 * game"). A phone uploads its picture to the room (core/sync/room-images.ts, with its own key)
 * and names it in its look; the room puts it on the phone's seat for the whole table. Any other
 * phone can report it; the Storyteller lets it stand or takes that player's picture away until
 * the next game. The room keeps the verdicts per game, so a new game starts clean.
 *
 * A laurel with a shape someone drew is reported and judged the same way (plan M245, Trevor
 * 2027-01-01: "Needs a way to report a laurel and take it off"). Its code (core/frames) stands
 * where a picture's hash does: one starts `l;` and the other is hex, so neither passes for the
 * other. Taking a laurel away leaves the player's picture, and any laurel of the app's shapes.
 */
import { drawnLaurel, hasDrawnShape, type FrameId } from '#lib/core/frames/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { RoomMember, RoomState } from './room.ts';
import { isImageHash } from './room-images.ts';

/** A player's picture is shrunk to this side on their phone before it goes anywhere. */
export const AVATAR_PICTURE_SIDE = 256;
/** Largest avatar picture a room takes; a 256 px JPEG is a small part of it. */
export const MAX_AVATAR_PICTURE_BYTES = 128 * 1024;

/** What of a player's look may be reported. */
export type Reportable = 'picture' | 'laurel';

/** One picture or drawn laurel reported by other phones, waiting for the Storyteller. */
export interface PictureReport {
	/** The picture's hash, or the laurel's code. */
	hash: string;
	/** Whose picture it is. */
	memberId: string;
	/** The members who reported it, each once. */
	reporters: string[];
	/** Milliseconds since the epoch of the first report. */
	at: number;
}

/** The room's reports and the Storyteller's verdicts, for the current game. */
export interface RoomPictures {
	reports: PictureReport[];
	/** Pictures the Storyteller let stand: reporting them again does nothing. */
	allowed: string[];
	/** Members whose picture the Storyteller took away: they show their initials this game. */
	revoked: string[];
	/** Members whose drawn laurel the Storyteller took away: they wear none with a drawn shape. */
	revokedLaurels?: string[];
}

/** What the Storyteller's device is shown of one report. */
export interface PictureReportView {
	hash: string;
	memberId: string;
	count: number;
	/** When it was first reported, to sit among players' messages; older rooms leave it out. */
	at?: number;
}

const NONE: RoomPictures = { reports: [], allowed: [], revoked: [] };

const picturesOf = (room: RoomState): RoomPictures => room.pictures ?? NONE;

/** Whether this member may show a picture in the current game. */
export function mayShowPicture(room: RoomState, memberId: string): boolean {
	return !picturesOf(room).revoked.includes(memberId);
}

/** The frame a member may show: none with a drawn shape once theirs was taken away this game. */
export function mayShowFrame(
	room: RoomState,
	memberId: string,
	frame: FrameId | undefined
): FrameId | undefined {
	const away = picturesOf(room).revokedLaurels?.includes(memberId);
	return away && drawnLaurel(frame) ? undefined : frame;
}

/** What a report of a member's picture or laurel would name, when they show one. */
const shownBy = (member: RoomMember, what: Reportable): string | undefined =>
	what === 'picture' ? member.picture : drawnLaurel(member.frame);

/** Each seated player's picture, by seat, for every grim at the table. */
export function seatPictures(members: readonly RoomMember[]): Partial<Record<SeatId, string>> {
	const pictures: Partial<Record<SeatId, string>> = {};
	for (const m of members) if (m.seatId && m.picture) pictures[m.seatId] = m.picture;
	return pictures;
}

/**
 * Seat pictures as a shared grimoire carries them (`SharedGrimoire.pictures`): each seat's
 * picture by its hash; anything malformed is left out.
 */
export function parseSeatPictures(value: unknown): Partial<Record<SeatId, string>> {
	const pictures: Partial<Record<SeatId, string>> = {};
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return pictures;
	for (const [seatId, hash] of Object.entries(value)) {
		if (isImageHash(hash)) pictures[seatId as SeatId] = hash;
	}
	return pictures;
}

/**
 * A phone reports the picture or the drawn laurel on `seatId`. Nothing changes for an empty seat, the reporter's
 * own, one the Storyteller already let stand, or a second report from the same phone.
 */
export function reportPicture(
	room: RoomState,
	reporterId: string,
	seatId: unknown,
	at: number,
	what: Reportable = 'picture'
): RoomState {
	if (typeof seatId !== 'string') return room;
	const owner = room.members.find((m) => m.seatId === seatId);
	const hash = owner && shownBy(owner, what);
	if (!hash || owner.memberId === reporterId) return room;
	if (!room.members.some((m) => m.memberId === reporterId)) return room;
	const pictures = picturesOf(room);
	if (pictures.allowed.includes(hash)) return room;
	const old = pictures.reports.find((r) => r.hash === hash && r.memberId === owner.memberId);
	if (old?.reporters.includes(reporterId)) return room;
	const report: PictureReport = old
		? { ...old, reporters: [...old.reporters, reporterId] }
		: { hash, memberId: owner.memberId, reporters: [reporterId], at };
	const reports = old
		? pictures.reports.map((r) => (r === old ? report : r))
		: [...pictures.reports, report];
	return { ...room, pictures: { ...pictures, reports } };
}

/**
 * The Storyteller's verdict on a reported picture or laurel: let it stand (`allow`), or take the
 * player's away for the rest of this game. Either way its reports are done with.
 */
export function judgePicture(room: RoomState, hash: unknown, allow: unknown): RoomState {
	const pictures = picturesOf(room);
	const report = pictures.reports.find((r) => r.hash === hash);
	if (!report || typeof allow !== 'boolean') return room;
	const reports = pictures.reports.filter((r) => r.hash !== hash);
	if (allow) {
		return {
			...room,
			pictures: { ...pictures, reports, allowed: [...pictures.allowed, report.hash] }
		};
	}
	const laurel = hasDrawnShape(report.hash);
	const key = laurel ? 'revokedLaurels' : 'revoked';
	const revoked = [...new Set([...(pictures[key] ?? []), report.memberId])];
	return {
		...room,
		pictures: { ...pictures, reports, [key]: revoked },
		members: room.members.map((m) =>
			m.memberId === report.memberId ? without(m, laurel ? 'frame' : 'picture') : m
		)
	};
}

function without(member: RoomMember, part: 'picture' | 'frame'): RoomMember {
	const rest = { ...member };
	delete rest[part];
	return rest;
}

/** The reports waiting for the Storyteller, oldest first, of what is still shown. */
export function pictureReports(room: RoomState): PictureReportView[] {
	return picturesOf(room)
		.reports.filter((r) =>
			room.members.some(
				(m) =>
					m.memberId === r.memberId &&
					shownBy(m, hasDrawnShape(r.hash) ? 'laurel' : 'picture') === r.hash
			)
		)
		.sort((a, b) => a.at - b.at)
		.map((r) => ({ hash: r.hash, memberId: r.memberId, count: r.reporters.length, at: r.at }));
}

/** A new game: every report and verdict belonged to the last one. */
export function withoutPictureVerdicts(room: RoomState): RoomState {
	if (!room.pictures) return room;
	const { pictures: _pictures, ...rest } = room;
	void _pictures;
	return rest;
}
