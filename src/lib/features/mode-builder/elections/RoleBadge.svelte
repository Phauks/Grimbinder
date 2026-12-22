<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
	import { roleName, sideOfRole } from '#lib/features/elections/election-words.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** A player of a game of elections' test, with their role in its team's colour. */
	interface Props {
		game: ElectionParts;
		role: string;
		player: PlayerName;
	}
	let { game, role, player }: Props = $props();
</script>

<span class="badge" data-team={sideOfRole(game, role)}>
	<PlayerBadge name={player} />
	<span class="role">{roleName(game, role)}</span>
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
