import { isObject } from '../../src/lib/core/data/validate.ts';
import type { Step } from '../../src/lib/core/drafts/steps.ts';
import { pictureState } from '../pictures/state.ts';
import type { DataBinding } from '../shared-data.ts';

/** A picture held in a file, as its bytes in base64. */
const PICTURE = /^data:image\/[\w.+-]+;base64,/i;

function picturesIn(value: unknown): string[] {
	if (typeof value === 'string') return PICTURE.test(value) ? [value] : [];
	if (Array.isArray(value)) return value.flatMap(picturesIn);
	return isObject(value) ? Object.values(value).flatMap(picturesIn) : [];
}

/**
 * Whether every picture these steps bring may be shown to the others who edit the draft: the
 * same check a published one gets (worker/pictures/), before anyone else is sent it.
 */
export async function picturesPass(
	env: { DATA?: DataBinding },
	steps: readonly Step[]
): Promise<boolean> {
	const found = new Set(steps.flatMap((step) => ('value' in step ? picturesIn(step.value) : [])));
	const states = await Promise.all(
		[...found].map(async (picture) => {
			const answer = await fetch(picture).catch(() => undefined);
			return answer ? pictureState(env, await answer.arrayBuffer()) : 'held';
		})
	);
	return states.every((state) => state === 'fine');
}
