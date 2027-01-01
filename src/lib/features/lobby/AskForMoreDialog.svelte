<script lang="ts">
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * "Need more players?" (plan M242): friends and each of your groups as switches, all on,
	 * then Ask.
	 */
	let {
		open = $bindable(false),
		code,
		title,
		onAsked
	}: {
		open?: boolean;
		/** The room to ask into. */
		code: string;
		/** The game's name; empty before one is chosen. */
		title: string;
		onAsked: () => void;
	} = $props();

	let withFriends = $state(true);
	/** Groups switched off here; the rest are asked. */
	let off = $state<string[]>([]);
	let busy = $state(false);
	/** Friends already in the room, who aren't invited; unread until the room answers. */
	let here = $state<string[]>();

	$effect(() => {
		if (!open) return;
		here = undefined;
		void friends.load();
		void groups.load();
		void friends.invite({ code, title }).then(
			(answer) => (here = answer.here),
			() => (here = [])
		);
	});

	const mine = $derived((groups.data ?? []).filter((group) => !group.pending));
	/** How many friends the press would invite; unread until both lists are. */
	const invitees = $derived(
		here && friends.data?.friends.filter((friend) => !here!.includes(friend.id)).length
	);
	const hasFriends = $derived(!!invitees);
	const chosen = $derived(mine.map((group) => group.code).filter((each) => !off.includes(each)));
	// Nothing goes before the number of friends it would invite is shown.
	const nobody = $derived(
		(withFriends && invitees === undefined) || (!(hasFriends && withFriends) && !chosen.length)
	);

	async function ask(): Promise<void> {
		busy = true;
		try {
			const answer = await friends.ask({
				code,
				title,
				friends: hasFriends && withFriends,
				groups: chosen
			});
			if (answer.ok || answer.reason === 'soon') {
				open = false;
				onAsked();
			} else toast(t('room.ask.failed'));
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('room.ask.failed'));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('room.ask.title')} description={t('room.ask.lasts')}>
	<Toggle
		label={invitees ? t('room.ask.invite', { count: invitees }) : t('room.ask.friends')}
		checked={hasFriends && withFriends}
		disabled={!hasFriends}
		onChange={(on) => (withFriends = on)}
	/>
	{#each mine as group (group.code)}
		<Toggle
			label={group.name}
			checked={!off.includes(group.code)}
			onChange={(on) => (off = on ? off.filter((c) => c !== group.code) : [...off, group.code])}
		/>
	{/each}
	{#snippet actions()}
		<Button variant="accent" disabled={busy || nobody} onclick={ask}>{t('room.ask.ask')}</Button>
	{/snippet}
</Dialog>
