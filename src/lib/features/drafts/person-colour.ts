import type { DraftPerson } from '#lib/core/drafts/draft-protocol.ts';
import { NAME_COLOURS } from '#lib/core/profile/name-colour.ts';

/**
 * The colour someone is shown in while a draft is edited with others, on every device alike: the
 * one picked for their name, or a ready-made one by their place in the list, far from the last.
 */
export function personColour(person: DraftPerson, people: readonly DraftPerson[]): string {
	const at = Math.max(
		people.findIndex(({ id }) => id === person.id),
		0
	);
	return person.colour ?? NAME_COLOURS[(at * 3 + 7) % NAME_COLOURS.length].colour;
}
