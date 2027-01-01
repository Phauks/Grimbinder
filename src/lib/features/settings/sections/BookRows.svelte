<script lang="ts">
	import {
		BOOK_COLORS,
		BOOK_LOOKS,
		type BookColor,
		type BookLook
	} from '#lib/core/themes/book-looks.ts';
	import { bookClashes } from '#lib/core/themes/book-styles.ts';
	import BookThumb from '#lib/features/themes/BookThumb.svelte';
	import SaveThemeRow from '#lib/features/themes/SaveThemeRow.svelte';
	import { bookClashText } from '#lib/features/themes/theme-text.ts';
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import { book } from '#lib/ui/themes/ledger/book.svelte.ts';

	/**
	 * The look of the book and of the leather round a game's screen, which change together (plan
	 * M241; Trevor, 2027-01-01, picked "B. Looks plus your own colours"): the looks as small
	 * pictures, then the colours of the one on screen, each look keeping its own changes. The game
	 * beside it is the preview. Low contrast warns and never blocks.
	 */
	const NAMES: Record<BookLook, PlainMessageKey> = {
		oxblood: 'settings.theme.bookOxblood',
		saddle: 'settings.theme.bookSaddle',
		green: 'settings.theme.bookGreen',
		midnight: 'settings.theme.bookMidnight',
		black: 'settings.theme.bookBlack'
	};
	const COLORS: Record<BookColor, PlainMessageKey> = {
		cover: 'settings.theme.bookCover',
		line: 'settings.theme.bookLine',
		page: 'settings.theme.bookPage',
		ink: 'settings.theme.bookInk',
		heading: 'settings.theme.bookHeading',
		ribbon1: 'settings.theme.bookRibbon1',
		ribbon2: 'settings.theme.bookRibbon2',
		ribbon3: 'settings.theme.bookRibbon3'
	};

	const clashes = $derived(bookClashes(book.id, book.colorsOf(book.id)));
	/** What each colour is part of that can't be read: a heading its own, the page any. */
	function warnings(name: BookColor): string[] {
		const mine = {
			page: clashes,
			ink: clashes.filter(({ text }) => text.startsWith('--on-surface')),
			heading: clashes.filter(({ text }) => text === '--heading')
		}[name as string];
		return (mine ?? []).map(bookClashText);
	}
</script>

<div class="looks">
	<ChoiceGroup
		label={t('settings.theme.book')}
		hideLabel
		layout="tiles"
		value={book.id}
		options={BOOK_LOOKS.map((value) => ({ value, label: t(NAMES[value]) }))}
		onChange={(look) => book.pick(look)}
		testid="book-looks"
	>
		{#snippet item({ value, label })}
			<BookThumb look={value} colors={book.colorsOf(value)} />
			{label}
		{/snippet}
	</ChoiceGroup>
</div>
<SettingHeading title={t('settings.theme.bookOwn')} />
{#each BOOK_COLORS as name (name)}
	<SettingColor
		label={t(COLORS[name])}
		value={book.color(name)}
		custom={name in book.own}
		warnings={warnings(name)}
		onChange={(value) => book.setColor(name, value)}
		onReset={() => book.setColor(name, undefined)}
	/>
{/each}
<SaveThemeRow />

<style>
	.looks {
		padding-block: var(--space-2);
	}
</style>
