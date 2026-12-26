<script lang="ts" module>
	import type { Character } from '#lib/core/data/index.ts';
	import type { ItemKind } from './library-items.ts';

	export type RowKind = 'folder' | ItemKind;
	/** One row of the Library's table: a folder, or an item. */
	export interface Row {
		key: string;
		kind: RowKind;
		name: string;
		sub: string;
		/** Folders: the folder's id. */
		folderId?: string;
		character?: Character;
	}
	export type ColumnId = 'name' | 'kind' | 'folder' | 'tags' | 'more';
</script>

<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { dragToFolder, type DragSource } from './drag-to-folder.ts';

	/** One cell of the Library's table; the name cell opens, ticks and drags its row. */
	interface Props {
		row: Row;
		column: ColumnId;
		/** Browsing one folder: the name cell's line leaves out the folder, as every row shares it. */
		browsing: boolean;
		/** The row's folder's whole path; blank at the top level. */
		where: string;
		kindName: string;
		/** Select several: whether this item is ticked; undefined while not selecting. */
		ticked?: boolean;
		tags: string[];
		onTap: (event: MouseEvent) => void;
		onDoubleClick: () => void;
		onKey: (event: KeyboardEvent) => void;
		onMove: (source: DragSource, target: string | undefined) => void;
	}

	let {
		row,
		column,
		browsing,
		where,
		kindName,
		ticked,
		tags,
		onTap,
		onDoubleClick,
		onKey,
		onMove
	}: Props = $props();

	/** Kinds whose line under the name is who made it. */
	const AUTHORED: readonly RowKind[] = [
		'script',
		'game',
		'mode',
		'rule',
		'laurel',
		'motion',
		'theme',
		'clock',
		'sound'
	];
	/** What the row is, in words, where the table has no Kind column (Trevor, 2026-12-23). */
	const what = $derived.by(() => {
		if (row.kind === 'folder' || !row.sub) return row.sub || kindName;
		if (AUTHORED.includes(row.kind))
			return t('library.byAuthor', { kind: kindName, author: row.sub });
		return `${kindName} · ${row.sub}`;
	});

	const KIND_ICONS: Record<RowKind, IconSlot> = {
		folder: 'folder',
		script: 'script',
		character: 'buildCharacter',
		collection: 'players',
		bundle: 'bundle',
		game: 'grimoire',
		mode: 'buildMode',
		rule: 'specialRule',
		art: 'appearance',
		achievements: 'achievement',
		laurel: 'laurel',
		motion: 'motion',
		'info-tokens': 'info',
		theme: 'appearance',
		clock: 'timer',
		sound: 'sound',
		data: 'hide',
		background: 'boardSettings',
		connector: 'connector',
		converter: 'convert'
	};
</script>

{#if column === 'name'}
	<button
		type="button"
		class="pick"
		role={ticked === undefined ? undefined : 'checkbox'}
		aria-checked={ticked}
		data-drop-folder={row.folderId}
		data-kind={row.kind}
		data-row-key={row.key}
		onclick={onTap}
		ondblclick={onDoubleClick}
		onkeydown={onKey}
		use:dragToFolder={{
			source: {
				id: row.folderId ?? row.key,
				folder: row.kind === 'folder',
				label: row.name || t('common.none')
			},
			onmove: onMove
		}}
	>
		<!-- A tick box in the icon's own place, so nothing moves when selecting starts. -->
		{#if ticked === undefined}
			<span class="icon"><Icon name={KIND_ICONS[row.kind]} /></span>
		{:else}
			<span class="icon tick" class:on={ticked}
				>{#if ticked}<Icon name="check" />{/if}</span
			>
		{/if}
		<span class="text-block">
			<span class="title">
				{#if row.character}
					<CharacterPiece
						template="badge"
						characterId={row.character.id}
						character={row.character}
						interactive={false}
					/>
				{:else}
					{row.name || t('common.none')}
				{/if}
			</span>
			<span class="sub short">{[what, browsing ? '' : where].filter(Boolean).join(' · ')}</span>
			<span class="sub long">{row.sub || ' '}</span>
		</span>
	</button>
{:else if column === 'kind'}
	<span class="text">{kindName}</span>
{:else if column === 'folder'}
	<span class="text">{where || t('library.home')}</span>
{:else}
	<span class="chips">
		{#each tags as name (name)}<span class="chip">{name}</span>{:else}<NoneState inline />{/each}
	</span>
{/if}

<style>
	.pick {
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		/* A held touch drags the row rather than selecting its text. */
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.icon {
		display: flex;
		font-size: 1.3rem;
		color: var(--on-surface-muted);
	}
	.tick {
		box-sizing: border-box;
		inline-size: 1.3rem;
		block-size: 1.3rem;
		place-content: center;
		align-items: center;
		border: 0.125rem solid currentcolor;
		border-radius: var(--radius-sm);
		--icon-size: 0.9rem;
	}
	.tick.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}
	/* The Kind and Folder columns say it once the table has room for them. */
	.long {
		display: none;
	}
	@container data-table (min-width: 40.01rem) {
		.short {
			display: none;
		}
		.long {
			display: block;
		}
	}
	.text-block {
		display: grid;
		min-width: 0;
	}
	.title {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sub {
		min-height: 1.2em;
		font-size: 0.8rem;
		color: var(--on-surface-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.text {
		display: flex;
		align-items: center;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}
	/* A tag looks the same everywhere, in the font its name was typed in (Trevor, 2026-10-18). */
	.chip {
		padding: 0 var(--space-2);
		border: var(--card-border);
		border-radius: var(--radius-full);
		font-family: var(--font-control);
		font-size: 0.85rem;
		white-space: nowrap;
	}
</style>
