<script lang="ts">
	import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
	import { roleName, sideOfRole } from '#lib/features/elections/election-words.ts';

	/** A player of a game of elections' test, with their role in its team's colour. */
	interface Props {
		game: ElectionParts;
		role: string;
		player: string;
	}
	let { game, role, player }: Props = $props();
</script>

<span class="badge" data-team={sideOfRole(game, role)}>
	<b>{player}</b>
	<span class="role">{roleName(game, role)}</span>
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border: 0.08rem solid var(--outline);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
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
