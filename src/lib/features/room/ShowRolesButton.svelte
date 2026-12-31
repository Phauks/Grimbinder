<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import ShowCharactersDialog from './ShowCharactersDialog.svelte';
	import { showCharacters, showGaps } from './show-characters.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { roomHost } from './host.svelte.ts';
	import { ROLES_SHOWN_MS } from './roles-shown.svelte.ts';
	import { clock, timeLeft } from './time-left.svelte.ts';

	/**
	 * Show players their own characters on their phones (Trevor, 2026-10-26: "Storyteller sees
	 * who has seen their role. Then can turn on and off when ppl can see it"), beside Players'
	 * ✕ (Trevor, 2026-10-31: "put it next to the x button, when clicked the button changes into
	 * the timer which can also be ended very fast"), now an eye on the Players heading (Trevor,
	 * 2026-11-17). A button, not a switch (Trevor, 2026-10-30): showing them starts a minute that
	 * runs out on its own, counted down beside the eye, and one tap on it hides them again. Who has seen theirs is marked on each
	 * player's row (Trevor, 2026-10-30).
	 */
	let { game }: { game: OpenGame } = $props();

	const host = roomHost();
	const gameId = $derived(game.game.gameId);
	const shown = $derived(host.rolesShown.gameId === gameId);
	const countdown = timeLeft(() => (shown ? host.rolesShown.until : undefined));
	// Before it starts, the minute it will run; then what is left of it.
	const time = $derived(clock(countdown.ms ?? ROLES_SHOWN_MS));

	// Who won't see a character is said before showing them (ShowCharactersDialog).
	let warn = $state(false);
	function toggle() {
		if (shown) return host.showRoles(gameId, false);
		if (showGaps(game.game, game.characters).length) warn = true;
		else showCharacters(game.game, game.characters);
	}
</script>

<!-- An eye with no edge or word, on the Players heading (Trevor, 2026-11-17: "Just have eye
     which will cause the show effect"); the time left beside it while players can look, in a
     cell kept for it, so nothing moves as it comes and goes. -->
<span class="show">
	<span class="time" class:off={!shown} data-testid="roles-time-left">{time}</span>
	<IconButton
		icon={shown ? 'hide' : 'show'}
		label={shown ? t('room.roles.hideLeft', { time }) : t('room.roles.show')}
		aria-pressed={shown}
		disabled={!host.code}
		data-testid="roles-show"
		data-shown={shown || undefined}
		onclick={toggle}
	/>
</span>

<ShowCharactersDialog bind:open={warn} game={game.game} characters={game.characters} />

<style>
	.show {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	/* The colour of the heading's words beside it (Trevor, 2026-11-18). */
	.show > :global(.icon-button) {
		color: var(--heading);
	}
	:global(:where(:root[data-quiet-headings]))
		.show:where(:not(:global([data-board-colours] *)))
		> :global(.icon-button) {
		color: var(--on-surface);
	}
	.time {
		font-variant-numeric: tabular-nums;
	}
	.off {
		visibility: hidden;
	}
</style>
