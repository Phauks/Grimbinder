<script lang="ts">
	import { FONT_IDS } from '#lib/core/data/fonts.ts';
	import { FONTS } from '#lib/ui/fonts/catalogue.ts';
</script>

<!-- Every font the app offers, who made it and its licence, which each font asks to travel
     with it (2026-12-22). -->
<ul>
	{#each FONT_IDS as id (id)}
		{@const font = FONTS[id]}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a href="https://fontsource.org/fonts/{id}" target="_blank" rel="noopener">{font.family}</a>
			<span class="source">{font.by} · {font.licence ?? 'SIL Open Font License 1.1'}</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 var(--space-2);
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	a {
		color: inherit;
	}
	.source {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
