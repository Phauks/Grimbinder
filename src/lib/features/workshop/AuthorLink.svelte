<script lang="ts">
	import { DELETED_AUTHOR } from '#lib/core/workshop/workshop.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';

	/** The username of whoever published or wrote something in the Workshop, to their profile. */
	let { name }: { name: string } = $props();
</script>

{#if name === DELETED_AUTHOR}
	{name}
{:else}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- profileHref resolves it -->
	<a href={profileHref(name)}>{name}</a>
{/if}

<style>
	a {
		display: inline-flex;
		align-items: center;
		text-underline-offset: 0.15em;
		overflow-wrap: anywhere;
	}
</style>
