/**
 * Credits tied to accounts (plan M210, Trevor, 2026-12-26: "They accept first, as drawn"). An
 * item's author says which typed name is which username. That account is asked, and the name links
 * to its profile only once it accepts; until then only who works on the item sees the username.
 * Downloads never say whose account a name is.
 */
import { MAX_CREDIT_NAME, type CreditWork } from '#lib/core/data/credits.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { foldName } from './item-credits.ts';
import { isItemId } from './item-id.ts';
import { plainText } from './plain-text.ts';
import { readName } from './workshop-people.ts';
import type { WorkshopKind } from './workshop.ts';

/** Which account a credited name is, as an author says it. */
export interface CreditAccount {
	/** The name as the credits have it. */
	name: string;
	/** Their username. */
	user: string;
}

/** The same as the item keeps it. */
export interface CreditedAccount extends CreditAccount {
	/** False until they accept; only who works on the item sees them until then. */
	accepted: boolean;
}

/** The most accounts one item's credits may name. */
export const MAX_CREDIT_ACCOUNTS = 100;

/** An item someone is credited on and hasn't answered for, on their My items. */
export interface CreditRequest {
	from: string;
	credit: { id: string; name: string; kind: WorkshopKind; as: string; works: CreditWork[] };
}

/**
 * Someone's answer for every credit of theirs on an item. No, before or after accepting, takes
 * the account off and leaves the name as text; `takeOff` takes the name off too.
 */
export interface CreditAnswer {
	/** The item. */
	credit: string;
	accept: boolean;
	/** Only with no. */
	takeOff?: true;
}

/** The accounts a publish sends, each name once; undefined when any is wrong. */
export function readCreditAccounts(value: unknown): CreditAccount[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_CREDIT_ACCOUNTS) return undefined;
	const accounts: CreditAccount[] = [];
	for (const raw of value) {
		if (!isObject(raw)) return undefined;
		const name = plainText(raw.name, MAX_CREDIT_NAME);
		const user = readName(raw.user);
		if (!name || !user || accountOf(accounts, name)) return undefined;
		accounts.push({ name, user });
	}
	return accounts;
}

/** The account `name` is, among `accounts`. */
export function accountOf<T extends CreditAccount>(
	accounts: readonly T[],
	name: string
): T | undefined {
	const key = foldName(name);
	return accounts.find((account) => foldName(account.name) === key);
}

/** `person` with the profile their name links to, once they accepted. */
export function withProfile<T extends { name: string }>(
	accounts: readonly CreditedAccount[],
	person: T
): T & { user?: string } {
	const account = accountOf(accounts, person.name);
	return account?.accepted ? { ...person, user: account.user } : person;
}

/** The answer in `body`, checked. */
export function readCreditAnswer(body: unknown): CreditAnswer | undefined {
	if (!isObject(body) || !isItemId(body.credit)) return undefined;
	const { credit, accept, takeOff } = body;
	if (accept === true) return takeOff === undefined ? { credit, accept } : undefined;
	if (accept !== false || (takeOff !== undefined && takeOff !== true)) return undefined;
	return { credit, accept, ...(takeOff ? { takeOff } : {}) };
}
