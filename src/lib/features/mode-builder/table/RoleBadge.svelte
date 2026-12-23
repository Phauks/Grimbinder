<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { TeamsAndRoles } from './table-fields.ts';

	/** A player in the test of a game the app runs, with their role in its team's colour. */
	interface Props {
		game: TeamsAndRoles;
		role: string;
		player: PlayerName;
	}
	let { game, role, player }: Props = $props();

	const type = $derived(game.types.find(({ id }) => id === role));
</script>

<span class="badge" data-team={teamTone(type?.alignment, game)}>
	<PlayerBadge name={player} />
	<span class="role">{type?.one ?? role}</span>
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2) var(--space-1) 0;
	}
	.badge[data-team='good'] {
		--team-text: var(--good-text);
	}
	.badge[data-team='evil'] {
		--team-text: var(--evil-text);
	}
	.role {
		color: var(--team-text, inherit);
	}
</style>
