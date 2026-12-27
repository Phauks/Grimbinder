<script lang="ts">
	/** The hand of the app's own clock, a brass spear with a ring near its tip, pointing right. */
	interface Props {
		/** How long it is and how wide a token is, in px. */
		length: number;
		size: number;
	}

	let { length, size }: Props = $props();

	/** Everything but its length grows with the board, and stays thick enough to see on a phone. */
	const scale = $derived(Math.max(0.65, size / 90));
	const long = $derived(length / scale);
	const path = $derived(
		`M0-4.2L${long - 38}-2.4A9.5 9.5 0 0 1 ${long - 20.5}-3.2L${long} 0L${long - 20.5} 3.2A9.5 9.5 0 0 1 ${long - 38} 2.4L0 4.2Z` +
			`M${long - 34.5} 0A5.2 5.2 0 1 0 ${long - 24.1} 0A5.2 5.2 0 1 0 ${long - 34.5} 0Z`
	);
</script>

<svg viewBox="0 -14 {long} 28" aria-hidden="true"><path fill-rule="evenodd" d={path} /></svg>

<style>
	svg {
		display: block;
		inline-size: 100%;
		overflow: visible;
	}
	path {
		fill: var(--heading);
		stroke: var(--brass-deep);
	}
</style>
