import { gameOptions } from '#lib/features/modes/game-choice.ts';

/** The games one may offer, by id; an id this build doesn't know is shown as itself. */
export function gameNames(ids: readonly string[]): string {
	const options = gameOptions();
	return ids.map((id) => options.find((o) => o.value === id)?.label ?? id).join(', ');
}
