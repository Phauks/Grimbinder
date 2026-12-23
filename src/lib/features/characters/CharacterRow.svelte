<script lang="ts">
	import { characterTone, startsOn } from '#lib/features/reference/game-words.svelte.ts';
	import { splitSetupNote } from '#lib/core/text/setup-note.ts';
	import { isCustomCharacter } from '#lib/core/data/character-type.ts';
	import SetupNote from './SetupNote.svelte';
	import type { Snippet } from 'svelte';
	import { type Alignment, type Character, type PlayerName } from '#lib/core/data/index.ts';
	import PlayerHalf from './PlayerHalf.svelte';
	import type { RowMarker } from './character-templates.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { FALLBACK_ICON_URL, iconUrl } from './icon-url.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';

	/**
	 * One character as every list shows it: its icon in a ring of its alignment's colour, a
	 * band of that colour carrying the name out of the ring's top, the ability under the band
	 * (Trevor, 2026-10-28: the script's look, then every list's). The one row for script
	 * sheets, the picker, character selection, the bluffs and the day's abilities, so a list of
	 * chosen characters looks like the list they were chosen from. The band and ability are a
	 * button when it has `onclick`, otherwise read-only.
	 *
	 * A choosable row has one hover: ring, text, marks and `end` controls alike (Trevor,
	 * 2026-10-20). Marks and controls keep fixed places, so choosing never moves the name or
	 * the ability. A homebrew character (one without an edition) gets a Custom tag after its name.
	 */
	interface Props {
		/** The character; or `marker` for a night step that isn't one. */
		character?: Character;
		marker?: RowMarker;
		/** The ability as the host draws it (rules terms underlined); defaults to plain text. */
		ability?: Snippet;
		/** The ring's alignment when it isn't the type's own (a seat's evil Townsfolk). */
		alignment?: Alignment;
		/**
		 * The ring is its own button that opens the character's page: `true` opens it here,
		 * a function opens it its own way. It never chooses the character.
		 */
		info?: boolean | ((character: Character) => void);
		/** On the band, at its end; never adds a line. */
		note?: string;
		/** The seat's player, the half that ends the band, as the badge's (PlayerHalf). */
		playerName?: PlayerName;
		/** Keep the note's place even when there is none, so rows line up. */
		withNote?: boolean;
		/** Ends the band with the tick (the picker's chosen mark). */
		withCheck?: boolean;
		checked?: boolean;
		/** Multi choice: aria-pressed, drawn as chosen. */
		pressed?: boolean;
		/** Single choice: aria-current, drawn as chosen. */
		current?: boolean;
		disabled?: boolean;
		/**
		 * Drawn as disabled but still choosable: the host asks before going ahead (a jinx says
		 * it can't be in play, warn never lock).
		 */
		faded?: boolean;
		/** Not on the script: a dashed edge. */
		dashed?: boolean;
		/** Accessible name; defaults to the name and any note. */
		label?: string;
		describedby?: string;
		/** Right after the name, on the band (an off-script tag). */
		afterName?: Snippet;
		/** At the band's end. */
		marks?: Snippet;
		/**
		 * Buttons on the band, just before its marks (the copies' − and +, Trevor
		 * 2026-12-17). They sit over the band, outside the row's own button, and the band keeps
		 * their room, so the name never runs under them.
		 */
		bandControls?: Snippet;
		/** Inside the main button, for visually hidden descriptions. */
		hidden?: Snippet;
		/** Controls under the band's end, beside the ability (bluff, lock, Add another). */
		end?: Snippet;
		/** Under the ability, inside the row (the day's state sentence). */
		children?: Snippet;
		/**
		 * The ability under the band; off, the row is the name on its band beside the ring
		 * (Trevor, 2026-11-02: the same piece with the ability turned off). Use Character's
		 * `name` template.
		 */
		showAbility?: boolean;
		/** Runs its list's width; off, only as wide as it needs (the night order). */
		fullWidth?: boolean;
		/**
		 * The host's own data on the band's line, after the band and outside its colour (a
		 * night step's count, a ⋯), so the band only ever shows the character.
		 */
		aside?: Snippet;
		onclick?: () => void;
	}

	let {
		character,
		marker,
		ability,
		alignment,
		info,
		note,
		withNote = false,
		playerName,
		withCheck = false,
		checked = false,
		pressed,
		current,
		disabled = false,
		faded = false,
		dashed = false,
		label,
		describedby,
		afterName,
		marks,
		bandControls,
		hidden,
		end,
		children,
		showAbility = true,
		fullWidth = true,
		aside,
		onclick
	}: Props = $props();

	const tokenAlignment = $derived(character ? (alignment ?? startsOn(character)) : undefined);
	const chosen = $derived(pressed === true || current === true);
	// The ring and band's colour, as the character's badge has it.
	const team = $derived(
		(character ? characterTone(character, alignment) : marker?.team) ?? 'neutral'
	);
	const icon = $derived(character ? iconUrl(character, tokenAlignment) : undefined);
	const name = $derived(character?.name ?? marker?.name ?? '');
	const hasInfo = $derived(character ? !!info : !!marker?.info);
	/** The end controls' width: the ability leaves them room under the band. */
	let endWidth = $state(0);
	/** The band controls' width, kept free on the band, and the marks' width they sit before. */
	let bandControlsWidth = $state(0);
	let marksWidth = $state(0);
	// The character's page, downloaded and made on first use.
	let infoUsed = $state(false);
	let infoOpen = $state(false);
	function openInfo() {
		if (!character) return marker?.info?.();
		if (typeof info === 'function') return info(character);
		infoUsed = true;
		infoOpen = true;
	}
</script>

{#snippet ringIcon()}
	{#if marker && !character}{@render marker.picture()}{:else if character && icon}<img
			src={icon}
			alt=""
			referrerpolicy="no-referrer"
			{@attach iconFallback(FALLBACK_ICON_URL)}
		/>{/if}
{/snippet}

{#snippet ringText()}
	{#if hidden}{@render hidden()}{/if}
	<span class="band">
		<!-- eslint-disable-next-line grim/names-as-badges -- the band is the character's badge; its icon is in the ring -->
		<span class="band-name">{name}</span>
		{#if character && isCustomCharacter(character)}<span class="custom" data-testid="custom-tag"
				>{t('characters.custom')}</span
			>{/if}
		{#if afterName}{@render afterName()}{/if}
		{#if withNote || note}<span class="note">{note ?? ''}</span>{/if}
		{#if bandControls}<span class="band-room" style:width="{bandControlsWidth}px"></span>{/if}
		{#if marks || withCheck}<span class="marks" aria-hidden="true" bind:offsetWidth={marksWidth}
				>{#if marks}{@render marks()}{/if}{#if withCheck}<span class="check"
						>{#if checked}<Icon name="check" />{/if}</span
					>{/if}</span
			>{/if}
		{#if playerName}<PlayerHalf name={playerName} {team} />{/if}
	</span>
	<!-- A marker step's own text takes the ability's place (Trevor, 2026-11-05). -->
	{#if showAbility && (character || ability)}<span class="ring-ability">
			{#if ability}{@render ability()}{:else}{@const split = splitSetupNote(
					character?.ability ?? ''
				)}{split.text}{#if split.setup}<SetupNote>{split.setup}</SetupNote>{/if}{/if}
		</span>{/if}
	{#if children}<span class="ring-below">{@render children()}</span>{/if}
{/snippet}

<div
	class="ring-row"
	data-team={team}
	data-type={character?.type}
	data-character-id={onclick ? undefined : character?.id}
	data-chosen={chosen ? '' : undefined}
	data-dashed={dashed ? '' : undefined}
	data-disabled={disabled || faded ? '' : undefined}
	data-interactive={onclick ? '' : undefined}
	data-name-only={showAbility ? undefined : ''}
	data-fit={fullWidth ? undefined : ''}
	data-aside={aside ? '' : undefined}
	style:--ring-end={end ? `${endWidth}px` : undefined}
>
	{#if hasInfo}
		<button
			type="button"
			class="ring info"
			aria-haspopup="dialog"
			aria-label={marker?.infoLabel ?? t('picker.characterInfo', { name })}
			onclick={openInfo}>{@render ringIcon()}</button
		>
	{:else}
		<span class="ring">{@render ringIcon()}</span>
	{/if}
	{#if onclick}
		<button
			type="button"
			class="main ring-main"
			data-character-id={character?.id}
			aria-label={label ?? (note ? `${name}, ${note}` : name)}
			aria-pressed={pressed}
			aria-current={current ? 'true' : undefined}
			aria-describedby={describedby}
			{disabled}
			{onclick}>{@render ringText()}</button
		>
	{:else}
		<div class="ring-main">{@render ringText()}</div>
	{/if}
	{#if bandControls}<span
			class="band-controls"
			style:--marks-width="{marks || withCheck ? marksWidth : 0}px"
			data-marks={marks || withCheck ? '' : undefined}
			bind:offsetWidth={bandControlsWidth}>{@render bandControls()}</span
		>{/if}
	{#if end}<span class="end" bind:offsetWidth={endWidth}>{@render end()}</span>{/if}
	{#if aside}<span class="aside">{@render aside()}</span>{/if}
</div>
{#if infoUsed && character}{#await import('./CharacterDialog.svelte') then { default: CharacterDialog }}<CharacterDialog
			bind:open={infoOpen}
			{character}
			alignment={tokenAlignment}
		/>{/await}{/if}

<style>
	/*
	 * A script's own (homebrew) character, tagged after its name (Trevor, 2026-11-02): an
	 * outlined pill in the band's own text colour, so it suits every team's band.
	 */
	.custom {
		flex: none;
		padding: 0 0.5em;
		border: 0.0625rem solid currentColor;
		border-radius: var(--radius-full);
		font-family: var(--font-control);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: calc(1.3 * var(--line-spacing));
		white-space: nowrap;
	}
	.note {
		flex: 0 1 auto;
		min-width: 0;
		margin-left: auto;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.marks {
		display: flex;
		align-items: center;
		font-weight: 700;
	}
	.check {
		display: grid;
		place-items: center;
		width: 1.25em;
		height: 1lh;
	}
	.check :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}
	.end {
		display: flex;
		flex: none;
		align-items: stretch;
	}
	/*
	 * The ring look: the ring over the start of its text, which holds the band and the
	 * ability beside the ring under the band. The ring is as tall as the name and two lines of
	 * ability; a host may set --character-ring smaller (a printed compact sheet), and
	 * --character-ring-scale to size it (a printed side's Icon size).
	 */
	.ring-row {
		--ring: calc(var(--character-ring, 4.4em) * var(--character-ring-scale, 1));
		position: relative;
		/* The ring's z-index stays inside the row, under a sticky header scrolling over it. */
		isolation: isolate;
		display: grid;
		grid-template-columns: var(--ring) minmax(0, 1fr) auto;
		width: 100%;
		min-height: var(--ring);
	}
	/* Only as wide as its name and ability need, never past its space. */
	.ring-row[data-fit] {
		width: fit-content;
		max-width: 100%;
	}
	/* The host's place on the band's line, past the end controls' column. */
	.ring-row[data-aside] {
		grid-template-columns: var(--ring) minmax(0, 1fr) auto auto;
	}
	.ring-row[data-aside] .ring-main {
		grid-column: 1 / 4;
	}
	.aside {
		display: flex;
		grid-row: 1;
		grid-column: 4;
		align-items: center;
		align-self: start;
		gap: var(--space-1);
		min-height: 1.7em;
		padding-inline-start: var(--space-2);
	}
	.ring {
		z-index: var(--z-above);
		display: grid;
		grid-row: 1;
		grid-column: 1;
		align-self: start;
		place-items: center;
		width: var(--ring);
		height: var(--ring);
		box-sizing: border-box;
		padding: 0;
		border: calc(var(--ring) * 0.07) solid var(--team);
		border-radius: 50%;
		background: var(--token-face);
		forced-color-adjust: none;
		color: inherit;
		font: inherit;
		touch-action: manipulation;
		/* The icon's corners run under the team colour, never over it (Trevor, 2026-12-23). */
		overflow: hidden;
	}
	button.ring {
		cursor: pointer;
	}
	/*
	 * A choosable row without its own info button: the ring lets a tap through to the row's
	 * button under it, so tapping the icon chooses the row like the rest of it (Trevor,
	 * 2026-11-15: a tap on the icon of "This character is" did nothing).
	 */
	.ring-row[data-interactive] span.ring {
		pointer-events: none;
	}
	.ring img {
		width: 88%;
		height: 88%;
	}
	/*
	 * Runs under the ring, so the band can start at the ring's middle, and over the end
	 * controls, so the band runs the row's full width (Trevor, 2026-10-28).
	 */
	.ring-main {
		display: grid;
		grid-row: 1;
		grid-column: 1 / -1;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		gap: 0;
		align-content: start;
		min-width: 0;
	}
	button.ring-main {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	button.ring-main:disabled {
		cursor: default;
	}
	/* From the ring's middle to the text's end, so it leaves the ring's top. */
	.band {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		height: 1.7em;
		margin-left: calc(var(--ring) / 2);
		padding: 0 var(--space-3) 0 calc(var(--ring) / 2 + var(--space-2));
		border-radius: 0 var(--radius-full) var(--radius-full) 0;
		background: var(--team);
		forced-color-adjust: none;
		color: var(--on-team);
	}
	.band-name {
		min-width: 0;
		overflow: hidden;
		font-family: var(--font-character);
		font-weight: var(--font-character-weight);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.band .marks {
		height: auto;
		margin-left: auto;
	}
	/*
	 * The seat's player ends the band, the same half as the badge's, full height and flush
	 * with its round end (Trevor, 2026-11-02: one part for both).
	 */
	.band > :global(.player-half) {
		margin: 0 calc(-1 * var(--space-3)) 0 auto;
		font-size: 1em;
	}
	.band .note ~ :global(.player-half),
	.band .marks ~ :global(.player-half) {
		margin-left: 0;
	}
	/* After a note the marks follow it at the band's end. */
	.band .note + .marks {
		margin-left: 0;
	}
	/* The band controls' room starts the band's end; the marks follow it. */
	.band-room {
		flex: none;
		margin-left: auto;
	}
	/* After a note both follow it: a second auto margin would leave the note midway along the
	   band (Trevor, 2026-12-23: "In play placed weird"). */
	.band .note ~ .band-room,
	.band .band-room + .marks {
		margin-left: 0;
	}
	/*
	 * Over the band's room, on its line: from the row's end, past the band's end padding and
	 * its marks with the gap before them.
	 */
	.band-controls {
		position: relative;
		z-index: var(--z-above);
		display: flex;
		grid-row: 1;
		grid-column: 2 / 4;
		align-items: center;
		align-self: start;
		justify-self: end;
		height: 1.7em;
		margin-inline-end: calc(var(--space-3) + var(--marks-width));
		color: var(--on-team);
	}
	.band-controls[data-marks] {
		margin-inline-end: calc(var(--space-3) + var(--marks-width) + var(--space-2));
	}
	/* Always two lines' room, even for a short ability, so every row is the same height
	   (Trevor, 2026-10-28), on screen and in print. */
	.ring-ability {
		display: block;
		min-height: calc(2 * 1.35em);
		padding: var(--space-1) var(--ring-end, 0) 0 calc(var(--ring) + var(--space-2));
		font-family: var(--font-ability);
		line-height: calc(1.35 * var(--line-spacing));
	}
	.ring-below {
		display: block;
		min-width: 0;
		padding-inline: calc(var(--ring) + var(--space-2)) var(--ring-end, 0);
	}
	/*
	 * Chosen, as the box look draws it: a tint and a ring of the focus colour, drawn above the
	 * row so no hover paints over it. Every choosable row keeps the same inset, so choosing
	 * moves nothing.
	 */
	.ring-row[data-interactive] {
		padding: var(--space-1);
		border-radius: var(--radius-md);
	}
	@media (hover: hover) {
		.ring-row[data-interactive]:not([data-disabled]):not([data-chosen]):hover {
			background: var(--surface-selected);
		}
	}
	.ring-row[data-chosen] {
		background: var(--choice-selected-background);
	}
	.ring-row[data-chosen]::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 2px var(--focus);
		pointer-events: none;
	}
	.ring-row[data-dashed] {
		outline: 2px dashed var(--border);
		outline-offset: -2px;
	}
	.ring-row[data-disabled] {
		opacity: 0.55;
	}
	/*
	 * Under the band, beside the ability, one above the other so they take one control's
	 * width from the ability: the band runs over them (Trevor, 2026-10-28).
	 */
	.ring-row > .end {
		z-index: var(--z-above);
		flex-direction: column;
		grid-row: 1;
		grid-column: 3;
		margin-top: 1.7em;
	}
	/* They share the ability's height; a third (Duplicate Characters' add) makes the row a
	   little taller rather than letting them overlap. */
	.ring-row > .end > :global(*) {
		flex: 1 1 0;
		min-height: 1.25em;
	}
	.ring-row > .end > :global(:last-child) {
		border-radius: 0 0 var(--radius-md) 0;
	}
	.ring-row[data-team='good'] {
		--team: var(--good);
		--on-team: var(--on-good);
	}
	.ring-row[data-team='evil'] {
		--team: var(--evil);
		--on-team: var(--on-evil);
	}
	/* Half good, half evil, as its badge and token are. */
	.ring-row[data-team='traveller'] {
		--team: var(--good);
		--on-team: var(--on-good);
	}
	.ring-row[data-team='traveller'] .band {
		background: linear-gradient(to right, var(--good) 50%, var(--evil) 50%);
		forced-color-adjust: none;
	}
	.ring-row[data-team='traveller'] .ring {
		border-color: var(--good) var(--evil) var(--evil) var(--good);
	}
	.ring-row[data-team='fabled'] {
		--team: var(--fabled);
		--on-team: var(--on-fabled);
	}
	.ring-row[data-team='loric'] {
		--team: var(--loric);
		--on-team: var(--on-loric);
	}
	/* A step for no team (Dusk, Dawn): the muted text's colour, so it shows on any surface. */
	.ring-row[data-team='neutral'] {
		--team: var(--on-surface-muted);
		--on-team: var(--surface);
	}
</style>
