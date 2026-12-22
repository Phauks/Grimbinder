<!-- The steps of building the bag, as tabs across the screen or the characters' column. -->
<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import type { BagSteps } from './bag-steps.svelte.ts';

	let { steps }: { steps: BagSteps } = $props();
</script>

<div class="steps">
	<Tabs
		segmented
		label={t('setup.steps')}
		tabs={steps.all}
		bind:value={() => steps.current, (step) => steps.open(step ?? 'characters')}
	/>
</div>

<style>
	.steps {
		flex: 1 1 100%;
		min-width: 0;
	}
</style>
