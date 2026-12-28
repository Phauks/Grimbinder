/** The Game designer's address with a Workshop item's shared draft open: in the hash, so no log has it. */
import { isItemId } from '#lib/core/workshop/workshop.ts';

export const draftHash = (item: string): string => `#together=${item}`;

export function itemOfHash(hash: string): string | undefined {
	const item = /^#together=(.+)$/.exec(hash)?.[1];
	return item && isItemId(item) ? item : undefined;
}
