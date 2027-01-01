<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { laurelFile, laurelText, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import LaurelPreview from '#lib/features/laurels/LaurelPreview.svelte';
	import { laurelFrame } from '#lib/features/laurels/laurel-frame.ts';
	import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
	import { laurelKey } from './library-items.ts';

	/**
	 * A laurel in the Library's pane (Trevor, 2026-12-18: laurels on the Workshop): its author and
	 * about, the laurel round the player's own avatar with its colour and motion to try, and
	 * Download, Publish to the Workshop and Delete. Use makes it theirs as tried here, as its
	 * Workshop page does; the Profile offers it too.
	 */
	interface Props {
		open?: boolean;
		laurel: LaurelFile;
		inline: boolean;
	}

	let { open = $bindable(false), laurel, inline }: Props = $props();
	let picked = $state<FrameId>();

	/** Edit opens it in the Laurel builder. */
	function edit() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
		void goto(`${resolve('/laurel-builder')}#edit=${encodeURIComponent(laurel.id)}`);
	}
</script>

<FilePane
	bind:open
	{inline}
	file={laurel}
	itemKey={laurelKey(laurel.id)}
	testid="library-laurel"
	authorLabel={t('laurels.author')}
	text={() => laurelText(laurel)}
	main={{
		value: 'use',
		label: t('workshop.useAsLaurel'),
		icon: 'laurel',
		onSelect: () => {
			playerSettings.update({ frame: laurelFrame(laurel, picked) });
			toast(t('workshop.usedAsLaurel'));
		}
	}}
	edit={entry('edit', edit)}
	publish={{ kind: 'laurel', file: laurelFile(laurel) }}
	remove={{
		confirm: t('laurels.deleteConfirm', { name: laurel.name }),
		onConfirm: () => libraryLaurels.remove(laurel.id)
	}}
>
	<LaurelPreview {laurel} bind:picked />
</FilePane>
