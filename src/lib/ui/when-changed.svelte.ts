/**
 * Runs `reset` when a component starts and each time `value` becomes a different one, such as
 * a game's phase: what was picked for the last one is dropped. A room sends a whole new table
 * each time anyone acts, so an effect that reads `table.phase` itself runs on every one of
 * them, and would drop a pick just as another player votes. Call it while a component starts;
 * `value` is a word, a number or a flag, compared by itself.
 */
import { untrack } from 'svelte';

export function whenChanged(value: () => string | number | boolean | undefined, reset: () => void) {
	const now = $derived(value());
	$effect.pre(() => {
		void now;
		untrack(reset);
	});
}
