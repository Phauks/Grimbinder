<script lang="ts">
	import { laurelFile, laurelText, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import LaurelPreview from '#lib/features/laurels/LaurelPreview.svelte';
	import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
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
	let deleting = $state(false);
	let publishing = $state(false);
	let picked = $state<FrameId>();
</script>

<ItemPane bind:open title={laurel.name} {inline}>
	{#snippet headActions()}
		<IconButton
			icon="download"
			label={t('library.download')}
			onclick={() => downloadFile(fileNameFor(laurel.name, laurel.id), laurelText(laurel))}
		/>
		<IconButton
			icon="publish"
			label={t('workshop.publish.button')}
			onclick={() => (publishing = true)}
		/>
		<DeleteButton
			label={t('laurels.delete', { name: laurel.name })}
			onclick={() => (deleting = true)}
		/>
	{/snippet}
	<div class="laurel" data-testid="library-laurel">
		<dl>
			{#if laurel.author}
				<dt>{t('laurels.author')}</dt>
				<dd>{laurel.author}</dd>
			{/if}
			<LabelRows itemKey={laurelKey(laurel.id)} />
		</dl>
		{#if laurel.about}<p class="about">{laurel.about}</p>{/if}
		<LaurelPreview {laurel} bind:picked />
	</div>
</ItemPane>

{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind="laurel"
		itemKey={laurelKey(laurel.id)}
		file={laurelFile(laurel)}
		name={laurel.name}
		about={laurel.about}
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('laurels.deleteConfirm', { name: laurel.name })}
	danger
	onConfirm={() => {
		libraryLaurels.remove(laurel.id);
		open = false;
	}}
/>

<style>
	.laurel {
		display: grid;
		gap: var(--space-4);
	}
	.about {
		margin: 0;
		white-space: pre-line;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	dd {
		margin: 0;
	}
</style>
