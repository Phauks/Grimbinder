<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { itemLink } from './beta-link.ts';

	/** An item's link with its QR code. */
	interface Props {
		open: boolean;
		id: string;
		name: string;
	}
	let { open = $bindable(), id, name }: Props = $props();
</script>

<Dialog bind:open title={t('workshop.shareTitle', { name })}>
	<SharePanel
		url={typeof location === 'undefined' ? undefined : itemLink(id)}
		title={name}
		qrLabel={t('workshop.shareQr', { name })}
		pending={t('workshop.shareMaking')}
	/>
</Dialog>
