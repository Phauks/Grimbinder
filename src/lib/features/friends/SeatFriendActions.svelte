<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import type { ShownFlags } from '#lib/core/profile/flags.ts';
	import { flagsReported } from '#lib/ui/flags/flag-label.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import FriendConfirm from './FriendConfirm.svelte';
	import type {
		SeatFriendState,
		SeatFriendTarget
	} from '#lib/core/protocol/friends/friends-protocol.ts';
	import SeatFriendButton from './SeatFriendButton.svelte';

	/**
	 * What you can do about someone in your live game, in their profile's header: Add friend, and
	 * a ⋯ menu with Block and Report (Trevor, 2026-12-22: "Block anyone you meet"). Always both,
	 * so nothing moves; Block works where Add friend does.
	 */
	interface Props {
		open: boolean;
		target: SeatFriendTarget;
		name: string;
		/** The flags the reader sees, which a report of the profile takes along. */
		flags?: ShownFlags;
	}
	let { open, target, name, flags }: Props = $props();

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
			disabled:
				account.status === 'signed-in' && (!seat || seat === 'self' || seat === 'unavailable'),
			// Signed out, it asks to sign in first: a block is kept on the account.
			onSelect: () =>
				account.status === 'signed-in'
					? (asking = true)
					: void ensureSignedIn(t('friends.signedOut'))
		},
		{
			value: 'report',
			label: t('reports.content'),
			disabled: seat === 'self',
			onSelect: () =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.profile', { name }),
					details: [t('reports.about.room', { code: target.code }), ...flagsReported(flags)].join(
						'\n'
					),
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
