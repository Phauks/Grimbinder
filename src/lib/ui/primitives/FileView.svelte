<script lang="ts">
	import { copyText } from '#lib/ui/clipboard.ts';
	import { downloadFile } from '#lib/ui/download.ts';
	import { jsonLineTokens } from '#lib/ui/json-tokens.ts';
	import CodeLines from './CodeLines.svelte';
	import IconButton from './IconButton.svelte';

	/**
	 * A file's contents shown as a file (Trevor, 2026-10-18: "Mode File in header with line
	 * numbers and the works, standard component for all showcases"): a header bar with its name
	 * and Copy and Download side by side, then the text with line numbers. The numbers are
	 * drawn, not text, so selecting the file copies only the file. To start it closed, put it
	 * in a Collapsible, like every other section that folds away. A JSON file is coloured by
	 * kind of piece (Trevor, 2026-10-19).
	 */
	interface Props {
		title: string;
		text: string;
		/** The downloaded file's name. */
		fileName: string;
		/** The whole file to copy and download, when `text` shows it shortened. */
		fileText?: string;
		copyLabel: string;
		downloadLabel: string;
		type?: string;
		testid?: string;
	}

	let {
		title,
		text,
		fileName,
		fileText,
		copyLabel,
		downloadLabel,
		type = 'application/json',
		testid
	}: Props = $props();

	const lines = $derived(
		text
			.split('\n')
			.map((line) => (type === 'application/json' ? jsonLineTokens(line) : [{ text: line }]))
	);
</script>

<figure class="file" data-testid={testid}>
	<figcaption class="head">
		<span class="name">{title}</span>
		<span class="actions">
			<!-- Clipboard blocked: the text is still shown to select by hand. -->
			<IconButton icon="copy" label={copyLabel} onclick={() => void copyText(fileText ?? text)} />
			<IconButton
				icon="download"
				label={downloadLabel}
				onclick={() => downloadFile(fileName, fileText ?? text, type)}
			/>
		</span>
	</figcaption>
	<div class="body"><CodeLines {lines} /></div>
</figure>

<style>
	.file {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}
	/* Copy and Download stay in reach while a long file scrolls under them. */
	.head {
		position: sticky;
		top: 0;
		z-index: var(--z-pinned);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-inline: var(--space-2) var(--space-1);
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		background: var(--surface-raised);
	}
	/* The rule under the header. */
	.head:has(+ .body) {
		border-bottom: 1px solid var(--border);
	}
	.name {
		flex: 1;
		min-width: 0;
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex: none;
	}
	.body {
		--gutter: 3.5ch;
		padding-inline-end: var(--space-2);
	}
</style>
