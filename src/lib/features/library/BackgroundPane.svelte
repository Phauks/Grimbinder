<script lang="ts">
	import type { BackgroundFile } from '#lib/core/backgrounds/background-file.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { useBackground } from '#lib/features/board/use-background.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import FilePane from './FilePane.svelte';
	import { backgroundKey } from './library-items.ts';

	/**
	 * A board background in the Library's pane (Trevor, 2026-12-18): how it looks, Use on the
	 * board, and Download, Publish to the Workshop and Delete. Theme > Background offers it beside
	 * the app's own; a board already showing it keeps it, as a board holds its own copy.
	 */
	interface Props {
		open?: boolean;
		background: BackgroundFile;
		inline: boolean;
	}

	let { open = $bindable(false), background, inline }: Props = $props();
	const scene = $derived(background.scene);
</script>

<FilePane
	bind:open
	{inline}
	file={background}
	itemKey={backgroundKey(background.id)}
	testid="library-background"
	authorLabel={t('library.author')}
	text={() => JSON.stringify(background, null, '\t')}
	publish={{ kind: 'background', file: background }}
	remove={{
		label: t('library.deleteNamed', { name: background.name }),
		confirm: t('library.deleteItemConfirm', { name: background.name }),
		body: t('library.deleteBackgroundBody'),
		onConfirm: () => libraryBackgrounds.remove(background.id)
	}}
>
	{#snippet controls()}
		<Button icon="boardSettings" onclick={() => void useBackground(scene)}
			>{t('workshop.useOnBoard')}</Button
		>
	{/snippet}
	<div class="backdrop" data-testid="library-background-preview">
		<BoardBackdrop
			contained
			preset={scene.kind === 'preset' ? scene : undefined}
			moving={scene.kind === 'moving' ? scene : undefined}
		/>
	</div>
</FilePane>

<style>
	.backdrop {
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--radius-md);
		isolation: isolate;
		background: var(--surface-sunken, var(--surface));
	}
</style>
