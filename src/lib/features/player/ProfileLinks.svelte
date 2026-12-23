<script lang="ts">
	import { linkFacts, type ProfileLink } from '#lib/core/profile/links.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { linkIcon, linkName } from './link-icon.ts';
	import LinkText from './LinkText.svelte';

	/**
	 * Someone's links to their pages on other sites (Trevor, 2026-12-23, option B: "A row for
	 * each link", with its full address). `pills` is the short form beside other facts (a public
	 * game's page): a known site by its name, any other by its host. Each opens in a new tab and
	 * tells the other site nothing about where the reader came from.
	 */
	let { links, look = 'rows' }: { links: readonly ProfileLink[]; look?: 'rows' | 'pills' } =
		$props();
</script>

<ul class={look} data-testid="profile-links">
	{#each links as link (link)}
		{@const facts = linkFacts(link)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site's address, checked by parseLink -->
			<a href={link} title={facts.address} target="_blank" rel="noopener noreferrer nofollow">
				{#if look === 'rows'}
					<LinkText {link} />
					<span class="out"><Icon name="openInNewTab" /></span>
				{:else}
					<span class="mark"><Icon name={linkIcon(facts)} /></span>
					<span class="short">{facts.site ? linkName(facts) : facts.host}</span>
				{/if}
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		color: inherit;
		text-decoration: none;
	}
	a:hover {
		background: var(--surface-hover);
	}
	/* Rows with dividers, as the profile's other rows. */
	.rows li {
		border-top: 1px solid var(--border);
	}
	.rows a {
		padding-block: var(--space-2);
	}
	.out {
		display: grid;
		flex: none;
		color: var(--on-surface-muted);
	}
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.pills li {
		max-width: 100%;
	}
	.pills a {
		gap: var(--space-2);
		padding: 0 var(--space-3);
		border: 1px solid var(--button-edge);
		border-radius: var(--radius-full);
		font-family: var(--font-control);
	}
	.mark {
		display: grid;
		flex: none;
		color: var(--heading);
		font-size: 1.35em;
	}
	.short {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
