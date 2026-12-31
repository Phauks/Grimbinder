<script lang="ts">
	import { page } from '$app/state';
	import EventsPage from '#lib/features/events/EventsPage.svelte';
	import type { LayoutProps } from './$types';

	/** The list and what is open from it are one page, so opening another keeps the list's place. */
	let { children }: LayoutProps = $props();
</script>

<EventsPage id={page.params.id} />
{@render children()}
