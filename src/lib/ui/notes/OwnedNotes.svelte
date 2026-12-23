<script lang="ts" generics="Owner extends string">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import NoteList from './NoteList.svelte';
	import type { OwnedNote, TitledNote } from './note.ts';

	/**
	 * Every note of a game in one list, each the game's or a player's (Trevor, 2026-11-19:
	 * "assign a note to a player or generally to the game"): the Storyteller's Notes and a
	 * player's, one look and one implementation (Trevor, 2026-12-23, "A: By day and night"). Each
	 * says whose it is before its title, and its ⋯ gives it to someone else or deletes it. The
	 * drop-down on top shows only some players' notes; with one chosen, a new note is theirs.
	 */
	interface Props {
		/** Oldest first; `noteId` is the note's own among its owner's. */
		notes: readonly OwnedNote<Owner>[];
		/** Whose a note can be: the game first, then each player, with their names in words. */
		owners: readonly { value: Owner; label: string }[];
		/** An owner as notes name them: a player's badge. */
		whose: Snippet<[Owner]>;
		/** The owners whose notes show; none chosen shows every note. */
		chosen?: Owner[];
		readonly?: boolean;
		/** Each note has the eye that hides its text; off for the Storyteller's. */
		hideable?: boolean;
		/** The heading a note written now goes under. */
		underNow?: () => string | undefined;
		/** A changed note; no `noteId` adds it. */
		onSave: (owner: Owner, note: Omit<TitledNote, 'noteId'> & { noteId?: string }) => void;
		onDelete: (owner: Owner, noteId: string) => void;
		onMove: (from: Owner, noteId: string, to: Owner) => void;
	}

	let {
		notes,
		owners,
		whose,
		chosen = $bindable([]),
		readonly = false,
		hideable = true,
		underNow,
		onSave,
		onDelete,
		onMove
	}: Props = $props();

	/** The ⋯'s last item, which deletes the note rather than giving it to anyone. */
	const DELETE = 'delete' as Owner;
	/** Each note's id in the list names whose it is too, as ids repeat between owners. */
	const KEY = '/';
	const general = $derived(owners[0].value);

	/** Those chosen who are still there: a player can leave the game. */
	const picked = $derived(chosen.filter((o) => owners.some((x) => x.value === o)));
	const listed = $derived(
		notes
			.filter((n) => !picked.length || picked.includes(n.owner))
			.map((n) => ({ ...n, noteId: `${n.owner}${KEY}${n.noteId}` }))
	);
	/** Whose a new note is: one that shows, the game's before a player's. */
	const newOwner = $derived(!picked.length || picked.includes(general) ? general : picked[0]);

	function split(key: string): { owner: Owner; noteId: string } {
		const at = key.lastIndexOf(KEY);
		if (at < 0) return { owner: newOwner, noteId: '' };
		return { owner: key.slice(0, at) as Owner, noteId: key.slice(at + 1) };
	}
	function save({ noteId: key, ...words }: Omit<TitledNote, 'noteId'> & { noteId?: string }) {
		const { owner, noteId } = split(key ?? '');
		const { title, text, hidden } = words;
		onSave(owner, { ...(noteId ? { noteId } : {}), title, text, hidden });
	}
	function remove(key: string) {
		const { owner, noteId } = split(key);
		onDelete(owner, noteId);
	}
	function move(key: string, to: Owner) {
		const { owner, noteId } = split(key);
		if (to !== owner) onMove(owner, noteId, to);
	}
</script>

{#snippet option(o: { value: Owner; label: string })}{#if o.value === DELETE}<span class="delete"
			>{o.label}</span
		>{:else}{@render named(o.value)}{/if}{/snippet}
{#snippet named(value: Owner)}{#if value === general}<span class="general">{owners[0].label}</span
		>{:else}{@render whose(value)}{/if}{/snippet}
{#snippet newOwnerBadge()}{@render named(newOwner)}{/snippet}

<div class="owned">
	<Select
		label={t('player.notesOn')}
		hideLabel
		multiple
		values={picked}
		onValuesChange={(v) => (chosen = v)}
		placeholder={t('player.allNotes')}
		options={[...owners]}
		item={option}
		testid="notes-filter"
	/>
	<NoteList
		notes={listed}
		{readonly}
		{hideable}
		{underNow}
		newOwner={newOwner === general ? undefined : newOwnerBadge}
		onSave={save}
		onDelete={remove}
	>
		{#snippet owner(note)}{@render named(split(note.noteId).owner)}{/snippet}
		{#snippet menu(note, askDelete)}<Select
				icon="more"
				label={t('room.notes.owner')}
				value={split(note.noteId).owner}
				options={[...owners]}
				onChange={(to) => move(note.noteId, to)}
				action={{ value: DELETE, label: t('player.deleteNote'), run: askDelete }}
				item={option}
			/>{/snippet}
	</NoteList>
</div>

<style>
	.owned {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.general {
		color: var(--on-surface-muted);
	}
	.delete {
		color: var(--evil);
	}
</style>
