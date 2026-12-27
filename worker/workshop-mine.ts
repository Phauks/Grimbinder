/** My items (worker/workshop.ts): what an account published, works on and was given. */
import type { WorkshopItem, WorkshopMine } from '../src/lib/core/workshop/workshop.ts';
import type { CreditRequest } from '../src/lib/core/workshop/credited-accounts.ts';
import type { WorkshopInvitation } from '../src/lib/core/workshop/workshop-people.ts';
import { creditedOn, creditRequests } from './workshop-credited.ts';
import { type ItemRow, toItem } from './workshop-item.ts';
import { itemPlace, peopleAt, teamsOf } from './workshop-people.ts';
import { betasOf } from './workshop-share.ts';

/** What the account published, and what of others' it works on, newest change first in each. */
export function worksOn(
	sql: SqlStorage,
	account: string
): { published: WorkshopItem[]; shared: WorkshopItem[] } {
	const published = sql
		.exec<ItemRow>('SELECT * FROM item WHERE author = ? ORDER BY updated DESC', account)
		.toArray()
		.map(toItem);
	const shared = sql
		.exec<ItemRow>(
			`SELECT item.* FROM item WHERE author <> ?1 AND EXISTS (SELECT 1 FROM person
				WHERE person.account = ?1 AND person.accepted = 1 AND person.role = 'collaborator'
					AND person.place IN ('item:' || item.id, 'team:' || item.author))
				ORDER BY updated DESC`,
			account
		)
		.toArray()
		.map(toItem);
	return { published, shared };
}

/** What the account is asked to join and hasn't answered: teams, items not hidden, then credits. */
function invitationsOf(sql: SqlStorage, account: string): (WorkshopInvitation | CreditRequest)[] {
	const items = sql
		.exec<{ id: string; name: string; kind: string; from_name: string }>(
			`SELECT item.id, item.name, item.kind, person.from_name FROM person
				JOIN item ON person.place = 'item:' || item.id
				WHERE person.account = ? AND person.accepted = 0 AND item.hidden = 0
				ORDER BY person.at DESC`,
			account
		)
		.toArray();
	return [
		...teamsOf(sql, account, false).map(({ name }) => ({ from: name, team: name })),
		...items.map(({ id, name, kind, from_name }) => ({
			from: from_name,
			item: { id, name, kind: kind as WorkshopItem['kind'] }
		})),
		...creditRequests(sql, account)
	];
}

/** Everything My items shows the account. */
export function mineOf(sql: SqlStorage, account: string): WorkshopMine {
	const { published, shared } = worksOn(sql, account);
	return {
		published,
		shared,
		given: sql
			.exec<ItemRow>(
				`SELECT item.* FROM item JOIN person ON person.place = 'item:' || item.id
					WHERE person.account = ? AND person.role <> 'collaborator' AND item.hidden = 0
					ORDER BY item.updated DESC`,
				account
			)
			.toArray()
			.map(toItem),
		favourites: sql
			.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
			.toArray()
			.map((row) => row.item),
		teams: teamsOf(sql, account).map((team) => team.name),
		invitations: invitationsOf(sql, account),
		betas: betasOf(sql, account),
		collaborators: Object.fromEntries(
			published.flatMap(({ id }) => {
				const people = peopleAt(sql, itemPlace(id), false);
				return people.length ? [[id, people.map((person) => person.name)]] : [];
			})
		),
		credited: Object.fromEntries(
			[...published, ...shared].flatMap(({ id }) => {
				const accounts = creditedOn(sql, id, true);
				return accounts.length ? [[id, accounts]] : [];
			})
		)
	};
}
