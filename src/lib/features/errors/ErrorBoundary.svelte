<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { reportError } from './report.svelte.ts';

	interface Props {
		/** Where in the app this is, as in `reportError` (e.g. `grimoire`). */
		area: string;
		children: Snippet;
		/** Replaces the default "Couldn't show this" panel; give it the same size (no reflow). */
		fallback?: Snippet<[retry: () => void]>;
	}

	let { area, children, fallback }: Props = $props();

	/**
	 * SvelteKit's `handleError` (hooks.client.ts) sees a crash first and reports it with its
	 * stack; what reaches here is then a plain object, which would only add a second entry with
	 * nothing in it ("a non-error value was thrown", tester report, 2026-12-20).
	 */
	function report(error: unknown) {
		if (error instanceof Error) reportError(error, { area });
	}
</script>

<!--
	Keeps a crash in one part of a page from taking the whole app down (and with it a game in
	progress): the failure is reported and only this part shows a Try again button.
-->
<svelte:boundary onerror={report}>
	{@render children()}
	<!-- eslint-disable-next-line @typescript-eslint/no-unused-vars -- the error is already reported -->
	{#snippet failed(error, reset)}
		{#if fallback}
			{@render fallback(reset)}
		{:else}
			<div class="failed" role="status" data-testid="error-boundary">
				<p>{t('errors.partFailed')}</p>
				<Button variant="quiet" onclick={reset}>{t('errors.tryAgain')}</Button>
			</div>
		{/if}
	{/snippet}
</svelte:boundary>

<style>
	.failed {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-3);
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
		color: var(--on-surface-muted);
	}
	.failed p {
		margin: 0;
	}
</style>
