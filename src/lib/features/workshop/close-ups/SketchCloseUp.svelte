<script lang="ts">
	/** The drawing a table makes together, a line from each player in their own ink: a cat. */
	const LINES = [
		'M168 128a47 47 0 1 1 94 0a47 47 0 1 1-94 0',
		'M174 103l-5-47 32 27',
		'M256 103l5-47-32 27',
		'M197 118v7M233 118v7',
		'M203 145q6 9 12 0q6 9 12 0M215 137v8',
		'M178 137l-52-8M178 145l-50 10M252 137l52-8M252 145l50 10'
	];
</script>

<div class="paper" data-scratch-paper="parchment">
	<svg viewBox="0 0 430 242">
		{#each LINES as d, i (d)}<path {d} style:stroke="var(--scratch-player-{i + 1})" />{/each}
	</svg>
</div>

<style>
	.paper {
		height: 100%;
	}
	svg {
		width: 100%;
		height: 100%;
	}
	path {
		fill: none;
		stroke-width: 4.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
