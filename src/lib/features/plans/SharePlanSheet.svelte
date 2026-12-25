<script lang="ts">
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { payments } from './payments-client.ts';

	/**
	 * Who is on the plan someone shares (Trevor, 2026-12-24: "multiple ppl can be at the same time
	 * and share"): friends in the app, each switched on or off.
	 */
	interface Props {
		open?: boolean;
		shared: NonNullable<PaymentsStatus['shared']>;
		onDone: (status: PaymentsStatus) => void;
	}
	let { open = $bindable(false), shared, onDone }: Props = $props();

	let busy = $state(false);
	const left = $derived(shared.places - shared.people.length);
	const isOn = ({ id }: FriendAccount) => shared.people.some((person) => person.id === id);
	const nameOf = ({ username }: FriendAccount) => username ?? t('friends.noUsername');

	$effect(() => {
		if (open) void friends.load();
	});

	async function put(friend: FriendAccount, on: boolean): Promise<void> {
		busy = true;
		try {
			onDone(await payments.share(friend.id, on));
		} catch (e) {
			toast(t('plans.mine.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

{#snippet label(friend: FriendAccount)}{nameOf(friend)}{/snippet}
{#snippet actions(friend: FriendAccount)}
	<Toggle
		label={t('plans.share.on', { name: nameOf(friend) })}
		hideLabel
		checked={isOn(friend)}
		disabled={busy || (left <= 0 && !isOn(friend))}
		onChange={(on) => put(friend, on)}
	/>
{/snippet}

<BottomSheet bind:open title={t('plans.share.title')}>
	<div class="share" data-testid="share-plan">
		<p>{t('plans.share.how')} {t('plans.share.left', { count: left })}</p>
		<div class="list" {@attach moreGlow}>
			<FriendRows
				items={friends.data?.friends}
				key={(friend) => friend.id}
				testid="share-friends"
				none={{ icon: 'friends', text: t('none.friends') }}
				person={(friend) => friend}
				{label}
				{actions}
			/>
		</div>
	</div>
</BottomSheet>

<style>
	.share {
		display: grid;
		gap: var(--space-3);
		padding-block-end: var(--space-2);
	}
	p {
		margin: 0;
	}
	.list {
		max-block-size: 45dvh;
		overflow: auto;
	}
</style>
