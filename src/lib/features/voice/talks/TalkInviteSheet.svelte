<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkName } from './talk-names.ts';

	/**
	 * Who else to ask into the talk this device is in: the Storyteller, then every seated player,
	 * who isn't in it, each with Invite. Someone already in another talk is listed like anyone else, as saying so would give
	 * away a hidden one.
	 */
	interface Props {
		open: boolean;
		call: VoiceCall;
	}
	let { open = $bindable(), call }: Props = $props();
	const mine = $derived(call.view?.talks?.mine);
	const people = $derived(
		[
			...(call.noStoryteller ? [] : [STORYTELLER]),
			...Object.keys(call.seats).sort((a, b) => intl.compare(talkName(call, a), talkName(call, b)))
		].filter((id) => id !== call.you && !mine?.people.includes(id))
	);
</script>

<BottomSheet bind:open title={t('voice.talk.inviteTitle')}>
	<ul data-testid="talk-invite-list">
		{#each people as id (id)}
			{@const invited = mine?.invited.includes(id) ?? false}
			<li>
				<PlayerBadge name={talkName(call, id) as PlayerName} />
				<Button
					disabled={invited}
					aria-label={invited
						? t('voice.talk.invitedNamed', { name: talkName(call, id) })
						: t('voice.talk.inviteNamed', { name: talkName(call, id) })}
					onclick={() => call.control({ type: 'voice-talk', do: 'invite', members: [id] })}
					>{t(invited ? 'voice.talk.invited' : 'voice.talk.invite')}</Button
				>
			</li>
		{:else}<NoneState as="li" icon="players" text={t('none.players')} />{/each}
	</ul>
</BottomSheet>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-block: var(--space-1);
		border-bottom: 1px solid var(--border);
	}
</style>
