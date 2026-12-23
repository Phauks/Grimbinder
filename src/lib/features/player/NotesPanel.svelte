<script lang="ts">
	import type { CharacterId } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import ScratchThumb from '#lib/ui/scratch/ScratchThumb.svelte';
	import { padShape } from '#lib/ui/scratch/pad-shape.svelte.ts';
	import type { ScratchPadState } from '#lib/ui/scratch/scratch-store.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import NoteList from '#lib/ui/notes/NoteList.svelte';
	import OwnedNotes from '#lib/ui/notes/OwnedNotes.svelte';
	import type { OwnedNote, TitledNote } from '#lib/ui/notes/note.ts';

	type Written = Omit<TitledNote, 'noteId'> & { noteId?: string };
	interface Props {
		/** The player's own notes and those on players, oldest first. */
		notes: readonly OwnedNote[];
		/** Whose a note can be: the game first (the player's own), then each player in it. */
		owners: readonly {
			value: string;
			label: string;
			/** The seat's characters as this player sees them, shown after its name. */
			characterIds?: readonly CharacterId[];
		}[];
		/** The heading a note written now goes under. */
		underNow: () => string | undefined;
		/** Handwriting scratch pads, oldest first; undefined while they load. */
		pads: readonly ScratchPadState[] | undefined;
		onSaveNote: (owner: string, note: Written) => void;
		onDeleteNote: (owner: string, noteId: string) => void;
		onMoveNote: (from: string, noteId: string, to: string) => void;
		onAddScratch: () => void;
		onOpenScratch: (pad: ScratchPadState) => void;
	}

	let {
		notes,
		owners,
		underNow,
		pads,
		onSaveNote,
		onDeleteNote,
		onMoveNote,
		onAddScratch,
		onOpenScratch
	}: Props = $props();
	const own = $derived(owners[0].value);
</script>

<!-- The Storyteller's own list (Trevor, 2026-12-23, "A: By day and night"): one "+ New note",
     not one for each player. A script read with no game has no players to write on. -->
<div class="written">
	{#if owners.length > 1}
		<OwnedNotes
			{notes}
			{owners}
			{underNow}
			onSave={onSaveNote}
			onDelete={onDeleteNote}
			onMove={onMoveNote}
		>
			<!-- Their pictures alone, so a title still fits beside three of them. -->
			{#snippet whose(seatId)}{@const seat = owners.find((o) => o.value === seatId)}<PlayerBadge
					name={seat?.label ?? ''}
				/>{#if seat?.characterIds?.length}<span class="guesses" data-testid="note-guesses"
						>{#each seat.characterIds as id (id)}<CharacterPiece
								template="icon"
								characterId={id}
							/>{/each}</span
					>{/if}{/snippet}
		</OwnedNotes>
	{:else}
		<NoteList
			{notes}
			{underNow}
			onSave={(note) => onSaveNote(own, note)}
			onDelete={(noteId) => onDeleteNote(own, noteId)}
		/>
	{/if}
</div>

<!-- Closes from its header and stays as left on this device, as the Script tab's sections do
     (Trevor, 2026-10-26). -->
<SectionStack edge>
	<!-- For writing by hand with a finger or pen (Trevor, 2026-10-16). Several pads, kept like
	     notes; one opens full screen only when tapped, never by itself (Trevor, 2026-10-17). -->
	<Collapsible title={t('scratch.pads')} storageKey="play:notes:pads" count={pads?.length}>
		<ul class="pads" style:--pad-shape={padShape.ratio}>
			{#each pads ?? [] as pad (pad.key)}
				<li>
					<button type="button" class="row" data-pad={pad.key} onclick={() => onOpenScratch(pad)}>
						<span class="title">{pad.title.trim() || t('scratch.untitled')}</span>
						<!-- The same box whether drawn on or hidden, so nothing moves. -->
						<span class="thumb">
							{#if pad.hidden}
								<span class="preview" data-hidden>{t('scratch.hidden')}</span>
							{:else}
								<ScratchThumb {pad} />
							{/if}
						</span>
					</button>
				</li>
			{/each}
			<!-- As the notes' "+ New note" (NoteList): a dashed edge, as tall as a pad. -->
			<li>
				<button
					type="button"
					class="row add"
					data-testid="new-pad"
					disabled={!pads}
					onclick={onAddScratch}
					><span class="title"><Icon name="add" />{t('scratch.newPad')}</span></button
				>
			</li>
		</ul>
	</Collapsible>
</SectionStack>

<style>
	.written {
		padding-block: var(--space-2);
	}
	.guesses {
		--character-icon-size: calc(1.5 * var(--u));
		display: inline-flex;
		flex: none;
		gap: calc(0.125 * var(--u));
		margin-inline-start: var(--space-1);
		vertical-align: middle;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(18 * var(--u))), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: grid;
		gap: calc(0.125 * var(--u));
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.row:hover {
		background: var(--surface-selected);
	}
	li {
		display: grid;
	}
	.add {
		align-content: center;
		border-style: dashed;
		background: transparent;
		color: var(--on-surface-muted);
	}
	.add .title {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.title {
		font-family: var(--font-control);
		font-weight: 600;
	}
	.title,
	.preview {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.preview {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.preview[data-hidden] {
		font-style: italic;
	}
	/* Pads two to a row on a phone, each preview the shape of this screen's pad: tall on a
	   phone (Trevor, 2026-10-19: "2x2 on mobile"), wide on a desktop (Trevor, 2026-10-23), so
	   no paper shows that could never be written on. */
	/* Never so narrow that "+ New pad" is cut off: in a narrow column (Notes beside the
	   Script or Grim tab) they go one to a row. */
	.pads {
		grid-template-columns: repeat(
			auto-fill,
			minmax(max(min(45%, calc(12 * var(--u))), min(100%, calc(8 * var(--u)))), 1fr)
		);
	}
	.thumb {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: var(--pad-shape, 3 / 4);
	}
	/* Out of the flow, so the canvas's own size never stretches the row. */
	.thumb :global(canvas) {
		position: absolute;
		inset: 0;
	}
</style>
