<script lang="ts">
	/**
	 * A thin bar filled as far as something has got: seats taken, an achievement part way. Only a
	 * picture of a number written beside it, so screen readers skip it.
	 */
	interface Props {
		have: number;
		of: number;
		/** Muted, for a number that isn't this person's own progress. */
		quiet?: boolean;
	}

	let { have, of, quiet = false }: Props = $props();
	const share = $derived(of > 0 ? Math.min(1, Math.max(0, have / of)) : 0);
</script>

<span class="meter" class:quiet aria-hidden="true"
	><span style:inline-size="{share * 100}%"></span></span
>

<style>
	.meter {
		display: block;
		block-size: 0.25rem;
		border-radius: var(--radius-full);
		background: var(--surface-hover);
		overflow: hidden;
	}
	.meter > span {
		display: block;
		block-size: 100%;
		background: var(--heading);
	}
	.meter.quiet > span {
		background: var(--on-surface-muted);
	}
</style>
