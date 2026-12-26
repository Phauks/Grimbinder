<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import InstallSteps from './InstallSteps.svelte';
	import { installApp } from './install-app.svelte.ts';

	/**
	 * The Install app dialog (Trevor, 2026-11-16, option B): opened by every Install app button
	 * (Settings, the menu, Settings > Data) through `installApp.start()`, with the steps for this
	 * browser (InstallSteps). Drawn once in the layout, which downloads it the first time it opens.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog bind:open title={t('settings.installApp')}>
	<InstallSteps route={installApp.route} />
</Dialog>
