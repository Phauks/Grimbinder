<script lang="ts">
	import {
		reportPicturePath,
		type PictureVerdict
	} from '#lib/core/protocol/pictures/picture-check.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { decidePicture } from '#lib/features/pictures/picture-check-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { isClosedStatus, type Report } from '#lib/core/protocol/reports/reports-protocol.ts';

	/**
	 * The picture a report asks an admin about, blurred until they choose to see it, and their
	 * decision, which closes the report. Once decided, the picture is no longer kept.
	 */
	let { report, onDecided }: { report: Report; onDecided: () => void } = $props();

	let shown = $state(false);
	let gone = $state(false);
	let deciding = $state(false);
	/** Asking whether to report it as child abuse. */
	let reporting = $state(false);
	const closed = $derived(gone || isClosedStatus(report.status));

	async function decide(decision: PictureVerdict): Promise<void> {
		deciding = true;
		try {
			await decidePicture(report.id, decision);
			onDecided();
		} catch (error) {
			toast(t('reports.loadFailed'), errorMessage(error));
		} finally {
			deciding = false;
		}
	}
</script>

<div class="picture" data-testid="report-picture">
	{#if closed}
		<p>{t('pictures.decided')}</p>
	{:else}
		<div class="cover" class:shown>
			<img
				src={reportPicturePath(report.id)}
				alt={t('pictures.toCheck')}
				onerror={() => (gone = true)}
			/>
		</div>
		<Button variant="quiet" aria-pressed={shown} onclick={() => (shown = !shown)}
			>{t(shown ? 'pictures.hide' : 'pictures.show')}</Button
		>
	{/if}
	<div class="decide">
		<!-- One of two answers, in words, as Trevor picked it (2026-12-25). -->
		<!-- eslint-disable-next-line grim/delete-button -->
		<Button
			variant="danger"
			icon="remove"
			disabled={closed || deciding}
			onclick={() => decide('remove')}>{t('pictures.remove')}</Button
		>
		<Button
			variant="accent"
			icon="check"
			disabled={closed || deciding}
			onclick={() => decide('allow')}>{t('pictures.allow')}</Button
		>
		<!-- US law asks for more than taking it away (18 USC 2258A), so it is an answer of its own. -->
		<Button
			variant="quiet"
			icon="warning"
			disabled={closed || deciding}
			onclick={() => (reporting = true)}>{t('pictures.childAbuse')}</Button
		>
	</div>
	<!-- Here after the decision too, as the app sends nothing itself. -->
	<a href="https://report.cybertip.org" target="_blank" rel="noopener"
		>{t('pictures.childAbuseWhere')}</a
	>
</div>

<ConfirmDialog
	bind:open={reporting}
	title={t('pictures.childAbuseAsk')}
	description={t('pictures.childAbuseLine')}
	danger
	onConfirm={() => decide('child-abuse')}
/>

<style>
	.picture {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}
	p {
		margin: 0;
	}
	.cover {
		overflow: hidden;
		inline-size: 12rem;
		block-size: 12rem;
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	img {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
	}
	.cover:not(.shown) img {
		filter: blur(1.6rem);
	}
	.decide {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
