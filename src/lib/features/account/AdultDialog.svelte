<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { adultCheck } from './adult-check.svelte.ts';

	/**
	 * Asks whether someone is 18 or over (AdultQuestion), when `ensureAdult` wants to know. Asked
	 * once at most, so no screen loads it first (`scripts/check-load-size.ts`).
	 */

	/** Closed any other way than Confirm counts as no; Confirm answers first. */
	function isOpen(): boolean {
		return adultCheck.asking !== undefined;
	}
	function setOpen(value: boolean): void {
		if (!value) queueMicrotask(() => adultCheck.answer(false));
	}
</script>

<LazyDialog load={() => import('./AdultQuestion.svelte')} bind:open={isOpen, setOpen} />
