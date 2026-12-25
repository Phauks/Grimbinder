<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { BackgroundFile } from '#lib/core/backgrounds/background-file.ts';
	import { drawnScene } from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { useBackground } from '#lib/features/board/use-background.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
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

	/** Edit opens one made of layers in the Background builder; a built-in scene's settings are in Theme. */
	function edit() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
		void goto(`${resolve('/build-background')}#edit=${encodeURIComponent(background.id)}`);
	}
</script>

<FilePane
	bind:open
	{inline}
	file={background}
	itemKey={backgroundKey(background.id)}
	testid="library-background"
	authorLabel={t('library.author')}
	text={() => JSON.stringify(background, null, '\t')}
	main={{
		value: 'use',
		label: t('workshop.useOnBoard'),
		icon: 'boardSettings',
		onSelect: () => void useBackground(background)
	}}
	edit={background.scene.kind === 'layers' ? entry('edit', edit) : undefined}
	publish={{ kind: 'background', file: background }}
	remove={{
		confirm: t('library.deleteItemConfirm', { name: background.name }),
		body: t('library.deleteBackgroundBody'),
		onConfirm: () => void libraryBackgrounds.remove(background.id)
	}}
>
	<div class="backdrop" data-testid="library-background-preview">
		<BoardBackdrop contained {...drawnScene(background.scene)} />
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
