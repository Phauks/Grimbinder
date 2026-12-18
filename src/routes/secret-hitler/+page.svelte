<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { electionRules } from '#lib/core/elections/rules.ts';
	import SharedElection from '#lib/features/elections/SharedElection.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
</script>

<svelte:head>
	<title>{electionRules('secret-hitler')?.name} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<SharedElection game="secret-hitler" />
</ErrorBoundary>
