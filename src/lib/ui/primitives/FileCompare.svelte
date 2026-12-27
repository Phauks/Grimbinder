<script lang="ts">
	import type { DiffCell, DiffPart, DiffRow } from '#lib/core/text/json-diff.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Two versions of a file, line by line (Trevor, 2026-12-27: "so users can identify the line
	 * by line differences"): what was taken out in red with `-`, what was put in in green with
	 * `+`, the changed words marked, each change under the part it belongs to. Beside each
	 * other in two columns, or one under the other (`sideBySide`).
	 */
	interface Props {
		rows: readonly DiffRow[];
		sideBySide: boolean;
		beforeLabel: string;
		afterLabel: string;
		testid?: string;
	}
	let { rows, sideBySide, beforeLabel, afterLabel, testid }: Props = $props();

	const PARTS = {
		characters: 'common.compare.part.characters',
		scripts: 'common.compare.part.scripts',
		types: 'common.compare.part.types',
		alignments: 'common.compare.part.alignments',
		setup: 'common.compare.part.setup'
	} as const;

	/** "Characters · Barkeep"; a part with no name of its own reads as the file writes it. */
	function partName({ group, name }: DiffPart): string {
		const words = Object.hasOwn(PARTS, group)
			? t(PARTS[group as keyof typeof PARTS])
			: group.charAt(0).toUpperCase() + group.slice(1);
		return name === undefined ? words : `${words} · ${name}`;
	}

	type Sign = '' | '-' | '+';
	type Line =
		Extract<DiffRow, { kind: 'part' | 'gap' }> | { kind: 'line'; sign: Sign; cell: DiffCell };

	/** One column: a block's old lines, then its new ones. */
	const column = $derived.by(() => {
		const out: Line[] = [];
		let added: Line[] = [];
		const flush = () => {
			for (const line of added) out.push(line);
			added = [];
		};
		for (const row of rows) {
			if (row.kind === 'change') {
				if (row.before) out.push({ kind: 'line', sign: '-', cell: row.before });
				if (row.after) added.push({ kind: 'line', sign: '+', cell: row.after });
				continue;
			}
			flush();
			out.push(row.kind === 'same' ? { kind: 'line', sign: '', cell: row.after } : row);
		}
		flush();
		return out;
	});
</script>

{#snippet line(cell: DiffCell | undefined, sign: Sign)}
	<div class={['cell', sign === '-' && 'removed', sign === '+' && 'added', !cell && 'empty']}>
		{#if cell}
			<span class="number">{cell.line}</span>
			<span class="sign">{sign}</span>
			<span class="text">
				{#each cell.pieces as piece, i (i)}{#if piece.changed}<mark>{piece.text}</mark
						>{:else}{piece.text}{/if}{/each}
				{#if cell.pictures}
					<span class="pictures">
						{#each cell.pictures as picture, i (i)}<img src={picture} alt="" />{/each}
					</span>
				{/if}
			</span>
		{/if}
	</div>
{/snippet}

{#snippet across(row: Extract<DiffRow, { kind: 'part' | 'gap' }>)}
	{#if row.kind === 'part'}
		<div class="part">{partName(row.part)}</div>
	{:else}
		<div class="gap">{t('common.compare.unchanged', { count: row.count })}</div>
	{/if}
{/snippet}

<div class={['compare', sideBySide && 'split']} data-testid={testid}>
	<div class="label">{sideBySide ? beforeLabel : `- ${beforeLabel}`}</div>
	<div class="label">{sideBySide ? afterLabel : `+ ${afterLabel}`}</div>
	{#if sideBySide}
		{#each rows as row, i (i)}
			{#if row.kind === 'same'}
				{@render line(row.before, '')}
				{@render line(row.after, '')}
			{:else if row.kind === 'change'}
				{@render line(row.before, row.before ? '-' : '')}
				{@render line(row.after, row.after ? '+' : '')}
			{:else}
				{@render across(row)}
			{/if}
		{/each}
	{:else}
		{#each column as row, i (i)}
			{#if row.kind === 'line'}
				{@render line(row.cell, row.sign)}
			{:else}
				{@render across(row)}
			{/if}
		{/each}
	{/if}
</div>

<style>
	.compare {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: 0.85rem;
		line-height: calc(1.5 * var(--line-spacing));
		tab-size: 2;
	}
	.split {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}
	.label {
		padding: var(--space-1) var(--space-2);
		background: var(--surface-raised);
		font-weight: 600;
	}
	/* One column: the two names share its header line. */
	.compare:not(.split) {
		grid-template-columns: auto minmax(0, 1fr);
	}
	.compare:not(.split) > :not(.label) {
		grid-column: 1 / -1;
	}
	.part,
	.gap {
		grid-column: 1 / -1;
		padding: var(--space-1) var(--space-2);
	}
	.part {
		background: var(--surface-raised);
		border-block: 1px solid var(--border);
		color: var(--heading);
	}
	.gap {
		color: var(--on-surface-muted);
		text-align: center;
	}
	.cell {
		display: grid;
		grid-template-columns: 4ch 1ch minmax(0, 1fr);
		column-gap: 0.75ch;
		align-content: start;
		padding-inline-end: var(--space-2);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: var(--font-code);
	}
	.number {
		color: var(--on-surface-muted);
		text-align: end;
		user-select: none;
	}
	.sign {
		user-select: none;
	}
	.removed {
		background: var(--diff-removed);
	}
	.added {
		background: var(--diff-added);
	}
	.empty {
		background: var(--diff-empty);
	}
	mark {
		color: inherit;
		border-radius: var(--radius-sm);
	}
	.removed mark {
		background: var(--diff-removed-word);
	}
	.added mark {
		background: var(--diff-added-word);
	}
	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-block: var(--space-1);
	}
	.pictures img {
		width: calc(16 * var(--u));
		height: calc(16 * var(--u));
		object-fit: contain;
		background: var(--artwork-ground);
	}
</style>
