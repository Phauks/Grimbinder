<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

	/** A picture of a game's: how it looks now, and the button to the window that picks one. */
	interface Props {
		label: string;
		value: string;
		/** '' takes the picture away. */
		onChange: (value: string) => void;
	}

	let { label, value, onChange }: Props = $props();
	let open = $state(false);
</script>

<div class="row">
	<span class="coin"
		>{#if value}<img src={value} alt="" referrerpolicy="no-referrer" />{/if}</span
	>
	<Button
		icon="edit"
		aria-label={t('modes.builder.pickPictureOf', { part: label })}
		onclick={() => (open = true)}>{t('modes.builder.pickPicture')}</Button
	>
</div>
<LazyDialog load={() => import('./PictureDialog.svelte')} bind:open {label} {value} {onChange} />

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.row :global(button) {
		flex: 1;
	}
	.coin {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border-radius: var(--radius-sm);
		background: var(--token-face);
	}
	img {
		width: 72%;
		height: 72%;
		object-fit: contain;
	}
</style>
