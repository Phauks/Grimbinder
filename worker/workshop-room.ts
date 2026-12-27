/**
 * The space an account's items take in the Workshop, in the Workshop object's own storage. It is
 * one space with the account's own pictures and sounds (Trevor, 2026-12-22: "One shared space
 * for both"), whose size its plan sets: `storage-room.ts` adds the two up.
 */
import type { WorkshopPublishRequest } from '../src/lib/core/workshop/workshop.ts';
import { itemPlace, personAt, teamsOf } from './workshop-people.ts';

/** What would take more of someone's space: a publish, or handing an item to a collaborator. */
export type TakesRoom =
	| ({ to: 'publish'; account: string } & Pick<WorkshopPublishRequest, 'id' | 'as'>)
	| { to: 'hand-over'; id: string; name: string };

/** The bytes of kept files and pictures an account's items hold. */
export function bytesHeld(sql: SqlStorage, author: string): number {
	return sql
		.exec<{ n: number }>(
			`SELECT
				(SELECT COALESCE(SUM(version.bytes), 0) FROM version JOIN item ON item.id = version.item
					WHERE item.author = ?1 AND version.kept = 1) +
				(SELECT COALESCE(SUM(picture.bytes), 0) FROM picture JOIN item ON item.id = picture.item
					WHERE item.author = ?1) AS n`,
			author
		)
		.one().n;
}

/** What every account's items hold, those that hold anything. */
export function bytesByAuthor(sql: SqlStorage): [author: string, bytes: number][] {
	return sql
		.exec<{ author: string; n: number }>(
			`SELECT item.author, SUM(held.bytes) AS n FROM item JOIN (
				SELECT item, bytes FROM version WHERE kept = 1
				UNION ALL SELECT item, bytes FROM picture
			) AS held ON held.item = item.id GROUP BY item.author HAVING n > 0`
		)
		.toArray()
		.map(({ author, n }) => [author, n]);
}

/** The bytes of kept files and pictures one item holds. */
export function itemBytes(sql: SqlStorage, id: string): number {
	return sql
		.exec<{ n: number }>(
			`SELECT (SELECT COALESCE(SUM(bytes), 0) FROM version WHERE item = ?1 AND kept = 1) +
				(SELECT COALESCE(SUM(bytes), 0) FROM picture WHERE item = ?1) AS n`,
			id
		)
		.one().n;
}

/**
 * Whose space it takes: an item's owner, whoever publishes its new version, or the team a new one
 * goes up as. Undefined when there is nobody; the change itself then says why it is refused.
 */
export function whoseRoom(sql: SqlStorage, change: TakesRoom): string | undefined {
	if (change.to === 'hand-over') {
		return personAt(sql, itemPlace(change.id), change.name)?.account;
	}
	const { account, id, as } = change;
	if (id !== undefined) {
		return sql.exec<{ author: string }>('SELECT author FROM item WHERE id = ?', id).toArray()[0]
			?.author;
	}
	return as === undefined
		? account
		: teamsOf(sql, account).find((team) => team.name === as)?.account;
}

/** From now on it takes `next`'s space. */
export function giveItem(sql: SqlStorage, id: string, next: { account: string; name: string }) {
	sql.exec('UPDATE item SET author = ?, author_name = ? WHERE id = ?', next.account, next.name, id);
}
