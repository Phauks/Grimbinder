<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { forgetLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import { entry, languagesEntry } from './item-actions.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';

	/**
	 * A Library item kept as one file (an art pack, theme, sound pack, background, ...) in
	 * the Library's pane: its facts (author, labels), about, what the kind shows of it, and
	 * Download, Publish to the Workshop and Delete under its ⋯, after the kind's own buttons.
	 */
	interface Props {
		open?: boolean;
		inline: boolean;
		file: { id: string; name: string; author?: string; about?: string };
		/** The Library item's key: its labels, and which Workshop item Publish updates. */
		itemKey: string;
		/** `data-testid` of the pane's body. */
		testid: string;
		/** The label beside the author's name. */
		authorLabel: string;
		/** The file's text, as Download saves it; left out, the item has no Download. */
		text?: () => string | Promise<string>;
		/**
		 * What Publish sends: the Workshop kind, the file as the Library saves it, its game. Left
		 * out, it is a kind the Workshop doesn't have.
		 */
		publish?: { kind: WorkshopKind; file: unknown; game?: string };
		/** Delete's question; left out, the item has no Delete. */
		remove?: { confirm: string; body?: string; onConfirm: () => void };
		/** The one thing it is for (Use on the board), and Edit. */
		main?: MenuEntry;
		edit?: MenuEntry;
		/** Fact rows before the author (`dt` and `dd`, such as the game). */
		facts?: Snippet;
		/** Controls between the facts and the about. */
		controls?: Snippet;
		/** What the kind shows of the file, under the about. */
		children?: Snippet;
	}

	let {
		open = $bindable(false),
		inline,
		file,
		itemKey,
		testid,
		authorLabel,
		text,
		publish,
		remove,
		main,
		edit,
		facts,
		controls,
		children
	}: Props = $props();
	let deleting = $state(false);
	let publishing = $state(false);
	async function download(text: () => string | Promise<string>) {
		const { name, id } = file;
		downloadFile(fileNameFor(name, id), await text());
	}
	const actions = $derived({
		main,
		edit,
		more: [
			...(text ? [entry('download', () => void download(text))] : []),
			...(publish ? [entry('publish', () => (publishing = true)), languagesEntry(itemKey)] : []),
			...(remove ? [entry('delete', () => (deleting = true))] : [])
		]
	});
</script>

<ItemPane bind:open title={file.name} {inline} {actions}>
	<div class="file" data-testid={testid}>
		<dl>
			{@render facts?.()}
			{#if file.author}
				<dt>{authorLabel}</dt>
				<dd>{file.author}</dd>
			{/if}
			<LabelRows {itemKey} />
		</dl>
		{@render controls?.()}
		{#if file.about}<p class="about">{file.about}</p>{/if}
		{@render children?.()}
	</div>
</ItemPane>

{#if publish && publishing}
	<PublishDialog
		bind:open={publishing}
		kind={publish.kind}
		{itemKey}
		file={publish.file}
		name={file.name}
		about={file.about}
		game={publish.game}
	/>
{/if}

{#if remove}
	<ConfirmDialog
		bind:open={deleting}
		title={remove.confirm}
		danger
		onConfirm={() => {
			remove.onConfirm();
			forgetLanguages(itemKey);
			open = false;
		}}
	>
		{#if remove.body}<p>{remove.body}</p>{/if}
	</ConfirmDialog>
{/if}

<style>
	.file {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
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
	dl > :global(dt) {
		color: var(--on-surface-muted);
	}
	dl > :global(dd) {
		margin: 0;
	}
</style>
