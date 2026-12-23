<script lang="ts">
	import { linkFacts, type ProfileLink } from '#lib/core/profile/links.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { linkIcon, linkName } from './link-icon.ts';

	/** One link's mark and name over the address it really goes to. */
	let { link }: { link: ProfileLink } = $props();
	const facts = $derived(linkFacts(link));
</script>

<span class="icon"><Icon name={linkIcon(facts)} /></span>
<span class="text">
	<span class="name">{linkName(facts)}</span>
	<span class="address">{facts.address}</span>
</span>

<style>
	.icon {
		display: grid;
		flex: none;
		color: var(--heading);
		font-size: 1.35em;
	}
	.text {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.name {
		color: var(--heading);
		font-weight: var(--font-control-weight);
	}
	.address {
		color: var(--on-surface-muted);
		font-size: 0.9em;
		overflow-wrap: anywhere;
	}
</style>
