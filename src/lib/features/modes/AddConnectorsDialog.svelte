<script lang="ts">
	import { libraryConnectors } from '#lib/features/scripts/library-connectors.svelte.ts';
	import WorkshopOffers from '#lib/features/workshop/WorkshopOffers.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/** The Workshop's connectors to add, from the script chooser (Trevor, 2026-12-28). */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	const added = $derived(new Set(libraryConnectors.list.map((c) => c.item)));
</script>

<Dialog
	bind:open
	title={t('modes.scriptSheet.addConnectors')}
	description={t('scripts.sites.about')}
>
	<div data-testid="connector-offers">
		<WorkshopOffers kind="connector" {added} none={t('none.connectors')} />
	</div>
	{#snippet actions()}
		<Button variant="accent" onclick={() => (open = false)}>{t('scripts.site.done')}</Button>
	{/snippet}
</Dialog>
