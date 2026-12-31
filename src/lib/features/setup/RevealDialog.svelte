<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { alignmentLabel, winningTeamIds } from '#lib/features/reference/game-words.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Alignment, Character, PlayerName } from '#lib/core/data/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import RevealedCharacter from './RevealedCharacter.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { untrack } from 'svelte';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { spinReel } from './reel.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import RevealNamePick from './RevealNamePick.svelte';
	import { nameChoices } from './name-choices.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import { noLongPress } from '#lib/ui/no-long-press.ts';
	import { iconUrl } from '#lib/features/characters/icon-url.ts';

	interface Props {
		open: boolean;
		/** The tile's label on the draw screen: its number or letter. */
		number: string;
		/** What the player sees: never the grimoire character (the Drunk sees a Townsfolk). */
		shows: Character;
		/**
		 * The grimoire character is a Traveller: the Storyteller may set its alignment now or
		 * leave it as None and set it on the first night (Trevor, 2026-10-16).
		 */
		needsAlignment: boolean;
		/** "Seat 3", the seat the draw goes to. */
		seatLabel: string;
		/** The name already on the seat, to start the name field with. */
		playerName: PlayerName;
		/** Names already on other seats, left out of the names to pick from. */
		taken?: readonly string[];
		/** Names on the seats still open to the draw, offered with the room's phones. */
		seatNames?: readonly string[];
		/**
		 * One token for two games (Two games at once, Trevor 2026-10-18): the other game's
		 * character, shown beside `shows`, with a label for each game.
		 */
		pair?: { shows: Character; labels: [string, string] };
		/**
		 * The locked pass-the-phone draw (Trevor, 2026-10-19): the token shows only while a
		 * finger, mouse button or Space is held on it, so a neighbour can't glance at it.
		 */
		holdToReveal?: boolean;
		/**
		 * The slot machine reveal (Trevor, 2026-10-22, a Bag draw setting): the token first
		 * spins through these characters, then stops on the player's. Purely visual.
		 */
		reel?: readonly Character[];
		/**
		 * Closing the reveal once the character was seen confirms it (Trevor, 2026-10-22: no
		 * "held" after a player has seen their character, so nobody else can take it back).
		 */
		confirmOnClose?: boolean;
		onConfirm: (details: { playerName: string; alignment?: Alignment }) => void;
	}

	let {
		open = $bindable(),
		number,
		shows,
		needsAlignment,
		seatLabel,
		playerName,
		taken = [],
		seatNames = [],
		pair,
		holdToReveal = false,
		reel = [],
		confirmOnClose = false,
		onConfirm
	}: Props = $props();
	const faces = $derived(
		pair
			? [
					{ label: pair.labels[0], character: shows },
					{ label: pair.labels[1], character: pair.shows }
				]
			: [{ label: '', character: shows }]
	);

	/** As big as the screen has room for over the ability, the same held or not, in px. */
	const tokenSize = $derived(
		pair
			? 140
			: Math.round(
					Math.min(320, 0.78 * (innerWidth.current ?? 0), 0.42 * (innerHeight.current ?? 0))
				)
	);

	const host = roomHost();
	/** The room's phones and the open seats' names, to pick from before the token shows. */
	const choices = $derived(nameChoices(seatNames, host.unseatedInGame, taken, host.sameName));

	let name = $state('');
	let alignment = $state<Alignment | ''>('');
	/** False while the player picks their name, in the token's place (Trevor, 2026-12-04). */
	let revealed = $state(true);
	/** A name is needed before Reveal (Require a name before drawing). */
	const canReveal = $derived(!gameSettings.current.requireName || name.trim() !== '');
	const fold = (n: string) => n.trim().toLocaleLowerCase();
	/** The phone whose name is picked, for its picture beside the name. */
	const pickedPhone = $derived(
		name.trim() === ''
			? undefined
			: choices.find((c) => c.member && c.name !== undefined && fold(c.name) === fold(name))?.member
	);
	/** Hold to reveal: held now, and seen at least once (Confirm waits for that). */
	let held = $state(false);
	let seen = $state(false);
	$effect(() => {
		if (open) {
			name = playerName;
			alignment = '';
			// Names first whenever there are names to pick or a name is needed; a confirmed
			// draw opened again goes straight to the token.
			revealed =
				playerName.trim() !== '' ||
				(!gameSettings.current.requireName && untrack(() => choices.length) === 0);
			held = false;
			seen = false;
		}
	});
	/** The reel's character while it spins; undefined once it has stopped on the player's. */
	let spinning = $state<Character>();
	let spun = false;
	let cancelReel = () => {};
	function stopReel() {
		cancelReel();
		spinning = undefined;
	}
	function spin() {
		spun = true;
		if (reel.length < 2 || pair || !animationsOn()) return;
		cancelReel = spinReel(reel, (character) => (spinning = character), stopReel);
	}
	const shown = $derived(revealed && (!holdToReveal || held));
	$effect(() => {
		if (!open) {
			spun = false;
			stopReel();
		} else if (shown && !spun && reel.length > 0) untrack(spin);
	});
	/** The character itself shows once the reel has stopped. */
	const visible = $derived(shown && !spinning);
	/** The character has been seen in this reveal (not just the spinning reel). */
	let shownOnce = false;
	$effect(() => {
		if (!open) return;
		if (visible) shownOnce = true;
	});
	const canConfirm = $derived(revealed && (!holdToReveal || seen) && !spinning);

	/** Set once this reveal is confirmed, so closing it doesn't confirm it again. */
	let confirmed = false;
	function confirm() {
		confirmed = true;
		onConfirm({ playerName: name, ...(alignment !== '' ? { alignment } : {}) });
	}
	// Closed with X, Escape or a tap outside: confirmed if the character was seen.
	let wasOpen = false;
	$effect(() => {
		if (open) {
			wasOpen = true;
			confirmed = false;
			if (!untrack(() => visible)) shownOnce = false;
		} else if (wasOpen) {
			wasOpen = false;
			if (confirmOnClose && !confirmed && shownOnce) confirm();
		}
	});

	// On a computer, Enter (outside a field or button) does the main action: Reveal, then Confirm.
	function onWindowKey(event: KeyboardEvent) {
		if (!open || event.key !== 'Enter' || event.repeat || event.defaultPrevented) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, button, a, [role="radio"]')) return;
		event.preventDefault();
		if (canConfirm) confirm();
		else if (revealed) return;
		else if (canReveal) revealed = true;
	}

	/** Back to the names: the token hides until Reveal again. */
	function changeName() {
		held = false;
		revealed = false;
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<!--
	The player's own reveal. A drawn tile is never put back (Trevor, 2026-10-15): closing the
	reveal before the character was seen keeps it in the player's hand (the draw is saved);
	with confirmOnClose, closing it after confirms it (Trevor, 2026-10-22).
-->
<Dialog bind:open title={t('setup.draw.tile', { number })} size="full">
	<div class="reveal" {@attach moreGlow} data-testid="reveal">
		<!-- The seat and the name share the top row; the token gets the middle (Trevor, 2026-11-02).
		     Confirm stays a separate tap from Enter in the name. -->
		<!-- No name yet is marked loud (Trevor, 2026-12-03: "more heavily emphasize"); a picked
		     phone shows its picture beside the name. -->
		<div class="top">
			<span class="seat">{seatLabel}</span>
			{#if name.trim() !== ''}
				<span class="picked" data-testid="reveal-player">
					{#if pickedPhone}<span class="picture"
							><AvatarFace
								avatar={pickedPhone.avatar ?? 'initials'}
								{name}
								picture={host.memberPicture(pickedPhone)}
							/></span
						>{/if}
					<PlayerBadge {name} />
				</span>
			{:else}
				<span class="ask" data-testid="reveal-player"
					><Icon name="warning" />{t('setup.reveal.pickName')}</span
				>
			{/if}
			{#if revealed}<IconButton
					icon="edit"
					label={t('setup.reveal.change')}
					onclick={changeName}
				/>{/if}
		</div>
		{#if !revealed}
			<div class="names">
				<RevealNamePick
					bind:value={name}
					{choices}
					oncommit={() => canReveal && (revealed = true)}
				/>
			</div>
		{:else}
			<!-- No long-press anywhere on the faces, held or not: Chrome's long press on the token's
		     image or the ability's text buzzes too (Trevor, 2026-10-25: "let's just remove it"). -->
			<div class="faces" class:pair={!!pair} {@attach noLongPress}>
				{#each faces as face, i (i)}
					<div class="face" style:--hold-size="{tokenSize}px" data-testid="reveal-face">
						{#if face.label}<p class="town">{face.label}</p>{/if}
						{#if holdToReveal}
							<HoldToSee
								label={t('setup.reveal.hold')}
								tapLabel={t('setup.reveal.tap')}
								testid="reveal-hold"
								bind:held
								preload={[iconUrl(face.character)]}
								onhold={(on) => on && (seen = true)}
							>
								<CharacterToken character={spinning ?? face.character} size={tokenSize} />
							</HoldToSee>
						{:else}
							<div
								class="token"
								data-testid="reveal-token"
								data-spinning={spinning ? '' : undefined}
							>
								<CharacterToken character={spinning ?? face.character} size={tokenSize} />
							</div>
						{/if}
						<!-- Its place stays reserved while the token is held or spins. -->
						<div class="about" data-testid="reveal-about">
							{#if visible}<RevealedCharacter character={face.character} />{/if}
						</div>
					</div>
				{/each}
			</div>
		{/if}
		<!-- A Traveller's alignment, under its row. Only a Traveller's reveal has it, and that never
		     changes while the reveal is open, so the token stays centred everywhere else. -->
		{#if needsAlignment}
			<div class="alignment">
				<Select
					label={t('setup.reveal.alignment')}
					value={alignment === '' ? 'none' : alignment}
					options={[
						{ value: 'none', label: t('common.none') },
						...winningTeamIds().map((id) => ({ value: id, label: alignmentLabel(id) }))
					]}
					onChange={(v) => (alignment = v === 'none' ? '' : (v as Alignment))}
				/>
			</div>
		{/if}
	</div>
	{#snippet actions()}
		{#if revealed}
			<ModalActions onConfirm={confirm} disabled={!canConfirm} />
		{:else}
			<Button variant="accent" disabled={!canReveal} onclick={() => (revealed = true)}
				>{t('setup.reveal.reveal')}</Button
			>
		{/if}
	{/snippet}
</Dialog>

<style>
	/* Seat and name at the top, the token in the middle, what it does below with room around it. */
	.reveal {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		overflow-y: auto;
		text-align: center;
	}
	.top {
		display: grid;
		grid-template-columns: auto minmax(0, auto) auto;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		width: min(100%, 28rem);
		min-height: var(--tap-target);
		text-align: start;
	}
	.picked {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		font-size: 1.15rem;
	}
	.picture {
		flex: none;
		width: calc(1.75 * var(--u));
		height: calc(1.75 * var(--u));
		border-radius: 50%;
		overflow: hidden;
	}
	.picture :global(> *) {
		width: 100%;
		height: 100%;
	}
	.ask {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--accent);
		font-weight: 700;
	}
	/* The names take the token's place, centred in it like the token. */
	.names {
		display: grid;
		flex: 1;
		align-content: center;
		justify-items: center;
		width: 100%;
	}
	.faces {
		display: grid;
		flex: 1;
		align-content: center;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
		gap: var(--space-4);
		justify-items: center;
		width: 100%;
	}
	.faces.pair {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
	}
	.face {
		display: grid;
		justify-items: center;
		gap: var(--space-4);
		min-width: 0;
		width: 100%;
	}
	.town {
		margin: 0;
		font-weight: 600;
	}
	.seat {
		color: var(--on-surface-muted);
		white-space: nowrap;
	}
	/*
	 * One size for the token on every device's draw, with room for the ability under it
	 * (Character token size is for the board only, Trevor 2026-10-19). The locked face is the same
	 * size, so revealing moves nothing.
	 */
	.token {
		display: grid;
		place-items: center;
		min-width: var(--hold-size);
		min-height: var(--hold-size);
	}
	/*
	 * The type and ability have a fixed height, kept while the token is locked or not held, so
	 * the token never moves when they fill in (Trevor, 2026-11-02); a longer ability runs on
	 * below it.
	 */
	.about {
		width: min(100%, 28rem);
		height: 8.5rem;
		overflow: visible;
	}
	.pair .about {
		--ability-size: 1rem;
	}
	.alignment {
		width: min(100%, 20rem);
	}
</style>
