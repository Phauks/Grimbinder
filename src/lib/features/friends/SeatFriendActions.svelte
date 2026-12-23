<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import FriendConfirm from './FriendConfirm.svelte';
	import type { SeatFriendState, SeatFriendTarget } from './friends-protocol.ts';
	import SeatFriendButton from './SeatFriendButton.svelte';

	/**
	 * What you can do about someone in your live game, in their profile's header: Add friend, and
	 * a ⋯ menu with Block and Report (Trevor, 2026-12-22: "Block anyone you meet"). Always both,
	 * so nothing moves; Block works where Add friend does.
	 */
	let { open, target, name }: { open: boolean; target: SeatFriendTarget; name: string } = $props();

	let seat = $state<SeatFriendState>();
	let asking = $state(false);
</script>

<SeatFriendButton {open} {target} iconOnly bind:seat />
<Menu
	label={t('friends.actionsFor', { name })}
	triggerAttrs={{ 'data-testid': 'seat-more' }}
	items={[
		{
			value: 'block',
			label: t('friends.block'),
			disabled: !seat || seat === 'self' || seat === 'unavailable',
			onSelect: () => (asking = true)
		},
		{
			value: 'report',
			label: t('reports.content'),
			disabled: seat === 'self',
			onSelect: () =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.profile', { name }),
					details: t('reports.about.room', { code: target.code }),
					about: {
						kind: 'game',
						id: target.code,
						person: 'seatId' in target ? target.seatId : STORYTELLER
					}
				})
		}
	]}
/>
<FriendConfirm
	asked={{ action: 'block', other: { username: name, seat: target } }}
	bind:open={asking}
	onDone={() => (seat = 'unavailable')}
/>
