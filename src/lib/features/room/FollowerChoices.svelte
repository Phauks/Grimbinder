<script lang="ts">
	import type { FollowShare } from '#lib/core/sync/room-follow.ts';
	import { hasTalks } from '#lib/core/sync/room-voice-talks.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import type { RoomPlayer } from './player.svelte.ts';

	/**
	 * What a player lets whoever follows them have (plan M235; Trevor, 2027-01-01: "Allow players
	 * to denote what spectators can see"), each for this game alone.
	 */
	let { open = $bindable(), player }: { open: boolean; player: RoomPlayer } = $props();

	const gameCall = gameCallOf();
	const talks = $derived(hasTalks(gameCall?.call?.view?.communication));
	/** The game is played in a call with a Storyteller, who may add rooms to it. */
	const rooms = $derived(!!gameCall?.call?.on && !gameCall.call.noStoryteller);
	const on = $derived(player.view?.followerShares ?? []);
	const disabled = $derived(player.status !== 'open' || player.view?.followers === undefined);
	const choose = (what: FollowShare) => (now: boolean) =>
		player.send({ type: 'follower-share', what, on: now });
</script>

<Dialog bind:open title={t('room.follow.choices')} description={t('room.follow.always')}>
	<SettingToggle
		label={t('room.follow.messages')}
		checked={on.includes('messages')}
		{disabled}
		onChange={choose('messages')}
	/>
	<SettingToggle
		label={t('room.follow.notes')}
		description={t('room.follow.notesHelp')}
		checked={on.includes('notes')}
		{disabled}
		onChange={choose('notes')}
	/>
	{#if talks}<SettingToggle
			label={t('room.follow.talks')}
			checked={on.includes('talks')}
			{disabled}
			onChange={choose('talks')}
		/>{/if}
	{#if rooms}<SettingToggle
			label={t('room.follow.rooms')}
			checked={on.includes('rooms')}
			{disabled}
			onChange={choose('rooms')}
		/>{/if}
</Dialog>
