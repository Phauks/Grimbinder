<script lang="ts">
	import { FLAG_ART } from '#lib/core/profile/flag-art.ts';
	import type { DrawnFlagId } from '#lib/core/profile/flags.ts';

	/**
	 * A flag's shapes (`core/profile/flag-art.ts`), inside an SVG with the flag's box; `ring` for
	 * the ones a ring shows. Downloaded, with every flag's drawing, the first time one shows, so
	 * a screen of people without flags never loads them.
	 */
	let { id, ring = false }: { id: DrawnFlagId; ring?: boolean } = $props();
	const art = $derived(FLAG_ART[id]);
	const shapes = $derived((ring && art.ring) || art.shapes);
</script>

{#each shapes as { d, fill, stroke, width }, i (i)}<path
		{d}
		fill={fill ?? 'none'}
		{stroke}
		stroke-width={width}
	/>{/each}
