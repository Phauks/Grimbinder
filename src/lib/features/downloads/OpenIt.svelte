<script lang="ts">
	import type { ComputerSystem } from '#lib/core/protocol/app-files.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { Kept } from './kept.ts';
	import { thisSystem } from './ours.ts';

	/** Downloads a file, then says how to open it on the system it is for. */
	let open = $state(false);
	let system = $state<ComputerSystem>(thisSystem());

	export async function download(file: Kept): Promise<void> {
		if (!(await file.get())) return toast(t('downloads.cantGet'));
		system = file.system;
		open = true;
	}
</script>

<Dialog bind:open title={t('downloads.opening')}>
	<ol>
		<li>{t('downloads.openFile')}</li>
		{#if system !== 'linux'}<li>{t(`voice.mine.first.${system}`)}</li>{/if}
		<li>{t('downloads.then')}</li>
	</ol>
</Dialog>

<style>
	ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-inline-start: 1.4em;
	}
</style>
