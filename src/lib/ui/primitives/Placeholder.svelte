<script lang="ts">
	/**
	 * Holds the place of words or a picture still on their way: a soft bar as tall as the text
	 * around it, or a block `lines` high (Trevor, 2026-12-25, picked "A: The shape of the page").
	 * Screen readers skip it, so what holds it says it is loading (`WaitingRows`, `DataTable`'s
	 * `waiting`).
	 */
	interface Props {
		width?: string;
		/** A block this many lines high, for a picture. */
		lines?: number;
	}
	let { width = '100%', lines }: Props = $props();
</script>

<span
	class="bar"
	class:block={lines !== undefined}
	style:width
	style:--lines={lines}
	data-placeholder=""
	aria-hidden="true"
></span>

<style>
	.bar {
		display: inline-block;
		max-width: 100%;
		height: 0.8em;
		border-radius: var(--radius-sm);
		vertical-align: middle;
		background: linear-gradient(
			100deg,
			var(--placeholder) 30%,
			var(--placeholder-light) 50%,
			var(--placeholder) 70%
		);
		background-size: 300% 100%;
		animation: pass 1.8s linear infinite;
	}
	.block {
		height: calc(var(--lines) * 1lh);
		border-radius: var(--radius-md);
	}
	@keyframes pass {
		from {
			background-position: 100% 0;
		}
		to {
			background-position: 0 0;
		}
	}
	:global(:root[data-motion-off]) .bar {
		animation: none;
	}
</style>
