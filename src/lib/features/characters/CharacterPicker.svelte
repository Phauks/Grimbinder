<script lang="ts" module>
	export interface PickerItemState {
		selected: boolean;
		/** Why it can't be chosen; undefined when it can. */
		disabledReason: string | undefined;
	}
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { tick, type Snippet } from 'svelte';
	import {
		type Alignment,
		type Character,
		type CharacterId,
		type CharacterType
	} from '#lib/core/data/index.ts';
	import {
		gameShowsType,
		gameTypeOrder,
		gameTypeTone,
		shownType,
		typePlural
	} from '#lib/features/reference/game-words.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CharacterSearchBox from './CharacterSearchBox.svelte';
	import CharacterPiece from './CharacterPiece.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import { searchGroups, type CharacterGroup } from './character-search.ts';

	interface Props {
		/** The characters to choose from, in the order to show them (usually script order). */
		characters: readonly Character[];
		/** `single`: a tap picks one. `multi`: a tap toggles (aria-pressed rows). */
		mode?: 'single' | 'multi';
		selected?: readonly CharacterId[];
		onSelect: (id: CharacterId) => void;
		/** Which characters to list at all, e.g. "not in play" or "Fabled and Loric only". */
		filter?: (character: Character) => boolean;
		/** Listed but not choosable, with the reason shown on the row. */
		disabledReason?: (character: Character) => string | undefined;
		/**
		 * Listed and choosable, but drawn as if not, with this as the row's note: the host asks
		 * before going ahead (a jinx says it can't be in play; warn, never lock).
		 */
		faded?: (character: Character) => string | undefined;
		/** Multi mode: once this many are chosen, the rest are disabled until one is removed. */
		max?: number;
		/** A short note on the row that doesn't stop the choice, e.g. "In play". */
		marker?: (character: Character) => string | undefined;
		/** Group order; types not listed are left out. The game's own types when not given. */
		types?: readonly CharacterType[];
		/** The search text; bind it to keep it, or to drive it from your own box. */
		query?: string;
		/** False when the page shows its own `CharacterSearchBox` bound to `query`. */
		showSearch?: boolean;
		/**
		 * True (default): the list fills the picker's fixed height and scrolls inside it, for
		 * sheets and dialogs. False: the list grows with the page.
		 */
		contained?: boolean;
		/**
		 * Each type group opens and closes from its header (Trevor, 2026-10-16), remembered on
		 * the device under this key plus the type. While searching, every group shows open.
		 */
		collapsibleKey?: string;
		/**
		 * `sheet` (default): takes the colours of the sheet, dialog or panel it sits in.
		 * `page`: the page's own character cards (the Characters screen).
		 */
		surface?: 'sheet' | 'page';
		/** Custom row (the setup screen adds copies); the default is token, name and ability. */
		item?: Snippet<[Character, PickerItemState]>;
		/**
		 * Adds a "None" row first, for clearing the choice (Trevor, 2026-10-17: a seat's
		 * character is cleared through Change character). Shown as chosen when nothing is.
		 */
		onNone?: () => void;
		/** Types whose group is listed even with nothing in it, showing "None", unless searching. */
		keepTypes?: readonly CharacterType[];
		/** Types whose group starts closed every time (Collapsible's `startClosed`). */
		closedTypes?: readonly CharacterType[];
		/** Extra controls in a type group's header, e.g. setup's All Travellers. */
		groupAside?: Snippet<[CharacterType]>;
		/**
		 * The token opens the character's page (its wiki, or where it came from), as in setup,
		 * and the rest of the row still chooses it (Script builder, Trevor 2026-10-18).
		 */
		onInfo?: (character: Character) => void;
		/**
		 * Pins each type's header this far from the top of the window while its group scrolls
		 * past, handing over to the next type's (Trevor, 2026-10-18), for a picker that grows
		 * with the page under a sticky band: a CSS length, e.g. the band's bottom edge.
		 */
		pinTop?: string;
		/** Each type's header ends with how many it lists, "Townsfolk (13)" (Script builder, Trevor 2026-10-19). */
		counts?: boolean;
		/**
		 * Every row's token in this alignment's colours, not its type's own (the Hindu's
		 * Travellers in the reborn player's alignment, Trevor 2026-10-31).
		 */
		alignment?: Alignment;
		/** Each row counts its official jinxes (CharacterPiece's `jinxCount`; the Lab). */
		jinxCounts?: boolean;
		/**
		 * More sections after the type groups, in the same scroller, given the search text (the
		 * board's Add rule lists the special rules there, M103).
		 */
		after?: Snippet<[string]>;
	}

	let {
		characters,
		mode = 'single',
		selected = [],
		onSelect,
		filter,
		disabledReason,
		faded,
		max,
		marker,
		types: typesProp,
		query = $bindable(''),
		showSearch = true,
		contained = true,
		collapsibleKey = 'picker',
		surface = 'sheet',
		item,
		onNone,
		keepTypes = [],
		closedTypes = [],
		groupAside,
		onInfo,
		pinTop,
		counts = false,
		alignment,
		jinxCounts = false,
		after
	}: Props = $props();

	// A pinned header closed while pinned leaves its type's top above the window: keep the
	// header where it was, so the tap that closed it doesn't send the list elsewhere.
	function keepPinnedHeader(event: MouseEvent) {
		if (!pinTop || !(event.target instanceof Element)) return;
		const head = event.target.closest('.collapsible > .head');
		if (!head) return;
		const before = head.getBoundingClientRect().top;
		void tick().then(() => {
			const moved = head.getBoundingClientRect().top - before;
			if (moved < 0) (head.closest('[data-column-scroll]') ?? window).scrollBy({ top: moved });
		});
	}

	/** The game's own types in its order, unless the caller names them. */
	const types = $derived(typesProp ?? gameTypeOrder());
	const groups = $derived.by(() => {
		// Only the game's own types: a Werewolf game has no Travellers, Fabled or Loric.
		// Ultimate Werewolf lists its Minion and Sorceress with the Werewolves (Trevor, 2026-12-18).
		const found = searchGroups(characters, query, filter, types, shownType).filter((g) =>
			gameShowsType(g.type)
		);
		if (keepTypes.length === 0 || query.trim() !== '') return found;
		return types
			.filter(gameShowsType)
			.map((type) => found.find((g) => g.type === type) ?? { type, characters: [] })
			.filter((g) => g.characters.length > 0 || keepTypes.includes(g.type));
	});
	const chosen = $derived(new Set(selected));
	const searching = $derived(query.trim() !== '');
	const full = $derived(mode === 'multi' && max !== undefined && chosen.size >= max);
	// The note sits on the name's line, so it never adds a line (Trevor, 2026-10-18: dense rows).
	const notes = $derived(
		disabledReason !== undefined || faded !== undefined || marker !== undefined || max !== undefined
	);

	function reasonFor(character: Character, isChosen: boolean): string | undefined {
		return (
			disabledReason?.(character) ??
			(full && !isChosen ? t('picker.full', { max: max ?? 0 }) : undefined)
		);
	}
</script>

{#snippet rows(group: CharacterGroup)}
	<ul role="list">
		{#each group.characters as character (character.id)}
			{@const state = {
				selected: chosen.has(character.id),
				disabledReason: reasonFor(character, chosen.has(character.id))
			}}
			{@const fade = state.disabledReason === undefined ? faded?.(character) : undefined}
			{@const note = state.disabledReason ?? fade ?? marker?.(character)}
			<li class:divided={!item}>
				{#if item}
					{@render item(character, state)}
				{:else}
					<CharacterPiece
						template="row"
						{character}
						{alignment}
						jinxCount={jinxCounts}
						info={onInfo}
						{note}
						withNote={notes}
						withCheck
						checked={state.selected}
						pressed={mode === 'multi' ? state.selected : undefined}
						current={mode === 'single' && state.selected}
						disabled={state.disabledReason !== undefined}
						faded={fade !== undefined}
						onclick={() => onSelect(character.id)}
					/>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<!--
	The shared way to choose characters: a search box that stays put, then characters by type
	with their ability text. Single or multi select, an optional filter, and rows that are
	shown disabled with a reason rather than hidden.
-->
<div
	class="picker"
	data-contained={contained ? '' : undefined}
	data-surface={surface}
	data-pinned={pinTop ? '' : undefined}
	style:--picker-pin-top={pinTop}
>
	{#if showSearch}<CharacterSearchBox bind:query />{/if}
	<!-- Only watches the clicks of its headers' own buttons, so it needs no keys of its own. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="list" {@attach moreGlow} data-testid="character-picker" onclick={keepPinnedHeader}>
		{#if onNone}
			<button
				type="button"
				class="row none-row"
				data-testid="picker-none"
				aria-current={mode === 'single' && selected.length === 0 ? 'true' : undefined}
				onclick={onNone}
			>
				<span class="text"><span class="name">{t('common.none')}</span></span>
				<span class="check" aria-hidden="true"
					>{#if mode === 'single' && selected.length === 0}<Icon name="check" />{/if}</span
				>
			</button>
		{/if}
		{#each groups as group (group.type)}
			<Collapsible
				title={typePlural(group.type)}
				count={counts ? group.characters.length : undefined}
				countOpen
				level={3}
				tone={gameTypeTone(group.type)}
				storageKey="{collapsibleKey}:{group.type}"
				forceOpen={searching}
				empty={group.characters.length === 0}
				startClosed={closedTypes.includes(group.type)}
			>
				{#snippet aside()}{@render groupAside?.(group.type)}{/snippet}
				{#if group.characters.length > 0}{@render rows(group)}{:else}<NoneState
						icon="yourCharacter"
						text={t('none.characters')}
					/>{/if}
			</Collapsible>
		{:else}
			{#if !onNone && !after}<NoneState
					icon={searching ? 'search' : 'yourCharacter'}
					text={t(searching ? 'none.matches' : 'none.characters')}
				/>{/if}
		{/each}
		{@render after?.(query)}
	</div>
</div>

<style>
	.picker {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-height: 0;
	}
	.picker[data-contained] {
		flex: 1;
		height: var(--picker-height, 100%);
	}
	.picker[data-contained] .list {
		/* Its own scroller: pinned headers stop at its top. */
		--pin-top: 0rem;
		flex: 1;
		min-height: 0;
		/* Out into the gutter and given back inside, so a type's band, which reaches into the
		   gutter (Collapsible), isn't clipped by this scroll box (Trevor, 2026-11-01). */
		margin-inline: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		overflow-y: auto;
		/* No overscroll-behavior: contain here. When the list fits, the sheet or page around it
		   scrolls instead, and Chrome stops a wheel or trackpad scroll at a contained box even
		   when it has nothing to scroll (Trevor's laptop, 2026-10-23). The sheet or dialog
		   around a picker already keeps scrolls from reaching the page. */
	}
	/* In a sheet or dialog the headings take the panel's own text colour. */
	.picker[data-surface='sheet'] {
		--collapsible-heading: currentColor;
	}
	/* Each type's header (Collapsible's own pin) stops just under the band above the picker. */
	.picker[data-pinned] {
		--pin-top: var(--picker-pin-top);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(18 * var(--u))), 1fr));
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A tile fills its grid row, so a short ability beside a longer one leaves no gap
	   (Trevor, 2026-10-29). */
	li {
		display: grid;
	}
	/* Ring rows carry no box of their own, so a divider keeps one from running into the next
	   (e2e/stacked-blocks.e2e.ts; Trevor: rows with dividers). */
	.divided {
		padding-bottom: var(--space-1);
		border-bottom: var(--card-border);
	}
	/* The None row, drawn like a character's (CharacterRow). */
	.row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: var(--choice-background);
		color: var(--choice-color);
		box-shadow: inset 0 0 0 1px var(--border);
		font: inherit;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	/* Every surface's own colours: a sheet sets them to parchment (tokens/components.css). */
	@media (hover: hover) {
		.row:hover:not([aria-current='true']) {
			background: var(--surface-selected);
		}
	}
	.row[aria-current='true'] {
		background: var(--choice-selected-background);
		box-shadow: inset 0 0 0 2px var(--focus);
	}
	.text {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.name {
		font-family: var(--font-character);
		font-weight: var(--font-character-weight);
		overflow-wrap: anywhere;
	}
	.check {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.25em;
		align-self: center;
	}
	.none-row {
		align-items: center;
		margin-bottom: var(--space-2);
	}
</style>
