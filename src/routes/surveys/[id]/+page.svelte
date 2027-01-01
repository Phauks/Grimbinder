<script lang="ts">
	import SurveyResults from '#lib/features/surveys/SurveyResults.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

{#key params.id}
	<SurveyResults id={params.id} />
{/key}
