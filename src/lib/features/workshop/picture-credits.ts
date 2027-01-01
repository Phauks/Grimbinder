import { withProfile, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
import { picturePlace } from '#lib/core/workshop/item-credits.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';

/** Who made one of an item's pictures, by its place; `accounts` says whose each name is. */
export const pictureCredits = (
	{ credits, pictures = [] }: Pick<WorkshopItem, 'credits' | 'pictures'>,
	picture: number,
	accounts: readonly CreditedAccount[] = []
) =>
	(credits?.find(({ place }) => place === picturePlace(pictures[picture] ?? ''))?.people ?? []).map(
		(person) => withProfile(accounts, person)
	);
