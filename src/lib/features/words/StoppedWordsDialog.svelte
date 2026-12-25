<script lang="ts">
	import { resolve } from '$app/paths';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { stoppedWords } from './stopped-words.svelte.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	/** Everything it sends is in the Report form first, for the person to read and change. */
	function mistake(): void {
		const { word, wrote } = stoppedWords;
		open = false;
		reportDialog.show({
			kind: 'word',
			title: t('words.report.title', { word }),
			body: t('words.report.body', { text: wrote || word })
		});
	}
</script>

<Dialog bind:open title={t('words.title')}>
	<p data-testid="stopped-word">{t('words.stopped', { word: stoppedWords.word })}</p>
	<p>
		<a href="{resolve('/terms')}#words-we-stop" target="_blank" rel="noopener">{t('words.which')}</a
		>
	</p>
	{#snippet actions()}
		<Button variant="quiet" onclick={mistake}>{t('words.mistake')}</Button>
		<Button onclick={() => (open = false)}>{t('common.close')}</Button>
	{/snippet}
</Dialog>

<style>
	p {
		margin: 0 0 var(--space-3);
		overflow-wrap: anywhere;
	}
</style>
