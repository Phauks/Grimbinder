<script lang="ts">
	import type { FlagShape } from '#lib/core/profile/flag-art.ts';

	/** A flag's shapes (`core/profile/flag-art.ts`), inside an SVG with the flag's box. */
	let { shapes }: { shapes: readonly FlagShape[] } = $props();
</script>

{#each shapes as { d, fill, stroke, width }, i (i)}<path
		{d}
		fill={fill ?? 'none'}
		{stroke}
		stroke-width={width}
	/>{/each}
