<script lang="ts">
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { draftListing, readListingDraft } from './listing-draft.ts';
	import { tellListingRefused } from './listing-refused.ts';

	/**
	 * Whether the Room is private, joined by its code or an invite, or listed in Public games
	 * (Trevor, 2027-01-02, picked A: a switch in the list, like Location). Under it, the listing,
	 * to edit only while the Room is public. One with no name yet is written first, and the Room is
	 * public once it is saved.
	 */
	let { disabled = false }: { disabled?: boolean } = $props();
	const host = roomHost();
	const listing = $derived(host.listing.shown);
	let editing = $state(false);

	// One turned down before this screen opened was told of then.
	let told = host.listing.refused;
	$effect(() => {
		const { refused } = host.listing;
		if (refused !== told) tellListingRefused(refused);
		told = refused;
	});

	async function turn(to: 'private' | 'public'): Promise<void> {
		if (to === 'private') {
			host.listing.set(null);
			return;
		}
		if (!(await ensureSignedIn(t('public-games.signInBody')))) return;
		if (!(await ensureAdult('public-games'))) return;
		const draft = readListingDraft();
		if (draft.listing.name) host.listing.set(draftListing(draft, Date.now()));
		else editing = true;
	}
</script>

<div class="visibility" data-testid="room-visibility">
	<!-- eslint-disable-next-line grim/dropdown-choice -- Trevor picked this pill, 2027-01-02 (option A) -->
	<ChoiceGroup
		label={t('public-games.visibility')}
		layout="joined"
		value={listing ? 'public' : 'private'}
		options={[
			{ value: 'private', label: t('public-games.private') },
			{ value: 'public', label: t('public-games.public') }
		]}
		{disabled}
		onChange={turn}
	/>
	<div class="listing">
		<span class="what">{t('public-games.listing')}</span>
		<span class="name" data-testid="room-listing"
			>{#if listing}{listing.name}{:else}<NoneState inline />{/if}</span
		>
		<IconButton
			icon="edit"
			label={t('public-games.editListing')}
			disabled={disabled || !listing}
			onclick={() => (editing = true)}
		/>
	</div>
</div>

<LazyDialog load={() => import('./ListingDialog.svelte')} bind:open={editing} where="room" />

<style>
	.visibility {
		display: grid;
		gap: var(--space-2);
	}
	.listing {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--space-3);
	}
	.listing > :global(:last-child) {
		grid-column: 2;
		grid-row: 1 / span 2;
	}
	.what {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	/* One line, so a long name never moves what is under it. */
	.name {
		min-block-size: calc(2 * var(--u));
		line-height: calc(2 * var(--u));
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
