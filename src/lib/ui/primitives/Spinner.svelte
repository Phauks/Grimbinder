<script lang="ts">
	/**
	 * The one sign that something is loading (Trevor, 2026-10-22: "show a progress notifier if
	 * we are loading something"): a moon going through its phases, so it looks like a ball
	 * spinning in the light (Trevor, 2026-12-23: "spinning moon animations for loading screens").
	 * Sized by the surrounding text, or by `--icon-size`; pass `label` when nothing next to it
	 * says what is loading.
	 *
	 * Styles alone move it, as the app's code is often busy while it shows: its lit half turns
	 * over at new and full moon, a dark ellipse takes from it while the moon is a crescent, and a
	 * lit one adds to it past the quarters.
	 */
	interface Props {
		label?: string;
		testid?: string;
	}

	let { label, testid }: Props = $props();
</script>

<span
	class="spinner"
	role={label ? 'status' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
	data-testid={testid}
	><svg viewBox="-12 -12 24 24" aria-hidden="true">
		<circle class="dark" r="11" />
		<path class="half" d="M0 -11A11 11 0 0 1 0 11Z" />
		<circle class="dark new" r="11.2" />
		<circle class="full" r="11" />
	</svg></span
>

<style>
	.spinner {
		display: inline-grid;
		place-items: center;
		--month: 2.4s;
	}
	svg {
		width: calc(var(--icon-size) * var(--icon-scale, 1));
		height: calc(var(--icon-size) * var(--icon-scale, 1));
		fill: currentColor;
	}
	/* The dark side, solid, as it covers the lit half. */
	.dark {
		fill: color-mix(in srgb, currentColor 28%, var(--surface));
	}
	/* From new moon to new moon. The eases are a circle seen side on: slow at the rim, fast
	   across the middle. */
	.half {
		animation: turn-over var(--month) step-end infinite;
	}
	.new {
		animation: dark-side var(--month) infinite;
	}
	.full {
		animation: lit-side var(--month) infinite;
	}
	@keyframes turn-over {
		50% {
			transform: scaleX(-1);
		}
	}
	@keyframes dark-side {
		0% {
			animation-timing-function: cubic-bezier(0.12, 0, 0.39, 0);
		}
		25%,
		75% {
			transform: scaleX(0);
			animation-timing-function: cubic-bezier(0.61, 1, 0.88, 1);
		}
	}
	@keyframes lit-side {
		0%,
		25% {
			transform: scaleX(0);
			animation-timing-function: cubic-bezier(0.61, 1, 0.88, 1);
		}
		50% {
			transform: none;
			animation-timing-function: cubic-bezier(0.12, 0, 0.39, 0);
		}
		75%,
		100% {
			transform: scaleX(0);
		}
	}
	:global(:root[data-motion-off]) .spinner {
		--month: 8s;
	}
</style>
