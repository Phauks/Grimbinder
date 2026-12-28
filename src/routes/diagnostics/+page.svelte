<script lang="ts">
	import DiagnosticsActions from '#lib/features/errors/DiagnosticsActions.svelte';
	import DiagnosticsPanel from '#lib/features/errors/DiagnosticsPanel.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<!-- The details for a problem report, on their own page (Trevor, 2026-12-26); they sat closed
     under About before. Copy and Download stand on the title's row. -->
<Page>
	{#snippet actions()}<DiagnosticsActions />{/snippet}
	<DiagnosticsPanel />
</Page>
