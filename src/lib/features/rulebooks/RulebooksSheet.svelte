<script lang="ts">
	import {
		bookLink,
		MAX_BOOK_NAME,
		MAX_BOOKS,
		type BookFile,
		type TableBook
	} from '#lib/core/open-table/books.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { bookName } from './rule-shelf.svelte.ts';
	import { nameOfFile, sendBook, wrongWith } from './share-book.ts';

	/**
	 * Where the host adds a rulebook to a game, by its link or as a file of their own that the room
	 * keeps (Trevor, 2027-01-02, picked "Those, plus files shared in a room"), or takes one away.
	 */
	interface Props {
		open: boolean;
		books: readonly TableBook[];
		disabled: boolean;
		onadd: (book: { name: string; link: string } | { name: string; file: BookFile }) => void;
		onremove: (id: string) => void;
	}
	let { open = $bindable(), books, disabled: offline, onadd, onremove }: Props = $props();

	let name = $state('');
	let link = $state('');
	const to = $derived(bookLink(link));
	const full = $derived(books.length >= MAX_BOOKS);
	/** Chosen in place of a link, and how much of it the room has while it is sent. */
	let file = $state.raw<File>();
	let sent = $state<number>();
	let input = $state<HTMLInputElement>();
	const disabled = $derived(offline || sent !== undefined);

	async function choose(chosen: File | undefined) {
		if (!chosen) return;
		const wrong = await wrongWith(chosen).catch(() => 'other' as const);
		if (wrong) return void toast(t(wrong === 'large' ? 'rulebooks.large' : 'rulebooks.other'));
		if (!name.trim() || (file && name === nameOfFile(file))) name = nameOfFile(chosen);
		file = chosen;
		link = '';
	}
	async function add() {
		if (full || disabled) return;
		if (to) onadd({ name: name.trim(), link: to });
		else if (!(await share())) return;
		name = link = '';
		file = undefined;
	}
	async function share(): Promise<boolean> {
		const room = hostRoom.read();
		if (!file || !room) return false;
		sent = 0;
		const kept = await sendBook(file, room, (share) => (sent = share)).catch(() => undefined);
		sent = undefined;
		if (kept) onadd({ name: name.trim(), file: kept });
		else toast(t('rulebooks.full'));
		return !!kept;
	}
</script>

<BottomSheet bind:open title={t('rulebooks.list')}>
	<div class="books" data-testid="rulebooks-sheet">
		{#if books.length}
			<ul>
				{#each books as book (book.id)}
					<li>
						<span>{bookName(books, book)}</span>
						<DeleteButton
							label={t('rulebooks.remove', { name: bookName(books, book) })}
							{disabled}
							onclick={() => onremove(book.id)}
						/>
					</li>
				{/each}
			</ul>
		{:else}<NoneState icon="glossary" text={t('rulebooks.none')} />{/if}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				void add();
			}}
		>
			<input
				bind:this={input}
				type="file"
				accept="application/pdf,.pdf"
				hidden
				onchange={(event) => {
					void choose(event.currentTarget.files?.[0]);
					event.currentTarget.value = '';
				}}
				data-testid="rulebook-file"
			/>
			<Button icon="uploadFile" variant="field" {disabled} onclick={() => input?.click()}
				>{file?.name ?? t('rulebooks.choose')}</Button
			>
			<TextField
				label={t('rulebooks.link')}
				type="url"
				{disabled}
				placeholder="https://"
				bind:value={link}
				oninput={() => (file = undefined)}
				testid="rulebook-link"
			/>
			<TextField
				label={t('rulebooks.name')}
				bind:value={name}
				maxlength={MAX_BOOK_NAME}
				{disabled}
				testid="rulebook-name"
			/>
			<div class="sent" data-none={sent === undefined || undefined}>
				<Meter have={sent ?? 0} of={1} />
			</div>
			<ModalActions
				onCancel={() => (open = false)}
				submit
				disabled={disabled || (!to && !file) || full}
				confirmLabel={t('rulebooks.add')}
				confirmIcon="add"
			/>
		</form>
	</div>
</BottomSheet>

<style>
	.books,
	form {
		display: grid;
		gap: var(--space-3);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Its room is kept, so nothing moves as a file is sent. */
	.sent[data-none] {
		visibility: hidden;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		border-block-end: 1px solid var(--border);
	}
	li > span {
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
</style>
