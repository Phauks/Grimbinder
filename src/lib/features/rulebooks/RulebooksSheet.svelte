<script lang="ts">
	import {
		bookLink,
		MAX_BOOK_NAME,
		MAX_BOOKS,
		type TableBook
	} from '#lib/core/open-table/books.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { bookName } from './rule-shelf.svelte.ts';

	/** Where the host adds a rulebook to a game by its link, or takes one away. */
	interface Props {
		open: boolean;
		books: readonly TableBook[];
		disabled: boolean;
		onadd: (book: { name: string; link: string }) => void;
		onremove: (id: string) => void;
	}
	let { open = $bindable(), books, disabled, onadd, onremove }: Props = $props();

	let name = $state('');
	let link = $state('');
	const to = $derived(bookLink(link));
	const full = $derived(books.length >= MAX_BOOKS);
	function add() {
		if (!to || full || disabled) return;
		onadd({ name: name.trim(), link: to });
		name = link = '';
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
				add();
			}}
		>
			<TextField
				label={t('rulebooks.link')}
				type="url"
				placeholder="https://"
				bind:value={link}
				testid="rulebook-link"
			/>
			<TextField
				label={t('rulebooks.name')}
				bind:value={name}
				maxlength={MAX_BOOK_NAME}
				testid="rulebook-name"
			/>
			<ModalActions
				onCancel={() => (open = false)}
				submit
				disabled={disabled || !to || full}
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
