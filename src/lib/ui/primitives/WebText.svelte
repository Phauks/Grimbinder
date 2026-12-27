<script lang="ts">
	import { webLinks } from '#lib/core/text/web-links.ts';

	/** What someone wrote, its web addresses as links that open beside the app. */
	let { text }: { text: string } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- outside pages -->
{#each webLinks(text) as part, i (i)}{#if part.href}<a
			href={part.href}
			target="_blank"
			rel="noopener ugc nofollow">{part.text}</a
		>{:else}{part.text}{/if}{/each}
