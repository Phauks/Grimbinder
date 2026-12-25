<script lang="ts">
	import { onMount } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { withRoomHost } from '#lib/features/room/host-later.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { PublicLanguage } from '#lib/core/sync/public-games.ts';
	import { draftListing, readListingDraft, writeListingDraft } from './listing-draft.ts';
	import { languageOptions } from './public-game-text.ts';
	import NewGameGroups from '#lib/features/groups/NewGameGroups.svelte';

	/**
	 * New game's Visibility card (Trevor, 2026-12-18: "public or private toggle"): Public lists the
	 * game about to start in Public games, Private doesn't; and its listing, there to edit only
	 * while it is Public. Off, kept in place and saying why (`off`), for Local, which has no
	 * room, and for a game that can't be listed yet. `/new#public` (Public games' Host a
	 * public game) starts with it on. Under Public, the room's language, so people find rooms in
	 * theirs (Trevor, 2026-12-23, picked A); off while Private. Then whether spectators may join,
	 * public or private (Trevor, 2026-12-23, picked A). Below it, "Show in (group)" for the
	 * Storyteller's groups (plan M119).
	 */
	let { off }: { off?: string } = $props();
	const disabled = $derived(!!off);

	let on = $state(false);
	let editing = $state(false);
	let signIn = $state(false);
	let groupSwitches = $state<NewGameGroups>();
	let language = $state<PublicLanguage>(readListingDraft().listing.language);
	/** Whether people may join without a seat, public or private (Trevor, 2026-12-23, A). */
	let spectators = $state(readListingDraft().spectators);

	function setSpectators(value: boolean) {
		spectators = value;
		writeListingDraft({ ...readListingDraft(), spectators: value });
	}

	function setLanguage(value: PublicLanguage) {
		language = value;
		const draft = readListingDraft();
		draft.listing.language = value;
		writeListingDraft(draft);
	}
	/** Turned on with no name yet: on once the listing is saved. */
	let turningOn = false;
	$effect(() => {
		if (!editing) turningOn = false;
	});

	onMount(() => {
		if (location.hash === '#public') {
			on = true;
			history.replaceState(history.state, '', location.pathname + location.search);
		}
	});

	async function turn(value: boolean) {
		if (value) await account.checked();
		if (!value) {
			on = false;
		} else if (account.status !== 'signed-in') {
			signIn = true;
		} else if (!(await ensureAdult('public-games'))) {
			on = false;
		} else if (!readListingDraft().listing.name) {
			turningOn = true;
			editing = true;
		} else {
			on = true;
		}
	}

	/**
	 * Called as the game starts: lists the room with the planned seats, which the board's own
	 * replace once it has them. False, with the reason shown, when it can't start yet.
	 */
	export function start(seats: number): boolean {
		if (!on || disabled) {
			if (!disabled) void withRoomHost((host) => host.spectators.set(spectators));
			groupSwitches?.start();
			return true;
		}
		if (account.status !== 'signed-in') {
			signIn = true;
			return false;
		}
		if (!account.user?.adult) {
			void ensureAdult('public-games');
			return false;
		}
		const draft = readListingDraft();
		if (!draft.listing.name) {
			editing = true;
			return false;
		}
		const listing = draftListing(draft, Date.now(), seats);
		void withRoomHost((host) => {
			host.listing.set(listing);
			host.spectators.set(spectators);
			host.prepare();
		});
		groupSwitches?.start();
		return true;
	}
</script>

<PageSection title={t('public-games.visibility')} card>
	{#snippet aside()}
		{#if on && !disabled}
			<Button variant="quiet" icon="edit" onclick={() => (editing = true)}
				>{t('public-games.listing')}</Button
			>
		{/if}
	{/snippet}
	<Toggle
		label={t('public-games.public')}
		checked={on && !disabled}
		{disabled}
		note={off}
		onChange={turn}
	/>
	<Select
		label={t('public-games.language')}
		value={language}
		options={languageOptions()}
		disabled={!on || disabled}
		onChange={(v) => setLanguage(v as PublicLanguage)}
	/>
	<Toggle
		label={t('public-games.spectators')}
		checked={spectators && !disabled}
		{disabled}
		onChange={setSpectators}
	/>
	<NewGameGroups bind:this={groupSwitches} {off} />
</PageSection>
<LazyDialog
	load={() => import('./ListingDialog.svelte')}
	bind:open={editing}
	onSave={() => {
		language = readListingDraft().listing.language;
		if (turningOn) on = true;
		turningOn = false;
	}}
/>
<SignInSheet
	bind:open={signIn}
	reason={t('public-games.signInBody')}
	onSignedIn={() => void (on || turn(true))}
/>
