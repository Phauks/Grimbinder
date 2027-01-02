<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PictureSource from '#lib/ui/builder/PictureSource.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';

	/** Picks a game's picture: an emoji, an upload or a link. Nothing changes before Confirm. */
	interface Props {
		open?: boolean;
		label: string;
		value: string;
		onChange: (value: string) => void;
	}

	let { open = $bindable(false), label, value, onChange }: Props = $props();
	let image = $state('');
	$effect(() => {
		if (open) untrack(() => (image = value));
	});
</script>

{#snippet actions()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={() => {
			onChange(image);
			open = false;
		}}
	>
		{#snippet start()}<DeleteButton
				label={t('modes.builder.removePicture')}
				disabled={!image}
				onclick={() => (image = '')}
			/>{/snippet}
	</ModalActions>
{/snippet}

<Dialog bind:open title={label} {actions}>
	<div class="body">
		<span class="shown"
			>{#if image}<img src={image} alt="" referrerpolicy="no-referrer" />{/if}</span
		>
		<PictureSource bind:image from={value} {open} />
	</div>
</Dialog>

<style>
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.shown {
		display: grid;
		place-items: center;
		justify-self: center;
		width: calc(5 * var(--u));
		height: calc(5 * var(--u));
		border-radius: var(--radius-md);
		background: var(--token-face);
	}
	img {
		width: 72%;
		height: 72%;
		object-fit: contain;
	}
</style>
