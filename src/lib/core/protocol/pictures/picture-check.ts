/**
 * The check of pictures people show to others (Trevor, 2026-12-25: "Allow pictures that don't
 * pass for the user to either choose to remove or to escalate to admin"). The server names each
 * picture by the SHA-256 of its bytes, so a decision about one holds wherever it is used.
 *
 *   POST /api/pictures/check         the picture's bytes          -> 200 PictureAnswer
 *   POST /api/pictures/ask           the picture's bytes          -> 200 PictureAnswer
 *   POST /api/pictures/link          (admin) PictureLink          -> 200 PictureLinkAnswer
 *   GET  /api/reports/<id>/picture   (admin)                      -> 200 the picture
 *   POST /api/reports/<id>/picture   (admin) PictureDecision      -> 204
 */
import { MAX_ROOM_IMAGE_BYTES } from '../../sync/room-images.ts';
import { REPORT_RULES, type ReportRule } from '../reports/report-rules.ts';

export const PICTURE_CHECK_API = '/api/pictures/check';
export const PICTURE_ASK_API = '/api/pictures/ask';
export const PICTURE_LINK_API = '/api/pictures/link';

/** The largest picture checked: the largest a room or the Workshop takes. */
export const MAX_CHECKED_BYTES = MAX_ROOM_IMAGE_BYTES;

/**
 * `fine` shows to others. `held` didn't pass and nobody was asked; `asked` waits for an admin;
 * an admin said no to a `removed` one.
 */
export const PICTURE_STATES = ['fine', 'held', 'asked', 'removed'] as const;
export type PictureState = (typeof PICTURE_STATES)[number];

export interface PictureAnswer {
	state: PictureState;
}

/**
 * What an admin decides about a picture they were asked about. `child-abuse` hides it from
 * everyone as `remove` does, and keeps a locked copy that no page or route opens, as US law asks
 * of what is reported (18 USC 2258A).
 */
export const PICTURE_DECISIONS = ['allow', 'remove', 'child-abuse'] as const;
export type PictureVerdict = (typeof PICTURE_DECISIONS)[number];

/**
 * The rules an admin removes a picture for. Not the one about people under 18: removing deletes
 * the picture, and one that breaks that rule must be locked away and reported (`child-abuse`).
 */
export type PictureRule = Exclude<ReportRule, 'minors'>;
export const PICTURE_RULES = REPORT_RULES.filter((rule): rule is PictureRule => rule !== 'minors');
export const isPictureRule = (value: unknown): value is PictureRule =>
	(PICTURE_RULES as readonly unknown[]).includes(value);

export interface PictureDecision {
	decision: PictureVerdict;
	/** With `remove`, which must name it: the rule the picture broke, as its owner is told. */
	rule?: PictureRule;
}

/**
 * The link of a picture in someone's Tabletop Simulator table, put online or opened in a room,
 * which nobody can list.
 */
export interface PictureLink {
	link: string;
}

/** The report an admin decides about it in; none when no picture is there any more. */
export interface PictureLinkAnswer {
	report?: number;
}

/** What the server answers when a picture that can't show yet is put where others would see it. */
export const PICTURE_HELD_STATUS = 422;

export const readPictureAnswer = (value: unknown): PictureState | undefined =>
	PICTURE_STATES.find((state) => state === (value as Partial<PictureAnswer> | null)?.state);

export const reportPicturePath = (id: number): string => `/api/reports/${id}/picture`;

/** `/api/reports/<id>/picture` -> id, else undefined. */
export function parseReportPicturePath(pathname: string): number | undefined {
	const match = /^\/api\/reports\/(\d{1,9})\/picture$/.exec(pathname);
	return match ? Number(match[1]) : undefined;
}
