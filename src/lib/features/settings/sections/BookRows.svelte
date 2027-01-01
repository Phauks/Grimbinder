<script lang="ts">
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import { book } from '#lib/ui/themes/ledger/book.svelte.ts';
	import { BOOK_LOOKS, DEFAULT_BOOK_LOOK, type BookLook } from '#lib/ui/themes/ledger/look-ids.ts';
	import BookThumb from './BookThumb.svelte';

	/**
	 * The look of the book and of the leather round a game's screen, which change together (plan
	 * M241; Trevor, 2027-01-01, picked "B. Looks plus your own colours"). The game beside it is the
	 * preview.
	 */
	const NAMES: Record<BookLook, PlainMessageKey> = {
		oxblood: 'settings.theme.bookOxblood',
		saddle: 'settings.theme.bookSaddle',
		green: 'settings.theme.bookGreen',
		midnight: 'settings.theme.bookMidnight',
		black: 'settings.theme.bookBlack'
	};
</script>

<div class="looks">
	<ChoiceGroup
		label={t('settings.theme.book')}
		hideLabel
		layout="tiles"
		value={book.id}
		options={BOOK_LOOKS.map((value) => ({ value, label: t(NAMES[value]) }))}
		onChange={(look) => preferences.update({ bookLook: look === DEFAULT_BOOK_LOOK ? null : look })}
		testid="book-looks"
	>
		{#snippet item({ value, label })}
			<BookThumb look={value} />
			{label}
		{/snippet}
	</ChoiceGroup>
</div>

<style>
	.looks {
		padding-block: var(--space-2);
	}
</style>
