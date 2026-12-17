<script lang="ts">
	import { onMount } from 'svelte';
	import {
		defaultAlignment,
		type Alignment,
		type Character,
		type CharacterId,
		type CharacterName,
		type PlayerName
	} from '#lib/core/data/index.ts';
	import PlayerHalf from './PlayerHalf.svelte';
	import { FALLBACK_ICON_URL, iconUrl } from './icon-url.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';
	import CharacterDialog from './CharacterDialog.svelte';
	import { prefetchWikiPage } from './wiki-page.svelte.ts';
	import { loadOfficialData, officialData } from './game-data.svelte.ts';
	import { contextCharacters, shownCharacter } from './character-context.ts';

	interface Props {
		characterId: CharacterId;
		/** The seat's alignment; defaults from the character's type. */
		alignment?: Alignment;
		/**
		 * Shown after the role when the seat has a name: one pill in two halves of the same
		 * height, the character in its colour then the name in the seat pill's, the character's
		 * colour running round the name as its edge (Trevor, 2026-11-02: look 1, "keep the
		 * border ... color of the character").
		 */
		playerName?: PlayerName;
		/** The words as written ("Village Idiots"); defaults to the character's name. */
		text?: CharacterName;
		/**
		 * The character itself (homebrew from a loaded script); otherwise looked up by id, in
		 * the game's characters when a parent gave them (`provideCharacters`), then TPI's.
		 */
		character?: Character;
		/**
		 * False inside another button (a seat to choose, a claim to change): the badge is
		 * drawn the same but is not a button of its own, so tapping it taps the parent.
		 */
		interactive?: boolean;
		/**
		 * One half of a joined pair (a jinx's two characters, JinxNote): the inner edge is
		 * square, and the end half mirrors so its icon sits on the outside.
		 */
		joined?: 'start' | 'end';
	}

	let {
		characterId,
		alignment,
		playerName,
		text,
		character: given,
		interactive: tappable = true,
		joined
	}: Props = $props();
	// Inside this character's own details, its badge would only open them again: it brings
	// those details back into view instead (Trevor, 2026-10-20).
	const shown = shownCharacter();
	const own = $derived(shown?.id() === characterId);
	const interactive = $derived(tappable && !own);
	let open = $state(false);
	// The dialog is only created on first tap: pages like /reference show hundreds of badges.
	let used = $state(false);

	onMount(() => void loadOfficialData());

	const gameCharacters = contextCharacters();
	const character = $derived(
		given ?? gameCharacters?.()?.get(characterId) ?? officialData.current?.byId.get(characterId)
	);
	// A Traveller with no alignment yet is half good, half evil, like its token (blue on the
	// left, red on the right, as in TPI's Traveller icons). Once set, it takes that colour.
	const team = $derived(
		alignment ??
			(character
				? (defaultAlignment(character.type) ??
					(character.type === 'traveller' ||
					character.type === 'fabled' ||
					character.type === 'loric'
						? character.type
						: 'neutral'))
				: 'neutral')
	);
	const icon = $derived(character && iconUrl(character, alignment));
	const fallback = $derived(character && FALLBACK_ICON_URL);
	const label = $derived(text ?? character?.name ?? characterId);
</script>

{#snippet face()}
	<!-- Fixed-size icon slot so the badge never changes size when data or icons arrive. -->
	<span class="icon"
		>{#if icon}<img
				src={icon}
				alt=""
				width="28"
				height="28"
				referrerpolicy="no-referrer"
				{@attach iconFallback(fallback)}
			/>{/if}</span
	>
	<span class="name"><span class="trim">{label}</span></span>
	{#if playerName}<PlayerHalf name={playerName} {team} />{/if}
{/snippet}

{#if interactive}<button
		type="button"
		class="badge"
		class:paired={!!playerName}
		data-team={team}
		data-character-id={characterId}
		data-joined={joined}
		aria-haspopup="dialog"
		onpointerenter={() => character && prefetchWikiPage(character)}
		onpointerdown={() => character && prefetchWikiPage(character)}
		onfocus={() => character && prefetchWikiPage(character)}
		onclick={() => {
			used = true;
			open = true;
		}}>{@render face()}</button
	>{:else if tappable && own}<button
		type="button"
		class="badge"
		class:paired={!!playerName}
		data-team={team}
		data-character-id={characterId}
		data-joined={joined}
		data-own=""
		onclick={() => shown?.focus()}>{@render face()}</button
	>{:else}<span
		class="badge still"
		class:paired={!!playerName}
		data-team={team}
		data-character-id={characterId}
		data-joined={joined}>{@render face()}</span
	>{/if}{#if character && interactive}
	{#if used}<CharacterDialog bind:open {character} {alignment} />{/if}
{/if}

<style>
	/*
	 * One design everywhere (Trevor, 2026-10-20: "We should only have one character inline
	 * design"): a pill sized to sit inside a line of text, so it never makes the line taller
	 * (Trevor, 2026-10-16: names sat high and crowded the underlined word above). It grows with
	 * Theme > Character tokens' name badge, text and icon sizes, each its own setting (Trevor,
	 * 2026-10-18), and the tap area still reaches 44px.
	 */
	.badge {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		--badge-h: max(
			calc(1.3em * var(--inline-name-badge, 1)),
			calc(1.1em * var(--inline-name-icon, 1) + 0.2em),
			calc(1.3em * var(--inline-name-text, 1))
		);
		height: var(--badge-h);
		/* Overrides the 44px minimum every button gets; ::before keeps the tap area. */
		min-height: 0;
		max-width: 100%;
		padding: 0 calc(0.5em * var(--inline-name-badge, 1)) 0 0;
		border: 0;
		border-radius: var(--radius-full);
		font: inherit;
		font-size: 0.92em;
		font-weight: 600;
		line-height: 1;
		/* Centred on the text's x-height, not sitting on the baseline (which lifts it). */
		vertical-align: middle;
		cursor: pointer;
		--badge-fill: var(--surface-raised);
		/*
		 * The icon's face colour also fills the pill under the disc's outer half, so the pill's
		 * rounded end is drawn by one edge, not two curves on top of each other: where two
		 * anti-aliased curves meet, the fill behind shows through as a thin line (Trevor,
		 * 2026-11-05; badge-seams.e2e.ts).
		 */
		background:
			linear-gradient(var(--badge-face), var(--badge-face)) left / calc(var(--badge-h) / 2) 100%
				no-repeat,
			var(--badge-fill);
		--badge-face: var(--token-face, var(--on-surface));
		color: var(--on-surface);
		/* The buttons' 1px edge, so a type colour never blends into the surface behind it
		   (Trevor, 2026-10-22; button-edges.e2e.ts). */
		box-shadow: var(--button-ring);
	}
	/* The tap area reaches the 44px minimum without making the line taller. */
	.badge::before {
		content: '';
		position: absolute;
		inset: calc((var(--badge-h) - var(--tap-target)) / 2) 0;
	}
	.badge.still {
		cursor: inherit;
	}
	.badge[data-team='good'] {
		--badge-fill: var(--good);
		color: var(--on-good);
	}
	.badge[data-team='evil'] {
		--badge-fill: var(--evil);
		color: var(--on-evil);
	}
	/* --on-good reads on both halves (badge-colours.test.ts). */
	.badge[data-team='traveller'] {
		--badge-fill: linear-gradient(to right, var(--good) 50%, var(--evil) 50%);
		color: var(--on-good);
	}
	/* Fabled and Loric in their own colours, like the other types (Trevor, 2026-10-18). */
	.badge[data-team='fabled'] {
		--badge-fill: var(--fabled);
		color: var(--on-fabled);
	}
	.badge[data-team='loric'] {
		--badge-fill: var(--loric);
		color: var(--on-loric);
	}
	/*
	 * A joined pair reads as one split badge (Trevor picked it for jinxes, 2026-11-02), drawn
	 * like a single badge (Trevor, 2026-11-05: it looked different from one character on its
	 * own): the same edge runs round each half, so the pair's outer edge is a single badge's
	 * and the two edges meet as the line between the halves. Each half squares its inner
	 * corners and still opens its own character.
	 */
	.badge[data-joined] {
		min-width: 0;
		flex: 0 1 auto;
	}
	.badge[data-joined='start'] {
		border-radius: var(--radius-full) 0 0 var(--radius-full);
	}
	.badge[data-joined='end'] {
		flex-direction: row-reverse;
		border-radius: 0 var(--radius-full) var(--radius-full) 0;
		padding: 0 0 0 calc(0.5em * var(--inline-name-badge, 1));
		background-position:
			right,
			0 0;
	}
	/*
	 * The icon's disc fills the pill's rounded left end, as tall as the pill, so its curve is the
	 * pill's own (Trevor, 2026-11-02: "conforms to the shape of the pill"). Settings' icon size
	 * still sizes the picture inside it.
	 */
	.icon {
		display: inline-grid;
		place-items: center;
		align-self: stretch;
		width: var(--badge-h);
		flex: none;
		border-radius: 50%;
		background: var(--token-face, var(--on-surface));
		overflow: hidden;
	}
	.icon img {
		width: min(calc(0.85 * var(--badge-h)), calc(0.95em * var(--inline-name-icon, 1)));
		height: min(calc(0.85 * var(--badge-h)), calc(0.95em * var(--inline-name-icon, 1)));
	}
	/* The pill's edge drawn over the icon and both halves, so it runs round the whole pill. */
	.badge::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: var(--button-ring);
		pointer-events: none;
	}
	/*
	 * The badge has a fixed height in the line, so its name never wraps. In a space narrower
	 * than the name (History's Characters table on a phone) it ends in "…" inside the pill
	 * rather than running past it.
	 */
	.name {
		display: inline-flex;
		align-items: center;
		min-width: 0;
	}
	/*
	 * Centred on the letters, not the font's line box (Trevor, 2026-11-02: "better center
	 * names"): trimmed to cap height and baseline, which every font in Settings shares, with
	 * the same room added back above and below so the box stays centred and descenders are
	 * not clipped. A browser without text-box keeps the line box, as before.
	 */
	.trim {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-box: trim-both cap alphabetic;
		padding-block: 0.3em;
		margin-block: -0.3em; /* overlap-ok: an inline badge, kept inside the line height */
	}
	.name {
		font-family: var(--font-character);
		font-weight: var(--font-character-weight);
		font-size: calc(1em * var(--inline-name-text, 1));
	}
	/*
	 * With a player: a capsule split straight across (Trevor, 2026-11-02: "color should split
	 * the token, like a pill"), the character in its colour, then the name on a pale tint of
	 * that colour in a dark shade of it; both halves full height.
	 */
	.badge.paired {
		gap: 0;
		padding-right: 0;
	}
	.paired .name {
		align-self: stretch;
		padding: 0 0.45em 0 0.25em;
	}
</style>
