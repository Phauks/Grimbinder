/** An item id: lower-case letters and digits, made by the Workshop. */
const ITEM_ID = /^[a-z0-9]{10}$/;

export function isItemId(value: unknown): value is string {
	return typeof value === 'string' && ITEM_ID.test(value);
}
