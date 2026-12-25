/**
 * What Home's On now lists (plan M191): friends' invites first, since a game won't wait, then
 * games on in this account's groups, then public games with a seat to take. A room in two of
 * them is listed once.
 */
import type { PublicGame } from '#lib/core/sync/public-games.ts';
import type { FriendInvite, RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
import type { GroupGame } from '#lib/core/protocol/groups/groups-protocol.ts';

export type OnNowRow = { room: string; person: RowPerson } & (
	| { kind: 'invite'; invite: FriendInvite }
	| { kind: 'group'; group: string; game: GroupGame }
	| { kind: 'public'; game: PublicGame }
);

/** How many rows Home keeps room for. */
export const ON_NOW_ROWS = 3;

export function onNowRows(
	invites: readonly FriendInvite[],
	groups: readonly { name: string; games: readonly GroupGame[] }[],
	open: readonly PublicGame[]
): OnNowRow[] {
	const rows: OnNowRow[] = [
		...invites.map((invite): OnNowRow => ({
			kind: 'invite',
			room: invite.code,
			person: invite.from,
			invite
		})),
		...groups.flatMap((group) =>
			group.games.map((game): OnNowRow => ({
				kind: 'group',
				room: game.room,
				person: game.storyteller,
				group: group.name,
				game
			}))
		),
		...open.map((game): OnNowRow => ({
			kind: 'public',
			room: game.code,
			person: { username: game.host ?? null, icon: null },
			game
		}))
	];
	return rows
		.filter((row, i) => rows.findIndex((r) => r.room === row.room) === i)
		.slice(0, ON_NOW_ROWS);
}
