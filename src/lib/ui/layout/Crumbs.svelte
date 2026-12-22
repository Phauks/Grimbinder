<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Where a page sits, on its byline (`Page`'s `subtitle`): the pages above it as links, nearest
	 * last ("Categories › Werewolf"). The page itself is the title, so it isn't repeated.
	 */
	interface Props {
		crumbs: readonly { label: string; href: string }[];
	}
	let { crumbs }: Props = $props();
</script>

<!-- A span, as the byline is a paragraph, which can't hold a `nav`. -->
<span class="crumbs" role="navigation" aria-label={t('common.crumbs')}>
	{#each crumbs as crumb, index (crumb.href)}
		{#if index > 0}<span aria-hidden="true">›</span>{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves href -->
		<a href={crumb.href}><span class="label">{crumb.label}</span></a>
	{/each}
</span>

<style>
	.crumbs {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	/* The byline is one short line, so each link's tap area grows past it instead. */
	a {
		position: relative;
		display: block;
		min-width: 0;
		min-height: 0;
		color: inherit;
	}
	a::after {
		content: '';
		position: absolute;
		/* Mostly below the line, where the band's foot is, not over the title and hamburger. */
		inset: calc(-1 * var(--space-1)) 0 auto;
		height: var(--tap-target);
	}
	.label {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
