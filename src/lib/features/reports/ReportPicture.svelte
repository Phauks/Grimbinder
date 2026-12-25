<script lang="ts">
	import { reportPicturePath } from '#lib/core/protocol/pictures/picture-check.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { decidePicture } from '#lib/features/pictures/picture-check-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { isClosedStatus, type Report } from './reports-protocol.ts';

	/**
	 * The picture a report asks an admin about, blurred until they choose to see it, and their
	 * decision, which closes the report. Once decided, the picture is no longer kept.
	 */
	let { report, onDecided }: { report: Report; onDecided: () => void } = $props();

	let shown = $state(false);
	let gone = $state(false);
	let deciding = $state(false);
	const closed = $derived(gone || isClosedStatus(report.status));

	async function decide(allow: boolean): Promise<void> {
		deciding = true;
		try {
			await decidePicture(report.id, allow);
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
			onclick={() => decide(false)}>{t('pictures.remove')}</Button
		>
		<Button variant="accent" icon="check" disabled={closed || deciding} onclick={() => decide(true)}
			>{t('pictures.allow')}</Button
		>
	</div>
</div>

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
		gap: var(--space-2);
	}
</style>
