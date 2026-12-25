/**
 * What the people an account blocks made in the Workshop (Trevor, 2026-12-25): their items and
 * reviews leave that account's lists, and nobody else's.
 */
import { WORKSHOP_API } from './workshop.ts';

/** `GET`, signed in, answers `BlockedWork`. */
export const WORKSHOP_BLOCKED_API = `${WORKSHOP_API}/blocked`;

export interface BlockedWork {
	/** Item ids. */
	items: string[];
	/** Review ids. */
	reviews: string[];
}
