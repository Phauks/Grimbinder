<script lang="ts">
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { GroupGame, GroupSummary } from '#lib/core/protocol/groups/groups-protocol.ts';
	import { accountName } from './group-choice.ts';
	import GroupNotifyToggle from './GroupNotifyToggle.svelte';
	import GroupPolls from './GroupPolls.svelte';

	/**
	 * "Games and polls" on a group's page (plan M119): the games its Storytellers show in it now,
	 * each with Join (being in the group is all it takes), this member's notifications of new
	 * games, what is coming up, and its polls.
	 */
	let { group }: { group: GroupSummary } = $props();
</script>

{#snippet gameLabel(game: GroupGame)}
	<span class="title">{game.title || t('groups.noGame')}</span>
	<!-- What it needs first, so a long name never cuts it off. -->
	<span class="from">
		{#if game.needsPlayers}<span class="needs">{t('groups.needsPlayers')} ·</span>{/if}
		{t('groups.storyteller', { name: accountName(game.storyteller) })}
	</span>
{/snippet}

{#snippet gameActions(game: GroupGame)}
	<Button variant="accent" href={roomJoinPath(game.room)}>{t('friends.invites.join')}</Button>
{/snippet}

<PageSection title={t('groups.games')}>
	<FriendRows
		items={group.games}
		key={(game) => game.room}
		testid="group-games"
		none={{ icon: 'grimoire', text: t('none.games') }}
		person={(game) => game.storyteller}
		label={gameLabel}
		actions={gameActions}
	/>
	<GroupNotifyToggle {group} />
</PageSection>
<!-- Games scheduled ahead in this group (plan M117), under Games now. -->
<ComingUp list={{ group: group.code }} />
<GroupPolls {group} />

<style>
	.title {
		display: block;
	}
	.needs {
		color: var(--heading);
	}
	.from {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
