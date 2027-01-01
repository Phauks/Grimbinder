/**
 * Gifts of Pro that wait behind a link (src/lib/core/payments/open-gifts.ts), in the one ReportBox:
 * whoever opens a link has only its secret, and the gift outlives its buyer's account. What the
 * buyer wrote to a friend in the app is here too, from the order until the friend is told.
 */
import {
	GIFT_SENDS_MAX,
	type GiftWay,
	type OpenGifts
} from '../../src/lib/core/payments/open-gifts.ts';
import type { ShownOpenGift } from '../../src/lib/core/payments/payments-api.ts';

export const OPEN_GIFT_TABLE = `
	CREATE TABLE IF NOT EXISTS open_gift (
		-- Our own id for the order, as its payment has it.
		order_id TEXT PRIMARY KEY,
		way TEXT NOT NULL,
		-- What its link ends with; NULL for a friend in the app.
		secret TEXT UNIQUE,
		-- Who bought it; '' once their account is gone.
		giver_id TEXT NOT NULL,
		-- The address to email, for a month at most, or the buyer's note of who a link is for.
		for_whom TEXT NOT NULL,
		message TEXT NOT NULL,
		at INTEGER NOT NULL,
		-- The provider's id for the payment and the months of Pro; NULL until it is paid for.
		payment TEXT,
		months INTEGER,
		-- How often its email was tried, and whether the last one went out.
		sends INTEGER NOT NULL DEFAULT 0,
		sent INTEGER NOT NULL DEFAULT 0,
		-- Who used it: NULL for nobody yet, '' once their account is gone.
		used_by TEXT
	)`;

export interface NewOpenGift {
	order: string;
	way: GiftWay;
	secret: string | null;
	giverId: string;
	forWhom: string;
	message: string;
	at: number;
}

/** One that is paid for. */
export interface OpenGift extends NewOpenGift {
	secret: string;
	payment: string;
	months: number;
	sends: number;
	sent: boolean;
	usedBy: string | null;
}

type Row = Omit<OpenGift, 'sent'> & { sent: number } & Record<string, SqlStorageValue>;

const paidRows = (sql: SqlStorage, where: string, ...values: SqlStorageValue[]): OpenGift[] =>
	sql
		.exec<Row>(
			`SELECT order_id AS "order", way, secret, giver_id AS giverId, for_whom AS forWhom, message,
			 at, payment, months, sends, sent, used_by AS usedBy
			 FROM open_gift WHERE secret IS NOT NULL AND payment IS NOT NULL AND ${where}`,
			...values
		)
		.toArray()
		.map((row) => ({ ...row, sent: row.sent === 1 }));

export function orderOpenGift(sql: SqlStorage, gift: NewOpenGift): void {
	sql.exec(
		`INSERT INTO open_gift (order_id, way, secret, giver_id, for_whom, message, at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		gift.order,
		gift.way,
		gift.secret,
		gift.giverId,
		gift.forWhom,
		gift.message,
		gift.at
	);
}

export function openGiftPaid(sql: SqlStorage, order: string, id: string, months: number): void {
	sql.exec(
		'UPDATE open_gift SET payment = ?, months = ? WHERE order_id = ? AND payment IS NULL',
		id,
		months,
		order
	);
}

export const openGiftByOrder = (sql: SqlStorage, order: string): OpenGift | undefined =>
	paidRows(sql, 'order_id = ?', order)[0];

export const openGiftBySecret = (sql: SqlStorage, secret: string): OpenGift | undefined =>
	paidRows(sql, 'secret = ?', secret)[0];

export const openGiftsFrom = (sql: SqlStorage, giverId: string): OpenGift[] =>
	paidRows(sql, 'giver_id = ?', giverId);

/** Its link stops. Answers who had used it already, whose gift the caller ends. */
export function endOpenGift(sql: SqlStorage, order: string): string | undefined {
	const usedBy = openGiftByOrder(sql, order)?.usedBy;
	if (typeof usedBy === 'string') return usedBy || undefined;
	sql.exec('DELETE FROM open_gift WHERE order_id = ?', order);
	return undefined;
}

/**
 * The first account to ask has it, and the same one again after a lost answer. The address and the
 * message go then: nobody needs them any more.
 */
export function useOpenGift(
	sql: SqlStorage,
	secret: string,
	account: string
): OpenGift | undefined {
	sql.exec(
		`UPDATE open_gift SET used_by = ?, message = '',
		 for_whom = CASE way WHEN 'email' THEN '' ELSE for_whom END
		 WHERE secret = ? AND payment IS NOT NULL AND used_by IS NULL`,
		account,
		secret
	);
	const gift = openGiftBySecret(sql, secret);
	return gift?.usedBy === account ? gift : undefined;
}

const canSend = ({ way, forWhom, sends, usedBy }: OpenGift): boolean =>
	way === 'email' && forWhom !== '' && usedBy === null && sends < GIFT_SENDS_MAX;

/**
 * Counts one more email of it before that goes out, so two notices of one payment send one.
 * Undefined when none may: it went out already (`first`), too often, or has nowhere to go.
 */
export function takeGiftEmail(
	sql: SqlStorage,
	order: string,
	first: boolean
): OpenGift | undefined {
	const gift = openGiftByOrder(sql, order);
	if (!gift || !canSend(gift) || (first && gift.sends > 0)) return undefined;
	sql.exec('UPDATE open_gift SET sends = sends + 1, sent = 0 WHERE order_id = ?', order);
	return gift;
}

export function giftEmailSent(sql: SqlStorage, order: string): void {
	sql.exec('UPDATE open_gift SET sent = 1 WHERE order_id = ?', order);
}

/** What the buyer wrote to a friend in the app; '' once the friend was told. */
export const friendMessage = (sql: SqlStorage, order: string): string =>
	sql
		.exec<{ message: string }>(
			"SELECT message FROM open_gift WHERE order_id = ? AND way = 'friend'",
			order
		)
		.toArray()[0]?.message ?? '';

export function dropFriendMessage(sql: SqlStorage, order: string): void {
	sql.exec("DELETE FROM open_gift WHERE order_id = ? AND way = 'friend'", order);
}

/** An account is gone. What it bought that nobody has used yet still works, and says nothing of it. */
export function forgetInOpenGifts(sql: SqlStorage, account: string): void {
	sql.exec(
		'DELETE FROM open_gift WHERE giver_id = ? AND (payment IS NULL OR used_by IS NOT NULL)',
		account
	);
	sql.exec(
		"UPDATE open_gift SET giver_id = '', for_whom = '', message = '' WHERE giver_id = ?",
		account
	);
	sql.exec("UPDATE open_gift SET used_by = '' WHERE used_by = ?", account);
}

/** Orders nobody paid for go, messages never told of too, and the address of each gift. */
export function dropOldOpenGifts(sql: SqlStorage, before: number): void {
	sql.exec('DELETE FROM open_gift WHERE at < ? AND (payment IS NULL OR secret IS NULL)', before);
	sql.exec("UPDATE open_gift SET for_whom = '' WHERE at < ? AND way = 'email'", before);
}

/** One as its buyer sees it. */
export function shownOpenGift(gift: OpenGift, refunded: boolean): ShownOpenGift {
	const { way, order, forWhom, usedBy, secret, sends, sent } = gift;
	const open = usedBy === null && !refunded;
	return {
		way: way === 'email' ? 'email' : 'link',
		order,
		for: forWhom,
		used: usedBy !== null,
		...(open && { secret }),
		...(open && forWhom && sends > 0 && !sent && way === 'email' && { unsent: true as const }),
		...(open && canSend(gift) && { canSend: true as const })
	};
}

/** What `settleGift` needs of them. */
export interface OpenGiftBox {
	openGiftPaid(order: string, id: string, months: number): Promise<void>;
	openGiftByOrder(order: string): Promise<OpenGift | undefined>;
	endOpenGift(order: string): Promise<string | undefined>;
}
export const openGiftsIn = (box: OpenGiftBox): OpenGifts => ({
	paid: (order, { id, months }) => box.openGiftPaid(order, id, months),
	unused: async (order) => (await box.openGiftByOrder(order))?.usedBy === null,
	end: (order) => box.endOpenGift(order)
});
