<script lang="ts">
	import type { RequestSent } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import {
		downloadSentGame,
		openSentGame,
		sentScript
	} from '#lib/features/reports/report-files.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import JsonDialog from '#lib/ui/builder/JsonDialog.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/** What a request was sent with, which only its writer and the admins see. */
	let { sent }: { sent: RequestSent } = $props();

	let script = $state.raw<unknown[]>();
	let scriptOpen = $state(false);
	let detailsOpen = $state(false);

	async function openScript() {
		script = await sentScript(sent.report);
		scriptOpen = script !== undefined;
	}
	const facts = $derived([
		[t('reports.contactNeeded'), sent.contact],
		[t('reports.page'), sent.page],
		[t('reports.build'), sent.build],
		[t('reports.device'), sent.device]
	]);
</script>

<section data-testid="request-sent">
	<h3><Icon name="lock" />{t(account.admin ? 'forum.adminsOnly' : 'forum.adminsAndYou')}</h3>
	<dl>
		{#each facts as [label, value] (label)}
			<dt>{label}</dt>
			<dd>{value ?? t('common.none')}</dd>
		{/each}
	</dl>
	{#if sent.hasGame || sent.hasScript || sent.details}
		<div class="files">
			{#if sent.hasGame}
				<Button icon="grimoire" onclick={() => void openSentGame(sent.report)}
					>{t('reports.openGame')}</Button
				>
				<Button icon="download" onclick={() => void downloadSentGame(sent.report)}
					>{t('reports.downloadGame')}</Button
				>
			{/if}
			{#if sent.hasScript}
				<Button icon="script" onclick={() => void openScript()}
					>{sent.scriptName || t('reports.script')}</Button
				>
			{/if}
			{#if sent.details}
				<Button icon="info" onclick={() => (detailsOpen = true)}>{t('reports.details')}</Button>
			{/if}
		</div>
	{/if}
</section>

{#if script}
	<JsonDialog
		bind:open={scriptOpen}
		title={sent.scriptName || t('reports.script')}
		json={script}
		fileName={fileNameFor(sent.scriptName ?? '', 'script')}
		downloadLabel={t('script-builder.download')}
	/>
{/if}
<Dialog bind:open={detailsOpen} title={t('reports.details')} size="full">
	<pre {@attach moreGlow}>{sent.details}</pre>
</Dialog>

<style>
	section {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-4);
		padding: var(--space-3);
		border: 1px dashed var(--accent-edge);
		border-radius: var(--radius-md);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 0.4em;
		margin: 0;
		color: var(--heading);
		font-size: 0.95rem;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(2, max-content minmax(0, 1fr));
		gap: var(--space-1) var(--space-3);
		margin: 0;
		font-size: 0.9rem;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.files {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	pre {
		margin: 0;
		overflow: auto;
		font-size: 0.75rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	@media (max-width: 44rem) {
		dl {
			grid-template-columns: max-content minmax(0, 1fr);
		}
	}
</style>
