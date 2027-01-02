<script lang="ts">
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import NewGame from '#lib/features/grimoire/NewGame.svelte';
</script>

<Page fill full>
	<ErrorBoundary area="grimoire">
		<NewGame />
	</ErrorBoundary>
</Page>
