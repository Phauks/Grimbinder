<script lang="ts">
	import { symbolCharacter, symbolNumber, type SymbolColour } from '#lib/core/model/index.ts';
	import { contextCharacters } from '#lib/features/characters/character-context.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { symbolColourCss } from './symbol-colour.ts';
	import { isFixedLabel } from '#lib/core/rules/reminders/reminder-movement.ts';
	import type { Alignment, Character, ReminderLabel } from '#lib/core/data/index.ts';
	import { FALLBACK_ICON_URL, reminderIconUrl } from '#lib/features/characters/icon-url.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';
	import { swallowNextClick } from '#lib/ui/tap.ts';
	import { fitLabel } from '#lib/ui/fit-label.ts';
	import { fitLines } from '#lib/ui/fit-lines.ts';
	import IconGlyph from '#lib/ui/icons/IconGlyph.svelte';
	import { ICON_SETS, withWeight } from '#lib/ui/icons/catalogue.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { resolveIconSet } from '#lib/ui/preferences.ts';
	import { shownReminderSize } from '#lib/ui/seating/last-board.svelte.ts';
	import {
		gameRuleType,
		gameTeamTone,
		gameTypeTone,
		reminderWord
	} from '#lib/features/reference/game-words.svelte.ts';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';

	/**
	 * A reminder token on the board, as in the physical grimoire: a round parchment token
	 * with its character's icon and its words. Tap opens the seat; drag moves it to another
	 * seat (the parent decides where it lands).
	 */
	interface Props {
		label: ReminderLabel;
		character: Character | undefined;
		/** Diameter in px; left out, the board's size for it, never under the tap target (off the board). */
		size?: number;
		/**
		 * Alignment of the player whose character put the token down: the icon is drawn in
		 * its colour, so a turned-evil good player's reminders are red (Trevor, 2026-10-16).
		 */
		alignment?: Alignment;
		/** "+3" style overflow marker instead of a token. */
		more?: number;
		/**
		 * The generic reminder: a blank token, a dashed ring while it has no symbol (look C),
		 * `label` its optional text.
		 */
		infinite?: boolean;
		/** The generic reminder's own symbol, an icon id or an emoji (Trevor, 2026-10-19: per token). */
		symbol?: string;
		/** Its symbol's colour (Trevor, 2026-10-20); none is the reminder's ink. */
		symbolColour?: SymbolColour;
		/** Its icon symbol drawn filled (Trevor, 2026-10-23: per token). */
		symbolFill?: boolean;
		/**
		 * A generic copy of this character's reminder (Trevor, 2026-10-27): its art, drawn while
		 * the token has no symbol of its own.
		 */
		art?: Character;
		/**
		 * The player's character whose own copy this is, when they have its ability besides
		 * their own (M68, Trevor 2026-11-06, option A): their icon in the token's corner, as the
		 * seat pill shows a held ability (`reminderPlacing`).
		 */
		holder?: Character;
		disabled?: boolean;
		/** What a screen reader says for it, when tapping it does something else (opens its actions). */
		ariaLabel?: string;
		/** The id of words that say more about it: whose seat it is on. */
		describedBy?: string;
		/** In hand, waiting for the seat it goes on; left out where tapping it does something else. */
		pressed?: boolean;
		/**
		 * Left out, the token is only a picture of itself (a list of a character's tokens), so
		 * it can sit inside a button of its own (Trevor, 2026-10-30: tokens, not chips, outside
		 * a sentence).
		 */
		onTap?: () => void;
		/**
		 * A right-click or the menu key (Trevor, 2026-10-30): its actions. A touch's long press
		 * stays a hold that picks it up, so it opens nothing.
		 */
		onMenu?: () => void;
		/** Pointer position in client px while dragging; `end` true when released. */
		onDrag?: (x: number, y: number, end: boolean) => void;
		onCancel?: () => void;
		/**
		 * In a row that scrolls sideways (the reminder bank): a quick, nearly level move scrolls
		 * the row (Trevor, 2026-10-17); a steeper one, or one after a short hold, picks the
		 * token up (Trevor, 2026-10-19).
		 */
		panX?: boolean;
	}

	let {
		label: written,
		character,
		size: given,
		alignment,
		more,
		infinite = false,
		symbol = '',
		symbolColour,
		symbolFill = false,
		art,
		holder,
		disabled = false,
		ariaLabel,
		describedBy,
		pressed,
		onTap,
		onMenu,
		onDrag,
		onCancel,
		panX = false
	}: Props = $props();

	/** Its words as the reader sees them; what it is stays the label its script gives it. */
	const label = $derived(reminderWord(character, written));
	const appearance = $derived(preferences.current.tokenAppearance);
	const size = $derived(
		given ??
			shownReminderSize(appearance, {
				width: innerWidth.current ?? 0,
				height: innerHeight.current ?? 0
			})
	);
	// The owner's icon, always in the owner's alignment (Trevor, 2026-10-23).
	const src = $derived(character ? reminderIconUrl(character, alignment) : undefined);
	// A character's icon as its symbol (Trevor, 2026-11-10), from the game's characters or,
	// off a game, the official ones.
	const characters = contextCharacters();
	const iconOf = $derived(symbolCharacter(symbol));
	const iconCharacter = $derived(
		iconOf && (characters?.()?.get(iconOf) ?? officialData.current?.byId.get(iconOf))
	);
	const artSrc = $derived(
		iconCharacter
			? reminderIconUrl(iconCharacter, undefined)
			: art && !symbol
				? reminderIconUrl(art, undefined)
				: undefined
	);
	const holderSrc = $derived(holder ? reminderIconUrl(holder, alignment) : undefined);
	// A number token's number (plan M35), or the bank's # token's #.
	const shownNumber = $derived(symbol === '#' ? '#' : symbolNumber(symbol));
	// Wrapped words as wide as their longest line (Trevor, 2026-10-23), measured again when
	// anything that lays them out changes.
	const fitWords = $derived(
		fitLines(
			label,
			size,
			appearance.reminderLabelWidth,
			appearance.reminderLabelWrap,
			appearance.reminderScale
		)
	);
	// At a large text size the words shrink rather than being cut ("Poiso…").
	const fitText = $derived(
		fitLabel(
			label,
			size,
			appearance.reminderLabelWidth,
			appearance.reminderLabelWrap,
			appearance.reminderScale,
			preferences.current.textScale
		)
	);
	// A token that stays where it was first put (its character's `reminderMovement.fixed`) has
	// its word band filled in its team colour (Trevor, 2026-11-02), wherever it is drawn: on the
	// board, in the bank, held, in a dialog (Trevor, 2026-11-03: one framework).
	const fixed = $derived(!infinite && !more && !!character && isFixedLabel(character, written));
	// The rim and word band follow the owner's alignment too, as the icon does, so a turned-evil
	// Townsfolk's token is red all over (Trevor, 2026-11-06). Fabled and Loric keep their own.
	const team = $derived(character && !gameRuleType(character.type) ? alignment : undefined);
	const set = $derived(resolveIconSet(preferences.current, preferences.theme));
	const weight = $derived(ICON_SETS.find((s) => s.id === set)?.weight ?? 'regular');

	/** Pointer movement, in px, before a press becomes a drag. */
	const SLOP = 8;
	/**
	 * In a row that scrolls (panX), only a move this close to level scrolls the row; anything
	 * steeper picks the token up (Trevor, 2026-10-19: drags under 45 degrees used to scroll).
	 */
	const LEVEL = Math.tan((20 * Math.PI) / 180);
	/** A press held this long, in ms, picks the token up whichever way it then moves. */
	const HOLD = 250;
	let down: {
		x: number;
		y: number;
		id: number;
		at: number;
		row?: HTMLElement;
		scroll: number;
	} | null = null;
	let dragging = false;
	/** The finger is scrolling the row instead (panX), since the browser no longer does. */
	let scrolling = false;
	let speed = 0;
	let last = { x: 0, at: 0 };
	let glide = 0;

	/** The nearest ancestor that scrolls sideways, if it has anything to scroll. */
	function rowOf(node: HTMLElement): HTMLElement | undefined {
		for (let el = node.parentElement; el; el = el.parentElement) {
			if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX))
				return el;
		}
		return undefined;
	}

	function pointerdown(event: PointerEvent) {
		// A right-click is its menu (onMenu), never a tap or a drag.
		if (disabled || event.button !== 0) return;
		cancelAnimationFrame(glide);
		const node = event.currentTarget as HTMLElement;
		const row = panX ? rowOf(node) : undefined;
		down = {
			x: event.clientX,
			y: event.clientY,
			id: event.pointerId,
			at: event.timeStamp,
			row,
			scroll: row?.scrollLeft ?? 0
		};
		dragging = false;
		scrolling = false;
		node.setPointerCapture(event.pointerId);
	}
	function pointermove(event: PointerEvent) {
		if (!down || event.pointerId !== down.id || !onDrag) return;
		const dx = event.clientX - down.x;
		const dy = event.clientY - down.y;
		if (scrolling && down.row) {
			down.row.scrollLeft = down.scroll - dx;
			const dt = event.timeStamp - last.at;
			if (dt > 0) speed = (event.clientX - last.x) / dt;
			last = { x: event.clientX, at: event.timeStamp };
			return;
		}
		if (!dragging && Math.hypot(dx, dy) < SLOP) return;
		// A quick, nearly level move along a row that scrolls scrolls it; held first, or any
		// steeper, it is a drag. The row's touch-action is none, so the browser never takes
		// the press away mid-drag.
		if (
			!dragging &&
			down.row &&
			event.pointerType !== 'mouse' &&
			event.timeStamp - down.at < HOLD &&
			Math.abs(dy) <= Math.abs(dx) * LEVEL
		) {
			scrolling = true;
			last = { x: event.clientX, at: event.timeStamp };
			down.row.scrollLeft = down.scroll - dx;
			return;
		}
		dragging = true;
		onDrag(event.clientX, event.clientY, false);
	}
	/** After a flick, the row keeps moving and slows to a stop. */
	function coast(row: HTMLElement) {
		let v = speed * 16;
		const step = () => {
			if (Math.abs(v) < 0.5) return;
			row.scrollLeft -= v;
			v *= 0.94;
			glide = requestAnimationFrame(step);
		};
		glide = requestAnimationFrame(step);
	}
	function pointerup(event: PointerEvent) {
		if (!down || event.pointerId !== down.id) return;
		if (scrolling) {
			swallowNextClick(event.currentTarget);
			if (down.row && event.timeStamp - last.at < 100) coast(down.row);
		} else if (dragging) onDrag?.(event.clientX, event.clientY, true);
		else {
			swallowNextClick(event.currentTarget);
			onTap?.();
		}
		down = null;
		dragging = false;
		scrolling = false;
	}
	function pointercancel() {
		if (dragging) onCancel?.();
		down = null;
		dragging = false;
		scrolling = false;
	}
</script>

<svelte:element
	this={onTap ? 'button' : 'span'}
	type={onTap ? 'button' : undefined}
	role={onTap ? undefined : 'img'}
	class="reminder"
	data-type={character?.type}
	data-tone={character ? gameTypeTone(character.type) : undefined}
	data-alignment={gameTeamTone(team) ?? team}
	data-testid="board-reminder"
	data-fixed={fixed ? '' : undefined}
	data-generic={infinite || undefined}
	data-has-symbol={(infinite && (!!symbol || !!artSrc)) || undefined}
	data-pan={panX ? 'x' : undefined}
	data-still={disabled || !onDrag || undefined}
	style:--d="{size}px"
	aria-label={ariaLabel ??
		(more
			? `${more} more reminders`
			: shownNumber === '#'
				? 'Number token'
				: infinite && shownNumber !== undefined
					? `Number ${shownNumber}${label ? `: ${label}` : ''}`
					: infinite
						? `Generic reminder${label ? `: ${label}` : ''}`
						: holder
							? `${label} reminder, ${holder.name}'s copy`
							: `${label} reminder`)}
	aria-describedby={describedBy}
	aria-pressed={onTap ? pressed : undefined}
	disabled={onTap ? disabled : undefined}
	onpointerdown={onTap && pointerdown}
	onpointermove={onTap && pointermove}
	onpointerup={onTap && pointerup}
	onpointercancel={onTap && pointercancel}
	onclick={onTap && ((event: MouseEvent) => event.detail === 0 && onTap())}
	oncontextmenu={onMenu &&
		((event: MouseEvent) => {
			event.preventDefault();
			const type = (event as MouseEvent & { pointerType?: string }).pointerType;
			if (type !== 'touch' && type !== 'pen') onMenu();
		})}
>
	{#if more}
		<span class="more">+{more}</span>
	{:else}
		{#if infinite}{#if shownNumber !== undefined}<span
					class="symbol number"
					data-symbol={symbol}
					style:color={symbolColourCss(symbolColour)}
					aria-hidden="true">{shownNumber}</span
				>{:else if symbol.startsWith('ph:')}<span
					class="symbol"
					data-symbol={symbol}
					style:color={symbolColourCss(symbolColour)}
					><IconGlyph
						id={withWeight(symbol, symbolFill ? 'fill' : weight)}
						set={symbolFill ? 'ph-fill' : set}
					/></span
				>{:else if symbol && !iconOf}<span
					class="symbol emoji"
					data-symbol={symbol}
					aria-hidden="true">{symbol}</span
				>{:else if artSrc}<img
					src={artSrc}
					alt=""
					draggable="false"
					referrerpolicy="no-referrer"
					{@attach iconFallback(art && FALLBACK_ICON_URL)}
				/>{/if}{:else if src}<img
				{src}
				alt=""
				draggable="false"
				referrerpolicy="no-referrer"
				{@attach iconFallback(character && FALLBACK_ICON_URL)}
			/>{/if}
		<!-- eslint-disable-next-line grim/names-as-badges -- this is the reminder token on the board -->
		{#if label}<span class="label" data-tight {@attach fitText} {@attach fitWords}>{label}</span
			>{/if}{#if holder && holderSrc}<span
				class="holder"
				data-testid="reminder-holder"
				data-holder={holder.id}
				data-alignment={gameTeamTone(alignment) ?? alignment}
				><img
					src={holderSrc}
					alt=""
					draggable="false"
					referrerpolicy="no-referrer"
					{@attach iconFallback(FALLBACK_ICON_URL)}
				/></span
			>{/if}
	{/if}
</svelte:element>

<style>
	.reminder {
		--rim: var(--reminder-face);
		position: relative;
		display: grid;
		place-items: center;
		width: var(--d);
		height: var(--d);
		/* Always a circle at its own size, even below the tap target (Trevor, 2026-10-17: small
		   reminders became ovals); the ::after below keeps the 44px target. */
		min-width: 0;
		min-height: 0;
		padding: 0;
		border: 2px solid var(--rim);
		border-radius: 50%;
		background: var(--reminder-face);
		/* Its rim says whose team it is, and its words sit on its own colour. */
		forced-color-adjust: none;
		box-shadow: var(--shadow);
		color: var(--on-reminder);
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	/* An invisible tap area of at least the tap target, centred on the token. */
	.reminder::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: max(100%, var(--tap-target));
		height: max(100%, var(--tap-target));
		translate: -50% -50%;
		border-radius: 50%;
	}
	.reminder[data-pan='x'] {
		/* The token scrolls its row itself (pointermove), so a drag at any angle stays a drag. */
		touch-action: none;
	}
	/* Not draggable (shown in a dialog): a finger on it scrolls what it sits in. */
	.reminder[data-still] {
		cursor: pointer;
		touch-action: manipulation;
	}
	/* Only a picture of the token. */
	span.reminder {
		cursor: inherit;
	}
	.reminder:disabled {
		cursor: default;
	}
	/* A reminder of no character (the generic one) still has a rim round its token and words,
	   in the token border colour (Trevor, 2026-10-19). */
	.reminder:not([data-type]) {
		--rim: var(--token-face-shade, var(--border));
	}
	.reminder[data-tone='good'] {
		--rim: var(--good);
	}
	.reminder[data-tone='evil'] {
		--rim: var(--evil);
	}
	.reminder[data-tone^='team-'] {
		--rim: var(--team);
	}
	/* A Traveller's reminder: half good blue, half evil red, like its token (Trevor, 2026-10-18). */
	.reminder[data-type='traveller']:not([data-alignment]) {
		border-color: transparent;
		background:
			linear-gradient(var(--reminder-face) 0 0) padding-box,
			linear-gradient(to right, var(--good) 50%, var(--evil) 50%) border-box;
		forced-color-adjust: none;
	}
	.reminder[data-type='fabled'] {
		--rim: var(--fabled);
	}
	.reminder[data-type='loric'] {
		--rim: var(--loric);
	}
	/* The owner's alignment, when known, wins over the type's (a Traveller's too, once set). */
	.reminder[data-alignment='good'] {
		--rim: var(--good);
	}
	.reminder[data-alignment='evil'] {
		--rim: var(--evil);
	}
	.reminder[data-alignment^='team-'] {
		--rim: var(--team);
	}
	/* Look C (Trevor, 2026-10-19): a dashed ring inside the rim marks the generic reminder,
	   only while it is empty; once it carries a symbol the rim's colour says enough. */
	.reminder[data-generic]:not([data-has-symbol])::before {
		content: '';
		position: absolute;
		inset: 12%;
		border: calc(var(--d) * 0.035) dashed var(--rim);
		border-radius: 50%;
		pointer-events: none;
	}
	.symbol {
		display: grid;
		place-items: center;
		width: 46%;
		height: 46%;
		margin-top: -10%; /* overlap-ok: places the symbol inside the token */
		color: var(--on-reminder);
		line-height: 1;
		--icon-size: 100%;
		--icon-scale: 1;
	}
	.emoji {
		font-size: calc(var(--d) * 0.36);
	}
	/* A number token's number (plan M35): big, in the reminder tokens font, as the symbol sits. */
	.number {
		width: auto;
		margin-top: -14%; /* overlap-ok: places the number inside the token */
		font-family: var(--font-reminder);
		font-size: calc(var(--d) * 0.5);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	/* Character icon size (Theme > Character tokens). The icon runs under the rim, never over
	   it (Trevor, 2026-12-17: "icon must be under the frame"): it is cut to the face inside the
	   rim, a circle of the token's middle. The icon's box starts at the top of the face and is
	   84% of it (times the icon size), so the face's middle and radius in the box's own
	   percentages are 50% + 9.52% and 59.52%, each divided by the icon size. */
	img {
		width: calc(84% * var(--reminder-icon, 1));
		height: calc(84% * var(--reminder-icon, 1));
		margin-top: -16%; /* overlap-ok: places the number inside the token */
		object-fit: contain;
		pointer-events: none;
		clip-path: circle(
			calc(59.52% / var(--reminder-icon, 1)) at 50% calc(50% + 9.52% / var(--reminder-icon, 1))
		);
	}
	/* The words sit across the bottom of the token, on a band so they stay legible. How wide
	   they may run and whether they wrap are settings (Board and tokens). The first line sits
	   where a single line does and wrapped lines grow downwards, below the token, so they never
	   cover the icon (Trevor, 2026-10-17); up to three lines, and a word wider than the limit
	   widens the band rather than being cut. */
	.label {
		position: absolute;
		left: 50%;
		/* The top of the first line: one line height above where a single line ends. */
		top: calc(100% + 0.125 * var(--u));
		translate: -50% -1.35em;
		width: max-content;
		max-width: calc(var(--d) * var(--reminder-label-width, 1.5));
		/* min-content when wrapping (the longest word), else 0: min-width beats max-width. */
		min-width: var(--reminder-label-min, 0);
		max-height: calc(3 * 1.35em);
		padding: 0 0.3em;
		overflow: hidden;
		border-radius: var(--radius-sm);
		/* Its own colour, the face's unless changed (Trevor, 2026-10-18). */
		background: var(--reminder-label-face, var(--reminder-face));
		box-shadow: 0 0 0 1.5px var(--rim);
		/* The Reminder tokens font, as reminders in text (Trevor, 2026-10-18: they match). */
		font-family: var(--font-reminder);
		font-size: calc(0.6rem * var(--reminder-scale, 1) * var(--fit, 1));
		line-height: 1.35;
		white-space: var(--reminder-label-wrap, nowrap);
		text-overflow: ellipsis;
		overflow-wrap: normal;
		text-align: center;
	}
	/* A token that stays put (Trevor, 2026-11-02, mockup A): its word band filled in its rim's
	   team colour, the words in the token's face colour. */
	.reminder[data-fixed] > .label {
		background: var(--rim);
		color: var(--reminder-face);
		box-shadow: none;
	}
	/* A Traveller's rim is half good, half evil, so its band is too. */
	.reminder[data-fixed][data-type='traveller']:not([data-alignment]) > .label {
		background: linear-gradient(to right, var(--good) 50%, var(--evil) 50%);
		forced-color-adjust: none;
	}
	/* Whose copy it is (M68, option A): the holder's icon on a small token in the top right
	   corner, ringed in the holder's team colour. */
	.holder {
		position: absolute;
		top: -6%;
		right: -6%;
		display: grid;
		place-items: center;
		width: 42%;
		height: 42%;
		overflow: hidden;
		border: calc(var(--d) * 0.03) solid var(--good);
		border-radius: 50%;
		background: var(--reminder-face);
		pointer-events: none;
	}
	.holder[data-alignment='evil'] {
		border-color: var(--evil);
	}
	.holder[data-alignment^='team-'] {
		border-color: var(--team);
	}
	.holder img {
		width: 100%;
		height: 100%;
		margin-top: 0;
		/* Its own round token already cuts it to its rim. */
		clip-path: none;
	}
	.more {
		font: 600 0.85rem / 1 var(--font-control);
	}
</style>
