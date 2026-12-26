<script lang="ts">
	import type { AvatarId } from '#lib/core/avatars/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { FrameId } from '#lib/core/frames/index.ts';
	import type { ShownFlags } from '#lib/core/profile/flags.ts';
	import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
	import type { ProfileWords } from '#lib/core/profile/index.ts';
	import SeatFriendActions from '#lib/features/friends/SeatFriendActions.svelte';
	import type { SeatFriendTarget } from '#lib/core/protocol/friends/friends-protocol.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ProfileCard from './ProfileCard.svelte';

	/**
	 * A player's profile, opened from their avatar on a grim (Trevor, 2026-10-28): about the
	 * PLAYER, never their character. Their avatar in their laurel beside their tag-line, then a
	 * row for each thing they have (the achievements they show, 2026-12-18), and nothing for what they don't (Trevor, 2026-11-01: "I
	 * don't see any benefit to showing Laurel None"; the laurel shows itself). The board's
	 * Storyteller and the town's phones open the same. In a live room, `friend` names the seat
	 * (or the Storyteller), and Add friend sits beside Close as an icon (plan F2), then ⋯ with
	 * Block and Report. Their pronouns are beside their name (2026-12-22).
	 */
	interface Props {
		open?: boolean;
		name: PlayerName;
		avatar: AvatarId;
		picture?: string;
		frame?: FrameId;
		/** Their flags, where the reader plays with them. */
		flags?: ShownFlags;
		/** Their Supporter or Pro mark, likewise. */
		mark?: PlanMark;
		/** Their pronouns, tag-line, details and shown achievements, as their phone shared them. */
		words?: ProfileWords;
		friend?: SeatFriendTarget;
	}

	let {
		open = $bindable(false),
		name,
		avatar,
		picture,
		frame,
		flags,
		mark,
		words,
		friend
	}: Props = $props();
</script>

<!-- eslint-disable-next-line grim/names-as-badges -- the dialog's plain-text name; shown as a badge (heading) -->
<Dialog bind:open title={name}>
	{#snippet heading()}<span class="heading"
			><PlayerBadge {name} {flags} /><PlanMarkPill {mark} />{#if words?.pronouns}<span
					class="pronouns"
					data-testid="player-profile-pronouns">{words.pronouns}</span
				>{/if}</span
		>{/snippet}
	{#snippet headActions()}
		{#if friend}<SeatFriendActions {open} target={friend} {name} {flags} />{/if}
	{/snippet}
	<ProfileCard {name} {avatar} {picture} {frame} {flags} {mark} {words} />
</Dialog>

<style>
	.heading {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-2);
	}
	.pronouns {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}
</style>
