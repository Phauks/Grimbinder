<script lang="ts">
	/**
	 * Why a character has no part in the night ("Not in play", "Dead", "Not tonight"), wherever
	 * the whole script's night order is listed: a filled badge beside the name, the band's own
	 * colours swapped so it stands out on every team's, as the row itself keeps its full colour
	 * (Trevor, 2026-12-31). For a StepPiece's `tags`, whose row sets the colours.
	 */
	interface Props {
		/** The reason in words (`outOfNight`). */
		why: string;
	}

	let { why }: Props = $props();
</script>

<span class="out-tag" data-testid="out-of-night">{why}</span>

<style>
	.out-tag {
		flex: none;
		padding: 0.1em 0.4em;
		border-radius: var(--radius-full);
		background: var(--on-team);
		forced-color-adjust: none;
		color: var(--team);
		font-family: var(--font-control);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
		white-space: nowrap;
	}
</style>
