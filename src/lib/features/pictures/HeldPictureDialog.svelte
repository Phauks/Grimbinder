<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { heldPicture } from './held-picture.svelte.ts';
	import { askAboutPicture } from './picture-check-api.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let asking = $state(false);
	let failed = $state(false);
	let url = $state<string>();
	$effect(() => {
		const { picture } = heldPicture;
		failed = false;
		if (!picture) return;
		const shown = URL.createObjectURL(picture);
		url = shown;
		return () => URL.revokeObjectURL(shown);
	});

	async function ask(): Promise<void> {
		const { picture } = heldPicture;
		if (!picture) return;
		asking = true;
		failed = false;
		try {
			const state = await askAboutPicture(picture);
			heldPicture.answer(state === 'fine' || state === 'asked' ? state : 'gone');
		} catch {
			failed = true;
		} finally {
			asking = false;
		}
	}
</script>

<!-- A choice it waits for: closing it any other way would say neither. -->
<Dialog bind:open title={t('pictures.held')} closeButton={false} beforeClose={() => false}>
	<div class="held" data-testid="held-picture">
		<img src={url} alt="" />
		<p>{t('pictures.heldLine')}</p>
	</div>
	<p>{t('pictures.askLine')}</p>
	<!-- One reserved line, so an error never moves the buttons. -->
	<p class="error" role="status">{failed ? t('pictures.askFailed') : ''}</p>
	{#snippet actions()}
		<!-- One of two answers, in words, as Trevor picked it (2026-12-25). -->
		<!-- eslint-disable-next-line grim/delete-button -->
		<Button variant="quiet" disabled={asking} onclick={() => heldPicture.answer('gone')}
			>{t('pictures.takeOut')}</Button
		>
		<Button variant="accent" disabled={asking} onclick={ask}>{t('pictures.ask')}</Button>
	{/snippet}
</Dialog>

<style>
	.held {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-4);
		margin-block: var(--space-3);
	}
	img {
		inline-size: 6rem;
		block-size: 6rem;
		border-radius: var(--radius-md);
		object-fit: cover;
	}
	p {
		margin: 0;
	}
	.error {
		min-height: 1.3em;
		margin-top: var(--space-2);
		color: var(--accent);
		font-size: 0.85rem;
	}
</style>
