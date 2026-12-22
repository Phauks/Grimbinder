/**
 * Who a Workshop item is for (Trevor, 2026-12-22: "Allow private sharing and beta access to
 * workshop items" and "Beta access may be a code, not just a role"; mockups-13, option A). An
 * item shows to everyone, to anyone with its link, or only to the people its owner adds. A new
 * version may go to beta testers first: people added as testers, whoever works on the item, and
 * anyone with its beta code, which also opens an item kept to added people.
 */
import { isObject } from '#lib/core/data/validate.ts';

/** `everyone`: Search and Charts list it. `link`: only its link finds it. `people`: added ones. */
export const WORKSHOP_ACCESS = ['everyone', 'link', 'people'] as const;
export type WorkshopAccess = (typeof WORKSHOP_ACCESS)[number];

export const readAccess = (value: unknown): WorkshopAccess | undefined =>
	WORKSHOP_ACCESS.find((access) => access === value);

/**
 * What a person added to an item may do: download it, also get its beta versions, or also work
 * on it. Only a collaborator accepts first, since their name shows on the item.
 */
export const SHARE_ROLES = ['viewer', 'tester', 'collaborator'] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];

export const readShareRole = (value: unknown): ShareRole | undefined =>
	SHARE_ROLES.find((role) => role === value);

/** What an item's owner and their team see of its beta code. */
export interface BetaCode {
	/** Left out while there is none. */
	code?: string;
	/** Times it was entered. */
	uses: number;
}

/** A beta code is this many letters and digits, in two groups. */
export const BETA_CODE_LENGTH = 8;
/** Its characters: 32, so a random byte picks one evenly, and without L, O, 0 and 1, which read alike. */
export const BETA_CODE_LETTERS = 'ABCDEFGHIJKMNPQRSTUVWXYZ23456789';
const BETA_CODE = new RegExp(`^[${BETA_CODE_LETTERS}]{${BETA_CODE_LENGTH}}$`);

/** The code as typed or pasted, without spaces and in capitals; undefined when it can't be one. */
export function readBetaCode(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const code = value.replace(/[\s-]/g, '').toUpperCase();
	return BETA_CODE.test(code) ? code : undefined;
}

/**
 * The header a request about an item carries its beta code in: never the path or a query string,
 * which the Worker's logs keep. Cloudflare hides headers with "key" in their name from logs.
 */
export const BETA_CODE_HEADER = 'X-Beta-Key';

/** `POST /api/workshop/items/<id>/share`: one change by whoever manages the item. */
export type ShareChange = { access: WorkshopAccess } | { code: 'new' | 'off' };

/** The change in `body`, checked; undefined when it isn't exactly one. */
export function readShareChange(body: unknown): ShareChange | undefined {
	if (!isObject(body)) return undefined;
	if (body.code !== undefined) {
		return body.access === undefined && (body.code === 'new' || body.code === 'off')
			? { code: body.code }
			: undefined;
	}
	const access = readAccess(body.access);
	return access && { access };
}

/** The item's sharing after a change, or why it didn't happen. */
export type ShareResult =
	{ ok: true; access: WorkshopAccess; betaCode: BetaCode } | { ok: false; reason: 'needs-private' };
