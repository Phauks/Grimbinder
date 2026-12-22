<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { roleGaps, type RoleGap } from '#lib/core/sync/seat-roles.ts';
	import { showCharacters } from './show-characters.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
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

	// Who won't see a character, said before showing them (Trevor, 2026-10-31: "should show
	// some information if not all seats are filled, or not all players have assigned
	// characters"). A warning: Confirm shows them anyway.
	const GAP_TEXT = {
		'no-character': 'room.roles.noCharacter',
		withheld: 'room.roles.withheld',
		'no-alignment': 'room.roles.noAlignment',
		'no-phone': 'room.roles.noPhone'
	} as const satisfies Record<RoleGap, string>;
	let warning = $state<{ key: string; name: string; text: string }[]>([]);
	let warn = $state(false);
	// Players with no phone come to the Storyteller for theirs (Trevor, 2026-11-01: "it should
	// use the normal draw area, not be this new modal"): the same path as Deal's.
	const confirmShow = () => showCharacters(game.game, game.characters);
	function gapsNow() {
		const phones = new Set(host.members.flatMap((m) => (m.seatId ? [m.seatId] : [])));
		return [
			...roleGaps(game.game, game.characters, phones).map(({ seatId, gaps }) => ({
				key: seatId,
				name: seatName(game.game, seatId),
				text: gaps.map((gap) => t(GAP_TEXT[gap])).join(' · ')
			})),
			...host.unseatedInGame.flatMap((m) =>
				m.name ? [{ key: m.memberId, name: m.name, text: t('room.noSeat') }] : []
			)
		];
	}
	function toggle() {
		if (shown) return host.showRoles(gameId, false);
		warning = gapsNow();
		if (warning.length) warn = true;
		else confirmShow();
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

<ConfirmDialog bind:open={warn} title={t('room.roles.gapsTitle')} onConfirm={confirmShow}>
	<ul class="gaps" data-testid="roles-gaps">
		{#each warning as gap (gap.key)}
			<li data-testid="roles-gap"><PlayerBadge name={gap.name} /><span>{gap.text}</span></li>
		{/each}
	</ul>
</ConfirmDialog>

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
	.time {
		font-variant-numeric: tabular-nums;
	}
	.off {
		visibility: hidden;
	}
	.gaps {
		display: grid;
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}
	.gaps li {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		justify-content: space-between;
		min-width: 0;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--border);
	}
	.gaps li:last-child {
		border-bottom: none;
	}
	.gaps span {
		flex: none;
		color: var(--on-surface-muted);
	}
</style>
