<script lang="ts">
	import type { Snippet } from 'svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import AddRow from '#lib/ui/primitives/AddRow.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import NoteRow from './NoteRow.svelte';
	import type { TitledNote } from './note.ts';

	/**
	 * Titled notes, each written where it sits (Trevor, 2026-11-02: "edit them in-line"): the
	 * player's notes, their notes on each seat, and the Storyteller's, all one list (Trevor,
	 * 2026-10-23: parity). The newest is first, under the day or night it was written in where
	 * the notes say (`under`; Trevor, 2026-12-23, "A: By day and night"). It starts with a dashed
	 * "+ New note", which opens a blank note where the new one will be, so nothing moves as it is
	 * kept; one left blank is not.
	 */
	interface Props {
		/** Oldest first. */
		notes: readonly TitledNote[];
		/** Shown but not editable: a game opened to view only. */
		readonly?: boolean;
		/** A changed note; no `noteId` adds it at the end of `notes`. */
		onSave: (note: Omit<TitledNote, 'noteId'> & { noteId?: string }) => void;
		onDelete: (noteId: string) => void;
		/** Each note has the eye that hides its text (NoteRow); off for the Storyteller's. */
		hideable?: boolean;
		/** The heading a note written now goes under (`TitledNote.under`), asked as one is added. */
		underNow?: () => string | undefined;
		/** Whose each note is, first on its line; a new one comes with an empty `noteId`. */
		owner?: Snippet<[TitledNote]>;
		/** At the end of "+ New note": whose it will be, when that is one player's. */
		newOwner?: Snippet;
		/**
		 * A ⋯ menu in place of each note's trash; its second argument asks to delete the note,
		 * with the same question the trash asks.
		 */
		menu?: Snippet<[TitledNote, () => void]>;
	}

	let {
		notes,
		readonly = false,
		onSave,
		onDelete,
		hideable = true,
		underNow,
		owner,
		newOwner,
		menu
	}: Props = $props();

	const NEW: TitledNote = { noteId: '', title: '', text: '', hidden: false };
	/**
	 * "+ New note" was tapped: a blank note waits at the top until it is written in. Nothing is
	 * focused for it, so a phone's keyboard opens only when the note is tapped (Trevor).
	 */
	let adding = $state.raw<TitledNote>();

	/** The notes newest first, with the blank one, under their headings; no heading, no section. */
	const sections = $derived.by(() => {
		const out: { under: string | undefined; notes: TitledNote[] }[] = [];
		for (const note of [...(adding && !readonly ? [adding] : []), ...notes.toReversed()]) {
			const section = out.find((s) => s.under === note.under);
			if (section) section.notes.push(note);
			else out.push({ under: note.under, notes: [note] });
		}
		return out;
	});

	/** The note whose trash was tapped, asked about first. */
	let deleting = $state<TitledNote>();
	let confirming = $state(false);
</script>

{#snippet row(note: TitledNote)}
	{@const askDelete = () => {
		deleting = note;
		confirming = true;
	}}
	{@const blank = !note.noteId}
	{#snippet noteOwner()}{@render owner?.(note)}{/snippet}
	{#snippet noteMenu()}{@render menu?.(note, askDelete)}{/snippet}
	<!-- A new note says whose it will be; its ⋯ comes once it is kept. -->
	<NoteRow
		{hideable}
		{note}
		{readonly}
		owner={owner ? noteOwner : undefined}
		menu={menu && !blank ? noteMenu : undefined}
		onSave={blank
			? ({ title, text, hidden }) => {
					adding = undefined;
					onSave({ title, text, hidden });
				}
			: (n) => onSave(n)}
		onDelete={blank ? () => (adding = undefined) : askDelete}
		onLeaveBlank={() => (adding = undefined)}
	/>
{/snippet}

{#if notes.length || !readonly}
	<div class="list">
		{#if !readonly}
			<!-- "+ New note" (Trevor, 2026-10-23): a dashed edge and no fill. -->
			<AddRow
				label={t('player.newNote')}
				data-testid="new-note"
				end={newOwner}
				onclick={() => (adding ??= { ...NEW, under: underNow?.() })}
			/>
		{/if}
		<SectionStack>
			{#each sections as section (section.under)}
				{#snippet rows()}
					<ul class="notes">
						{#each section.notes as note (note.noteId)}{@render row(note)}{/each}
					</ul>
				{/snippet}
				{#if section.under === undefined}{@render rows()}{:else}
					<Collapsible
						title={section.under}
						count={section.notes.length}
						forceOpen={!!adding && adding.under === section.under}>{@render rows()}</Collapsible
					>
				{/if}
			{/each}
		</SectionStack>
	</div>
{:else}
	<NoneState icon="notes" text={t('none.notes')} />
{/if}

<ConfirmDialog
	bind:open={confirming}
	title={t('player.deleteNoteConfirm')}
	danger
	onConfirm={() => {
		if (deleting) onDelete(deleting.noteId);
		deleting = undefined;
	}}
>
	<p>
		{t('player.deleteNoteBody', { title: deleting?.title.trim() || t('player.untitled') })}
	</p>
</ConfirmDialog>

<style>
	.list,
	.notes {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.notes {
		margin: 0;
		padding: 0 0 var(--space-2);
		list-style: none;
	}
</style>
