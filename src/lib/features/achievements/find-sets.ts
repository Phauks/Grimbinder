import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { keepSearchKind } from '#lib/features/workshop/search-kind.ts';

/** Opens Search on the Workshop's achievements sets. */
export function findSets(): void {
	keepSearchKind('achievements');
	void goto(resolve('/scripts'));
}
