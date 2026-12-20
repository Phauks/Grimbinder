<script lang="ts">
	import { laurelFile, laurelText, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import LaurelPreview from '#lib/features/laurels/LaurelPreview.svelte';
	import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FilePane from './FilePane.svelte';
	import { laurelKey } from './library-items.ts';

	/**
	 * A laurel in the Library's pane (Trevor, 2026-12-18: laurels on the Workshop): its author and
	 * about, the laurel round the player's own avatar with its colour and motion to try, and
	 * Download, Publish to the Workshop and Delete. The Profile offers it as a laurel.
	 */
	interface Props {
		open?: boolean;
		laurel: LaurelFile;
		inline: boolean;
	}

	let { open = $bindable(false), laurel, inline }: Props = $props();
	let picked = $state<FrameId>();
</script>

<FilePane
	bind:open
	{inline}
	file={laurel}
	itemKey={laurelKey(laurel.id)}
	testid="library-laurel"
	authorLabel={t('laurels.author')}
	text={() => laurelText(laurel)}
	publish={{ kind: 'laurel', file: laurelFile(laurel) }}
	remove={{
		label: t('laurels.delete', { name: laurel.name }),
		confirm: t('laurels.deleteConfirm', { name: laurel.name }),
		onConfirm: () => libraryLaurels.remove(laurel.id)
	}}
>
	<LaurelPreview {laurel} bind:picked />
</FilePane>
