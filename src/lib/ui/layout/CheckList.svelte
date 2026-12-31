<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * Things that come with something, or that it takes, each behind a tick: what a Supporter gets,
	 * what a role on the Contribute page does and needs. With a `detail`, the name is over it.
	 * `across` sets short ones side by side, as many as fit (what both plans have, on Plans).
	 */
	interface Props {
		items: readonly { name: string; detail?: string }[];
		across?: boolean;
	}
	let { items, across = false }: Props = $props();
</script>

<ul class:across>
	{#each items as { name, detail } (name)}
		<li>
			<Icon name="check" />
			<span
				>{#if detail}<strong>{name}</strong><span class="detail">{detail}</span
					>{:else}{name}{/if}</span
			>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.across {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
	}
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3);
		align-items: start;
	}
	strong,
	.detail {
		display: block;
	}
	.detail {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
