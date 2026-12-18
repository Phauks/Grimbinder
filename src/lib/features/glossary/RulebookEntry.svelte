<script lang="ts">
	import type { GlossaryTerm } from '#lib/core/rules/glossary.ts';
	import GlossaryText from './GlossaryText.svelte';

	let { term }: { term: GlossaryTerm } = $props();
</script>

<!--
	One rulebook entry's definition (the popover and the Glossary dialog), in our own words
	(Trevor, 2026-12-17). Other rules terms and character names in it are marked as in any game
	text; the entry's own term is left plain.
-->
<p class="definition" data-testid="rulebook-definition">
	<GlossaryText text={term.text} skip={term.id} />
</p>

<style>
	.definition {
		margin: var(--space-1) 0 var(--space-2);
	}
</style>
