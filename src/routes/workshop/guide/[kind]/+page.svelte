<script lang="ts">
	import { SHARED_KINDS } from '#lib/core/modes/shared-kinds.ts';
	import FileGuidePage from '#lib/features/workshop/file-guide/FileGuidePage.svelte';
	import KindGuidePage from '#lib/features/workshop/file-guide/KindGuidePage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const kind = $derived(SHARED_KINDS.find((k) => k === params.kind));
</script>

<!-- A kind the app doesn't know (an old or mistyped link) shows every kind. -->
{#if kind}
	{#key kind}<KindGuidePage {kind} />{/key}
{:else}
	<FileGuidePage />
{/if}
