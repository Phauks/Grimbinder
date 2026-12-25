<script lang="ts">
	import {
		alignmentLabel,
		gameRuleset,
		startsOn
	} from '#lib/features/reference/game-words.svelte.ts';
	import { untrack, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Alignment, Character, CharacterId } from '#lib/core/data/index.ts';
	import SharedPicker from '#lib/features/characters/CharacterPicker.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterSearchBox from '#lib/features/characters/CharacterSearchBox.svelte';
	import BluffTag from '#lib/features/bluffs/BluffTag.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { canBluffAs } from '#lib/core/data/ruleset/ports.ts';
	import { randomBluffs } from '#lib/features/bluffs/bluffs.ts';

	interface Props {
		/** The characters to choose from, in script order. */
		characters: readonly Character[];
		selected: CharacterId[];
		/** At most this many. */
		max: number;
		/** Accessible name of the list. */
		label: string;
		/** Characters in play: always marked, and choosable (the Storyteller decides). */
		inPlay?: ReadonlySet<CharacterId>;
		/** A chosen character in play is flagged as needing replacing (the Demon's bluffs). */
		warnInPlay?: boolean;
		/**
		 * Choosing characters not in play (the Demon's bluffs, "These characters are not in
		 * play"): only characters that can be bluffs (`canBluffAs`), a "Not in play only" toggle and setup's Random button,
		 * which never picks one in play. One picker for both (Trevor, 2026-10-18; good only
		 * and the toggle, 2026-10-19).
		 */
		notInPlay?: boolean;
		/**
		 * The toggle starts on (Trevor, 2026-10-20: the Demon's bluffs). Off for a set that may
		 * hold characters in play, such as the Lunatic's.
		 */
		hideInPlayFirst?: boolean;
		/**
		 * Lists only this alignment's characters, by character type, behind a switch that starts
		 * on: the Dreamer's other token is of the other alignment (Trevor, 2026-10-24). Off, every
		 * character is listed: the Storyteller decides.
		 */
		onlyAlignment?: Alignment;
		/** The places hold Demon bluffs, so each shows the Bluff badge (Trevor, 2026-10-29). */
		bluffs?: boolean;
		/**
		 * Characters to mark, never lock, with a note saying why: another set's bluffs already
		 * hold them (Trevor, 2026-10-30: the Demon's, while choosing a second set).
		 */
		marked?: { ids: ReadonlySet<CharacterId>; note: string };
		/** Beside the search, on its pinned line: a bluff set's name (Trevor, 2026-10-29). */
		beforeSearch?: Snippet;
	}

	let {
		characters,
		selected = $bindable(),
		max,
		label,
		inPlay,
		warnInPlay = false,
		notInPlay = false,
		hideInPlayFirst = true,
		onlyAlignment,
		bluffs = false,
		marked,
		beforeSearch
	}: Props = $props();

	// Read once: the Storyteller's own choice is kept while the picker is open.
	let hideInPlay = $state(untrack(() => hideInPlayFirst));
	let alignmentOnly = $state(true);
	let query = $state('');
	/** The search line's height, so the chosen places and each type's header pin under it. */
	let topHeight = $state(0);
	/** The chosen places' height: on phones each type's header pins under them too. */
	let pinnedHeight = $state(0);
	/** Those that can be bluffs only; with the toggle on, none in play unless already chosen. */
	const choices = $derived(
		(notInPlay
			? characters.filter(
					(c) =>
						canBluffAs(gameRuleset(), c.type) &&
						(!hideInPlay || !inPlay?.has(c.id) || selected.includes(c.id))
				)
			: characters
		).filter((c) => !onlyAlignment || !alignmentOnly || startsOn(c) === onlyAlignment)
	);

	/** A fresh random pick on every tap, from the characters listed. */
	function random() {
		selected = randomBluffs(
			choices.map((c) => c.id),
			inPlay ?? new Set(),
			max,
			Math.random
		);
	}

	const byId = $derived(new Map(characters.map((c) => [c.id, c])));
	const full = $derived(selected.length >= max);

	function toggle(id: CharacterId) {
		if (selected.includes(id)) selected = selected.filter((s) => s !== id);
		else if (max === 1) selected = [id];
		else if (!full) selected = [...selected, id];
	}

	/** The place's button removes its character. */
	const removeLabel = (character: Character, blocked: boolean | undefined) =>
		// eslint-disable-next-line grim/names-as-badges -- the button's spoken name, never shown; the row shows the token
		t(blocked ? 'show.removeInPlay' : 'show.remove', { name: character.name });

	/** Warned, never locked (Trevor's rule: the Storyteller can override anything). */
	function marker(character: Character): string | undefined {
		if (marked?.ids.has(character.id)) return marked.note;
		return inPlay?.has(character.id) ? t('show.inPlay') : undefined;
	}
</script>

<!--
	A place for each character that can be chosen, drawn like the list's rows; tapping one
	removes it (Trevor, 2026-10-18). Then the shared searchable character list.
-->
<div
	class="picker"
	style:--top-height="{topHeight}px"
	style:--pinned-height="{pinnedHeight}px"
	style:--places={max}
>
	<!--
		The search (and a set's name) on one line, pinned with the type being scrolled, so
		nothing that narrows the list moves (Trevor, 2026-10-29).
	-->
	<div class="top" bind:offsetHeight={topHeight}>
		{@render beforeSearch?.()}
		<span class="search"><CharacterSearchBox bind:query /></span>
	</div>
	<div class="columns">
		<!--
		Pinned so what is chosen stays in view (Trevor, 2026-10-18): on phones as one strip of small
		tokens (Trevor, 2026-10-30), and with room for two columns as rows on the left, the list on
		the right (Trevor, 2026-10-22).
	-->
		<div class="pinned" bind:offsetHeight={pinnedHeight}>
			{#if notInPlay}
				<div class="filter">
					<Toggle
						label={t('show.notInPlayOnly')}
						checked={hideInPlay}
						onChange={(checked) => (hideInPlay = checked)}
					/>
					<span class="ink"
						><IconButton icon="random" label={t('show.random')} onclick={random} /></span
					>
				</div>
			{/if}
			{#if onlyAlignment}
				<div class="filter">
					<Toggle
						label={t('show.teamOnly', { team: alignmentLabel(onlyAlignment) })}
						checked={alignmentOnly}
						onChange={(checked) => (alignmentOnly = checked)}
					/>
				</div>
			{/if}
			<!-- One place per character that can be chosen, kept while empty (Trevor, 2026-10-20). -->
			<ul class="slots" aria-label={t('show.chosen')}>
				{#each Array.from({ length: max }, (_, i) => selected[i]) as id, i (i)}
					{@const character = id ? byId.get(id) : undefined}
					{#if character}
						{@const blocked = warnInPlay && inPlay?.has(character.id)}
						<li data-blocked={blocked ? '' : undefined}>
							<CharacterPiece
								template="row"
								{character}
								note={blocked
									? t('show.inPlay')
									: marked?.ids.has(character.id)
										? marked.note
										: undefined}
								label={removeLabel(character, blocked)}
								onclick={() => toggle(character.id)}
							>
								{#snippet marks()}{#if bluffs}<BluffTag warn={blocked} />{/if}{/snippet}
							</CharacterPiece>
						</li>
					{:else}
						<li class="empty" aria-hidden="true"></li>
					{/if}
				{/each}
			</ul>
		</div>

		<div role="group" aria-label={label}>
			<SharedPicker
				characters={choices}
				mode={max === 1 ? 'single' : 'multi'}
				{selected}
				onSelect={toggle}
				max={max > 1 ? max : undefined}
				marker={inPlay || marked ? marker : undefined}
				contained={false}
				showSearch={false}
				bind:query
				pinTop="calc(var(--top-height) + var(--pinned-stack) - var(--space-1))"
			/>
		</div>
	</div>
</div>

<style>
	/* Lives in sheets, so it follows the sheet's colours rather than the page's. */
	.picker {
		container-type: inline-size;
		display: grid;
		gap: var(--space-2);
	}
	.top {
		position: sticky;
		/* The sheet body's top padding, so nothing shows above it while scrolling. */
		top: calc(-1 * var(--space-1));
		/* Over the chosen places and every type's header scrolling up under it. */
		z-index: var(--z-pinned-top);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-block: var(--space-1);
		background: var(--sheet-background);
	}
	/* A type's band reaches into the sheet's gutter (Collapsible), so what is pinned above
	   the list covers the gutter too, or a band scrolling under it shows at its ends (Trevor,
	   2026-11-02). */
	.top,
	.pinned {
		margin-inline: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
	}
	.search {
		flex: 1;
		min-width: 0;
	}
	.columns {
		/* One column: the chosen places sit above the list, so the type headers pin under them. */
		--pinned-stack: var(--pinned-height);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	/* Under the search line. */
	.pinned {
		position: sticky;
		top: calc(var(--top-height) - var(--space-1));
		/* Over each type's header scrolling up past it, which pins just below (Trevor,
		   2026-11-02: the Outsiders header slid over an empty place). */
		z-index: var(--z-pinned-bar);
		display: grid;
		gap: var(--space-2);
		padding-block: var(--space-1);
		background: var(--sheet-background);
	}
	/* The toggle, then Random beside it, as in setup. */
	.filter {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	/* The sheet is parchment: the button takes its ink colour. */
	.ink :global(.icon-button) {
		color: inherit;
	}
	/* Every place is one size whatever is in it, so choosing never moves the list (Trevor,
	   2026-10-20). Phones: side by side, token and name only, so the pinned strip leaves the
	   list room (Trevor, 2026-10-30: full rows left it one character). */
	.slots {
		--character-ring: 2.6em;
		font-size: 0.8em;
		/* The token and the row's own padding round it, so the ring is never cut off. */
		--slot-height: calc(
			var(--character-ring) * var(--character-ring-scale, 1) + 2 * var(--space-1)
		);
		display: grid;
		grid-template-columns: repeat(var(--places), minmax(0, 1fr));
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.slots li {
		display: flex;
		min-width: 0;
		height: var(--slot-height);
	}
	.slots :global(.ring-row) {
		height: 100%;
		overflow: hidden;
	}
	/* The strip: token and name, with no room for the Bluff badge beside a name. */
	@container not (min-width: 36rem) {
		.slots :global(.marks),
		.slots :global(.note),
		.slots :global(.ring-ability) {
			display: none;
		}
		.slots :global(.band) {
			padding-right: var(--space-2);
		}
	}
	.slots li[data-blocked] :global(.ring-row) {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	.empty {
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
	}
	/* Tablets and wider: the chosen places down the left, the list on the right, each place
	   tall enough for more of its ability (Trevor, 2026-10-22). */
	@container (min-width: 36rem) {
		.columns {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			align-items: start;
		}
		/* Beside the list: the type headers pin straight under the search line. */
		.columns {
			--pinned-stack: 0px; /* px-ok: a zero length in calc() needs a unit */
		}
		/* Its own column, beside the list's bands rather than over them. */
		.pinned {
			margin-inline: 0;
			padding-inline: 0;
		}
		/* Rows down the left: the band and the start of the ability. */
		.slots {
			--slot-lines: 3;
			--character-ring: 4.4em;
			--slot-height: calc(2 * var(--space-1) + 1.7em + var(--slot-lines) * 1.35em);
			font-size: 1em;
			grid-template-columns: minmax(0, 1fr);
		}
		.slots :global(.ring-ability) {
			display: -webkit-box;
			min-height: 0;
			padding-top: 0;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: var(--slot-lines);
			line-clamp: var(--slot-lines);
		}
	}
</style>
