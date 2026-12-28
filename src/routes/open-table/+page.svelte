<script lang="ts">
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import OpenTablePage from '#lib/features/open-table/OpenTablePage.svelte';
</script>

<ErrorBoundary area="grimoire">
	<OpenTablePage />
</ErrorBoundary>
