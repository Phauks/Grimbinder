<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ObsSteps from './ObsSteps.svelte';

	/** Set up OBS, over Your stream, with the streamer's own link to copy. */
	let { open = $bindable(false), link }: { open?: boolean; link?: string } = $props();
</script>

<Dialog bind:open size="max" title={t('obs.title')}>
	<ObsSteps {link} />
	{#snippet actions()}
		<Button variant="solid" onclick={() => (open = false)}>{t('voice.record.done')}</Button>
	{/snippet}
</Dialog>
