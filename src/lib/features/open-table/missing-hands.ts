/** Who holds cards at the open table and isn't here, which the device that runs the room knows. */
import type { HandCounts } from '#lib/core/sync/room-table.ts';

export interface Holder {
	id: string;
	/** What the room calls them; for someone who left it, that they did. */
	name: string;
	count: number;
	/** They left the room, so nothing but their hand is there. */
	left?: true;
}

export function missingHolders(
	hands: HandCounts,
	members: readonly { memberId: string; name?: string }[],
	present: readonly string[] | undefined,
	whoLeft: string
): Holder[] {
	// Until the room has said who is here, nobody is missing.
	if (!present) return [];
	return Object.entries(hands)
		.filter(([id, count]) => count > 0 && !present.includes(id))
		.map(([id, count]) => {
			const name = members.find((m) => m.memberId === id)?.name;
			return { id, count, ...(name ? { name } : { name: whoLeft, left: true as const }) };
		});
}
