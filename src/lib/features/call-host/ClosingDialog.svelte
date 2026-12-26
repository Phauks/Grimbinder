<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { closeApp } from '#lib/ui/own-app.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<ConfirmDialog
	bind:open
	title={t('voice.closing.title')}
	description={t('voice.closing.what')}
	onConfirm={() => void closeApp()}
/>
