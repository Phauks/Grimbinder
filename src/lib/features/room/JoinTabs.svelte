<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import { joinTabInHash } from './join-link.ts';

	/**
	 * Join game's two ways in (Trevor, 2026-12-18, picked B: Public games and Join game are one
	 * screen): Private, a room code and this device's games, and Public, the listed games anyone
	 * can join. The words match New game's Visibility. `#public` opens Public (a game page's way
	 * back, New game) and a room's code opens Private, where it is filled in (Trevor, 2026-12-24:
	 * a scanned code opened on Public); otherwise the tab last used on this device.
	 */
	let { privateTab }: { privateTab: Snippet } = $props();

	type JoinTab = 'private' | 'public';
	const KEY = 'grim-games:join-tab';

	const hash = $derived(page.url.hash);
	// Read again as the hash changes: a room's link pressed while Join game is already open,
	// such as a friend's invite, opens Private too.
	let tab = $derived<JoinTab>(
		joinTabInHash(hash) ?? (readStored(KEY) === 'public' ? 'public' : 'private')
	);
	$effect(() => void writeStored(KEY, tab));
</script>

<Tabs
	segmented
	label={t('room.joinTitle')}
	bind:value={tab}
	tabs={[
		{ value: 'private', label: t('room.tabPrivate') },
		{ value: 'public', label: t('room.tabPublic') }
	]}
>
	{#snippet panel(value)}
		{#if value === 'private'}{@render privateTab()}{:else}
			<!-- Loaded once it is opened: most people come here with a room's code. -->
			{#await import('#lib/features/public-games/PublicGamesList.svelte')}
				<WaitingRows label={t('room.tabPublic')} />
			{:then { default: PublicGamesList }}<PublicGamesList />{/await}
			<!-- Public games scheduled ahead (plan M117). -->
			<ComingUp list="public" />{/if}
	{/snippet}
</Tabs>
