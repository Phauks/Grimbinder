<script lang="ts">
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { openPictureLink } from '#lib/features/pictures/picture-check-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * An admin hides a picture of someone's Tabletop Simulator table, which only its link finds.
	 * It then opens as a report, with the decision and the account every other picture has.
	 */
	let {
		open = $bindable(false),
		onopened
	}: { open?: boolean; onopened: (report: number) => void } = $props();

	let link = $state('');
	let busy = $state(false);

	async function hide(): Promise<void> {
		busy = true;
		try {
			const report = await openPictureLink(link);
			if (report === undefined) {
				toast(t('pictures.linkEmpty'));
				return;
			}
			open = false;
			link = '';
			onopened(report);
		} catch (error) {
			toast(t('reports.loadFailed'), errorMessage(error));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('pictures.byLink')}>
	<p>{t('pictures.byLinkLine')}</p>
	<TextField label={t('pictures.link')} type="url" bind:value={link} />
	{#snippet actions()}
		<ModalActions
			disabled={busy || !link.trim()}
			onCancel={() => (open = false)}
			onConfirm={() => void hide()}
		/>
	{/snippet}
</Dialog>

<style>
	p {
		margin: 0 0 var(--space-3);
	}
</style>
