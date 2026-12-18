<script lang="ts">
	import GroupPage from '#lib/features/groups/GroupPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

{#key params.code}
	<GroupPage code={params.code} />
{/key}
