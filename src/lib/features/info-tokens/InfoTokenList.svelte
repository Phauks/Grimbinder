<script module lang="ts">
	/** The id of the card for once, so the view showing it can bring its editor back. */
	export const QUICK_CARD_ID = 'quick';
</script>

<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import { INFO_TOKEN_GROUPS, type InfoToken } from '#lib/core/data/info-tokens.ts';
	import { builtInInfoTokens, type SetCard } from '#lib/core/data/info-token-sets.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CardEditorLayout from './CardEditorLayout.svelte';
	import RichTextField from '#lib/ui/primitives/RichTextField.svelte';
	import InfoTokenTile from './InfoTokenTile.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { MAX_SEATS } from '#lib/core/engine/index.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { plainText } from '#lib/core/text/rich.ts';
	import { tokenTitle } from './token-title.ts';
	import type { CharacterCard } from './character-cards.ts';
	import { MAX_CARD_TEXT } from '#lib/core/data/info-token-cards.ts';
	import type { CustomInfoToken } from './custom-tokens.ts';
	import { customInfoTokens } from './custom-tokens.svelte.ts';
	import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
	import { infoTokenSets } from './info-token-sets.svelte.ts';
	import InfoTokenText from './InfoTokenText.svelte';
	import CustomTokenEditor from './CustomTokenEditor.svelte';

	interface Props {
		/**
		 * The game whose cards are listed (Trevor, 2026-12-18): its built-in cards, the cards of
		 * its sets in play, and the Storyteller's own cards for it.
		 */
		game: string;
		/** A card was tapped; `detail` is what was filled into a fill-in card. */
		onchoose: (token: InfoToken, detail?: string) => void;
		/** Heading level of the sections. */
		level?: 2 | 3;
		/**
		 * Cards that belong to characters (the Mezepheles's secret word), each with its
		 * character. Given, a Characters section lists them (Trevor, 2026-10-16).
		 */
		characterCards?: readonly { card: CharacterCard; character: Character }[];
		/**
		 * A character card was filled in: its text, character, what the Storyteller typed, and
		 * whether it came from the card's + (add to the cards to show) rather than a tap.
		 */
		onchooseCharacter?: (chosen: {
			title: string;
			character: Character;
			detail: string;
			add: boolean;
		}) => void;
		/** Given, each card has a + that adds it to the cards shown together (Trevor, 2026-10-16). */
		onadd?: (token: InfoToken, detail?: string) => void;
		/** Characters a custom card can belong to (the script's, or every one off a game). */
		characters?: readonly Character[];
		/**
		 * Characters in play. Given, a custom card that belongs to characters is listed only
		 * while one of them is in play (Trevor, 2026-10-16); without it, every one is.
		 */
		activeCharacters?: ReadonlySet<CharacterId>;
		/** `custom`: only the user's own cards, e.g. in the Library (Trevor, 2026-10-16). */
		only?: 'custom';
		/**
		 * The quick card opens from a button in the sheet's header, next to its X, instead of
		 * its own section (Trevor, 2026-10-18); the sheet calls `openQuick`.
		 */
		quickInHeader?: boolean;
	}

	let {
		game,
		onchoose,
		level = 2,
		characterCards,
		onchooseCharacter,
		onadd,
		characters = [],
		activeCharacters,
		only,
		quickInHeader = false
	}: Props = $props();

	// No search: there are too few cards for it to help (Trevor, 2026-10-16).
	/** Alphabetical by their words, formatting and case ignored (Trevor, 2026-10-18: every list). */
	const byWords = (a: string, b: string) =>
		plainText(a).localeCompare(plainText(b), undefined, { sensitivity: 'base', numeric: true });
	const alphabetical = <T extends { text: string }>(tokens: readonly T[]) =>
		[...tokens].sort((a, b) => byWords(a.text, b.text));
	const builtIn = $derived(builtInInfoTokens(game));
	/**
	 * The cards of the game's sets in play (Trevor, 2026-12-18), each id made its own: two sets
	 * may use the same id for different cards.
	 */
	const setCards = $derived(
		infoTokenSets
			.inPlay(game)
			.flatMap((set) => set.cards.map((card): SetCard => ({ ...card, id: `${set.id}:${card.id}` })))
	);
	/** The cards a game of one's own holds in its file (M136), while that game is the one open. */
	const gameCards = $derived(gameRuleset().id === game ? (gameRuleset().infoTokens ?? []) : []);
	/** Every card someone made that comes with the game: its own, then its sets'. */
	const madeCards = $derived([...gameCards, ...setCards]);
	// A card that belongs to characters sits under Character-Specific instead.
	const shared = $derived([
		...builtIn.filter((token) => !token.characterId),
		...madeCards.filter((card) => !card.characterIds?.length)
	]);
	// Questions, Actions and Info, by what each card does (Trevor, 2026-12-16).
	// Only those with a card: which there are is the game's and its sets' to say.
	const groups = $derived(
		INFO_TOKEN_GROUPS.map((group) => ({
			group,
			tokens: alphabetical(shared.filter((token) => token.group === group))
		})).filter(({ tokens }) => tokens.length)
	);

	/**
	 * A card that asks for something to fill in (words, a number or one of its answers) asks
	 * for it first; the rest are chosen at once. Characters, if it asks for them too, are
	 * chosen next, by the page or sheet this list sits in.
	 */
	function ask(token: InfoToken, add = false) {
		const value = token.asks?.value;
		if (!value) return add ? onadd?.(token) : onchoose(token);
		asking = token;
		askAdds = add;
		if (value.kind === 'number')
			number = Math.max(value.min ?? 0, Math.min(number, value.max ?? Infinity));
		if (value.kind === 'choices') answer = value.options[0];
		askOpen = true;
	}

	let askOpen = $state(false);
	let asking = $state<InfoToken>();
	let askAdds = $state(false);
	/** The last words typed for each card, offered again next time. */
	let typed = $state<Record<string, string>>({});
	let number = $state(0);
	let answer = $state('');
	const askValue = $derived(asking?.asks?.value);
	const askText = $derived(asking ? (typed[asking.id] ?? '') : '');
	const askReady = $derived(askValue?.kind !== 'text' || askText.trim() !== '');

	function useAsked() {
		if (!asking || !askValue || !askReady) return;
		askOpen = false;
		const detail =
			askValue.kind === 'text'
				? askText.trim()
				: askValue.kind === 'number'
					? String(number)
					: answer;
		// Yes/No shows only the answer, big, so the card's own words are left off.
		const card = asking.answerOnly ? { ...asking, text: '' } : asking;
		if (askAdds) onadd?.(card, detail);
		else onchoose(card, detail);
	}

	/** A card for once: shown, then gone, never saved (Trevor, 2026-10-18). */
	let quickOpen = $state(false);
	let quickText = $state('');
	/** Its words wrap to fill the card, or keep each typed line whole (Trevor, 2026-11-18). */
	let quickWrap = $state(true);
	export function openQuick() {
		quickText = '';
		quickWrap = true;
		quickOpen = true;
	}
	/**
	 * Back to the card just shown, its words kept, to fix a mistake without typing it all
	 * again (Trevor, 2026-10-31); the view that showed it calls this when it closes.
	 */
	export function reopenQuick() {
		quickOpen = true;
	}
	/** Shown now, or added to the cards to show; Enter is a new line, so the buttons decide. */
	function useQuick(add: boolean) {
		if (!plainText(quickText).trim()) return;
		quickOpen = false;
		const card: InfoToken = {
			id: QUICK_CARD_ID,
			text: quickText,
			source: 'custom',
			...(quickWrap ? {} : { nowrap: true as const })
		};
		if (add) onadd?.(card);
		else onchoose(card);
	}

	const byId = $derived(new Map(characters.map((c) => [c.id, c])));
	const ownersOf = (token: { characterIds?: readonly CharacterId[] }) =>
		(token.characterIds ?? []).flatMap((id) => {
			const character = byId.get(id);
			return character ? [character] : [];
		});

	const sorted = $derived(alphabetical(customInfoTokens.forGame(game)));
	// A card that belongs to characters sits under Character-Specific instead of Custom.
	const custom = $derived(sorted.filter((token) => !token.characterIds?.length));
	const tied = $derived(
		sorted.filter(
			(token) =>
				token.characterIds?.length &&
				(!activeCharacters || token.characterIds.some((id) => activeCharacters.has(id)))
		)
	);
	/** Set cards of characters, while one of them is in play, as the Storyteller's own are. */
	const tiedSetCards = $derived(
		madeCards.filter(
			(card) =>
				card.characterIds?.length &&
				(!activeCharacters || card.characterIds.some((id) => activeCharacters.has(id)))
		)
	);
	/** Built-in cards of characters on this list (the Harlot's, the Cerenovus's), with their character. */
	const owned = $derived(
		builtIn.flatMap((token) => {
			const owner = token.characterId ? byId.get(token.characterId) : undefined;
			return owner && (!activeCharacters || activeCharacters.has(owner.id))
				? [{ token, owner }]
				: [];
		})
	);
	/** Character cards, built-in ones and the Storyteller's own for characters, in one A–Z list. */
	const characterSpecific = $derived(
		[
			...(characterCards ?? []).map((row) => ({
				key: `card:${row.card.id}`,
				words: t(row.card.titleKey),
				tieBreak: row.character.name,
				row,
				token: undefined,
				builtIn: undefined,
				setCard: undefined
			})),
			...owned.map((builtIn) => ({
				key: `standard:${builtIn.token.id}`,
				words: builtIn.token.text,
				tieBreak: builtIn.owner.name,
				row: undefined,
				token: undefined,
				builtIn,
				setCard: undefined
			})),
			...tiedSetCards.map((setCard) => ({
				key: `set:${setCard.id}`,
				words: setCard.text,
				tieBreak: '',
				row: undefined,
				token: undefined,
				builtIn: undefined,
				setCard
			})),
			...tied.map((token) => ({
				key: `custom:${token.id}`,
				words: token.text,
				tieBreak: '',
				row: undefined,
				token,
				builtIn: undefined,
				setCard: undefined
			}))
		].sort((a, b) => byWords(a.words, b.words) || byWords(a.tieBreak, b.tieBreak))
	);

	let aboutOpen = $state(false);
	let aboutAnchor = $state<HTMLElement>();

	/** The character card being filled in (the Mezepheles's secret word), and the last text typed for each. */
	type Filling = { card: CharacterCard; character: Character };
	let filling = $state<Filling>();
	let fillOpen = $state(false);
	let filled = $state<Record<string, string>>({});
	let fillAdds = $state(false);
	const fillText = $derived(filling ? (filled[filling.card.id] ?? '') : '');
	const fillTitle = $derived(filling ? t(filling.card.titleKey) : '');

	function fill(row: { card: CharacterCard; character: Character }, add = false) {
		filling = { ...row };
		fillAdds = add;
		fillOpen = true;
	}

	function useFilled() {
		if (!filling || !fillText.trim()) return;
		fillOpen = false;
		const detail = fillText.trim();
		onchooseCharacter?.({
			title: t(filling.card.titleKey),
			character: filling.character,
			detail,
			add: fillAdds
		});
	}

	let editor = $state<ReturnType<typeof CustomTokenEditor>>();
	const edit = (token?: CustomInfoToken) => editor?.edit(token);
	let confirmOpen = $state(false);
	let confirming = $state<InfoToken>();

	function askDelete(token: InfoToken) {
		confirming = token;
		confirmOpen = true;
	}

	function remove(token: InfoToken) {
		customInfoTokens.remove(token.id);
	}
</script>

{#snippet customTile(token: CustomInfoToken)}
	{@const name = plainText(token.text)}
	<InfoTokenTile
		text={token.text}
		owners={ownersOf(token)}
		asks={token.asks}
		onchoose={() => ask(token)}
		onadd={onadd && (() => ask(token, true))}
	>
		{#snippet actions()}
			<IconButton
				icon="edit"
				label={t('info-tokens.editNamed', { name })}
				onclick={() => edit(token)}
			/>
			<DeleteButton
				label={t('info-tokens.deleteNamed', { name })}
				onclick={() => askDelete(token)}
			/>
		{/snippet}
	</InfoTokenTile>
{/snippet}

<div class="sections">
	<SectionStack>
		{#if !only}
			{#each groups as { group, tokens } (group)}
				<Collapsible
					title={t(`info-tokens.group.${group}`)}
					storageKey={`info-tokens-${group}`}
					{level}
					count={tokens.length}
				>
					<ul class="cards">
						{#each tokens as token (token.id)}
							<InfoTokenTile
								text={token.text}
								asks={token.asks}
								onchoose={() => ask(token)}
								onadd={onadd && (() => ask(token, true))}
							/>
						{/each}
					</ul>
				</Collapsible>
			{/each}
		{/if}

		<!-- Not one of the saved cards, so in a space of its own (Trevor, 2026-10-18). -->
		{#if !only && !quickInHeader}
			<Collapsible title={t('info-tokens.quick')} storageKey="info-tokens-quick" {level}>
				<ul class="cards">
					<InfoTokenTile
						text={t('info-tokens.quick')}
						quick
						asks={{ value: { kind: 'text' } }}
						onchoose={() => openQuick()}
						onadd={onadd && (() => openQuick())}
					/>
				</ul>
			</Collapsible>
		{/if}

		<Collapsible
			title={t('info-tokens.custom')}
			storageKey="info-tokens-custom"
			{level}
			count={custom.length}
		>
			<ul class="cards">
				{#each custom as token (token.id)}
					{@render customTile(token)}
				{/each}
				<!-- A new card starts from an empty tile, always last (Trevor, 2026-10-16). -->
				<li class="new">
					<button
						type="button"
						class="new-card"
						aria-label={t('info-tokens.newLabel')}
						onclick={() => edit()}
					>
						<Icon name="add" />
						<span>{t('info-tokens.new')}</span>
					</button>
				</li>
			</ul>
		</Collapsible>

		{#if characterCards && !only}
			<Collapsible
				title={t('info-tokens.characterCards')}
				storageKey="info-tokens-characters"
				{level}
				asideByTitle
			>
				{#snippet aside()}
					<span class="about" bind:this={aboutAnchor}>
						<IconButton
							icon="info"
							label={t('info-tokens.characterCardsAbout')}
							onclick={() => (aboutOpen = !aboutOpen)}
						/>
					</span>
				{/snippet}
				<ul class="cards">
					{#each characterSpecific as item (item.key)}
						{#if item.row}
							{@const row = item.row}
							<InfoTokenTile
								text={item.words}
								asks={{ value: { kind: 'text' } }}
								aria-label={t('info-tokens.cardFor', {
									card: item.words,
									name: row.character.name
								})}
								owners={[row.character]}
								onchoose={() => fill(row)}
								onadd={onadd && (() => fill(row, true))}
							/>
						{:else if item.builtIn}
							{@const builtIn = item.builtIn}
							<InfoTokenTile
								text={builtIn.token.text}
								asks={builtIn.token.asks}
								owners={[builtIn.owner]}
								onchoose={() => ask(builtIn.token)}
								onadd={onadd && (() => ask(builtIn.token, true))}
							/>
						{:else if item.setCard}
							{@const setCard = item.setCard}
							<InfoTokenTile
								text={setCard.text}
								asks={setCard.asks}
								owners={ownersOf(setCard)}
								onchoose={() => ask(setCard)}
								onadd={onadd && (() => ask(setCard, true))}
							/>
						{:else if item.token}
							{@render customTile(item.token)}
						{/if}
					{:else}
						<NoneState as="li" icon="info" text={t('none.infoTokens')} />
					{/each}
				</ul>
			</Collapsible>
		{/if}
	</SectionStack>
</div>

<Popover bind:open={aboutOpen} title={t('info-tokens.characterCards')} anchor={aboutAnchor}>
	<p class="about-note">{t('info-tokens.characterCardsNote')}</p>
</Popover>

<Dialog bind:open={fillOpen} title={fillTitle}>
	<!-- The character above the card's words, no brackets (Trevor, 2026-10-18). -->
	{#snippet heading()}{#if filling}<span class="fill-heading"
				><CharacterPiece
					template="badge"
					characterId={filling.character.id}
					character={filling.character}
					interactive={false}
				/><span>{fillTitle}</span></span
			>{/if}{/snippet}
	{#if filling}
		<TextField
			label={t(filling.card.fillKey)}
			value={fillText}
			oninput={(value) => {
				if (filling) filled[filling.card.id] = value;
			}}
			oncommit={() => {
				useFilled();
				return false;
			}}
		/>
	{/if}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (fillOpen = false)}
			onConfirm={useFilled}
			disabled={!fillText.trim()}
		/>
	{/snippet}
</Dialog>

<Dialog bind:open={askOpen} title={asking ? tokenTitle(asking) : ''}>
	{#if asking && askValue?.kind === 'text'}
		<TextField
			label={t('info-tokens.fill.answer')}
			value={askText}
			oninput={(value) => {
				if (asking) typed[asking.id] = value;
			}}
			oncommit={() => {
				useAsked();
				return false;
			}}
		/>
	{:else if asking && askValue?.kind === 'number'}
		<div class="number">
			<NumberSelect
				bind:value={number}
				label={tokenTitle(asking)}
				hideLabel
				min={askValue.min}
				max={askValue.max ?? MAX_SEATS}
			/>
		</div>
	{:else if askValue?.kind === 'choices'}
		<Select
			label={t('info-tokens.answer')}
			value={answer}
			options={askValue.options.map((option) => ({ value: option, label: option }))}
			onChange={(value) => (answer = value)}
		/>
	{/if}
	{#snippet actions()}
		<ModalActions onCancel={() => (askOpen = false)} onConfirm={useAsked} disabled={!askReady} />
	{/snippet}
</Dialog>

<Dialog bind:open={quickOpen} size="full" title={t('info-tokens.quick')}>
	<CardEditorLayout
		title={plainText(quickText).trim() ? quickText : t('info-tokens.text')}
		nowrap={!quickWrap}
	>
		<RichTextField
			bind:value={quickText}
			bind:wrapLines={quickWrap}
			label={t('info-tokens.text')}
			maxlength={MAX_CARD_TEXT}
			multiline
			lists
			display
		/>
	</CardEditorLayout>
	{#snippet actions()}
		<!-- Shown now, or added to the cards to show with others (Trevor, 2026-10-25), as each
		     tile's + does; from the board sheet's header too, which has no tile. -->
		<ModalActions
			onCancel={() => (quickOpen = false)}
			onConfirm={() => useQuick(false)}
			disabled={!plainText(quickText).trim()}
		>
			{#snippet start()}
				{#if onadd}
					<Button
						variant="quiet"
						icon="add"
						disabled={!plainText(quickText).trim()}
						onclick={() => useQuick(true)}>{t('info-tokens.addToShow')}</Button
					>
				{/if}
			{/snippet}
		</ModalActions>
	{/snippet}
</Dialog>

<CustomTokenEditor bind:this={editor} {characters} {game} />

<ConfirmDialog
	bind:open={confirmOpen}
	title={t('info-tokens.deleteConfirm')}
	danger
	onConfirm={() => confirming && remove(confirming)}
>
	<p class="confirm-text">
		{#if confirming}<InfoTokenText text={confirming.text} />{/if}
	</p>
</ConfirmDialog>

<style>
	.fill-heading {
		display: grid;
		justify-items: start;
		gap: var(--space-1);
	}
	.number {
		display: grid;
		place-items: center;
		padding-block: var(--space-3);
	}
	/* The same on the page and in a sheet: the surface's own text and heading colours. */
	.sections {
		display: grid;
		gap: var(--space-3);
		color: var(--on-surface);
		--collapsible-heading: currentColor;
	}
	/* The global heading colour (gold) is too faint on a parchment sheet. */
	.sections :global(.collapsible .title) {
		color: inherit;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(12 * var(--u))), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* The empty tile that starts a new card: dashed, like a space to fill, tile-sized. */
	.new {
		display: flex;
		height: calc(2 * var(--tap-target));
		border: 1px dashed var(--border);
		background: var(--card-background);
		color: var(--on-surface);
		border-radius: var(--card-radius);
		overflow: hidden;
	}
	.new-card {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		border: 0;
		background: none;
		color: inherit;
		font-family: var(--font-heading);
		font-size: 1.05rem;
		cursor: pointer;
	}
	.new-card:hover {
		background: var(--surface-hover);
	}
	.about :global(.icon-button) {
		color: inherit;
	}
	.about-note {
		margin: 0;
	}
	.confirm-text {
		margin: 0;
		font-family: var(--font-heading);
	}
</style>
