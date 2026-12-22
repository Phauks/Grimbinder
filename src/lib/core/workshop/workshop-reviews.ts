/**
 * Reviews of a Workshop item (round 2, approved by Trevor 2026-12-18: "reviews like Steam"):
 * recommended or not, with a few words, one per account and never from the item's own author.
 * Each names the version it was written about, since a later one may have fixed what it says.
 */
import { isObject } from '../data/validate.ts';
import { plainText } from './plain-text.ts';

/** The longest a review may be. */
export const MAX_REVIEW = 1500;
/** How many reviews an item's page brings, newest first; the counts cover every one. */
export const REVIEWS_SHOWN = 100;

export interface WorkshopReview {
	/** Names the review when it is deleted; says nothing about the account that wrote it. */
	id: string;
	/** The username it was written under. */
	author: string;
	recommend: boolean;
	text: string;
	/** The item's version it was written about. */
	version: number;
	/** When it was written or last edited. */
	at: number;
	edited: boolean;
}

/** An item's reviews, as its page shows them. */
export interface WorkshopReviews {
	/** Every review, and how many of them recommend it. */
	count: number;
	recommended: number;
	/** The signed-in account's own, which `list` leaves out. */
	mine?: WorkshopReview;
	/** The newest `REVIEWS_SHOWN`, newest first. */
	list: WorkshopReview[];
}

/** `POST /api/workshop/items/<id>/review`: writes the account's review, or changes it. */
export interface WorkshopReviewRequest {
	recommend: boolean;
	text: string;
	/** The version the person has, or the newest. */
	version: number;
}

/** The share of an item's reviews that recommend it, 0 to 1; undefined with none. */
export function recommendedShare(reviews: WorkshopReviews): number | undefined {
	return reviews.count === 0 ? undefined : reviews.recommended / reviews.count;
}

/** A review as sent, or undefined when it can't be one: it always says something. */
export function readReview(body: unknown): WorkshopReviewRequest | undefined {
	if (!isObject(body) || typeof body.recommend !== 'boolean') return undefined;
	const text = plainText(body.text, MAX_REVIEW);
	const version = body.version;
	if (!text || typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
		return undefined;
	}
	return { recommend: body.recommend, text, version };
}
