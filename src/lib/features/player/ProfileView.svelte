<script lang="ts">
	import { onMount } from 'svelte';
	import { shownFlags } from '#lib/core/profile/flags.ts';
	import { DEFAULT_FRAME, FRAME_REACH, PULSE_ROOM, seatFrame } from '#lib/core/frames/index.ts';
	import { HistorySummary } from '#lib/features/history/history-summary.svelte.ts';
	import PlayerNameRow from '#lib/features/room/PlayerNameRow.svelte';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import FairPlayNotice from '#lib/features/show/FairPlayNotice.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import SettingFrame from '#lib/ui/settings/SettingFrame.svelte';
	import { avatarPicture } from './avatar-picture.svelte.ts';
	import AvatarPictureRow from './AvatarPictureRow.svelte';
	import FlavourTextRow from './FlavourTextRow.svelte';
	import FlagsRow from './FlagsRow.svelte';
	import NameColourRow from './NameColourRow.svelte';
	import LinksRow from './LinksRow.svelte';
	import PronounsRow from './PronounsRow.svelte';
	import PlayerProfileDialog from './PlayerProfileDialog.svelte';
	import StorytellerRatingRow from './StorytellerRatingRow.svelte';
	import ProfileDetailsRows from './ProfileDetailsRows.svelte';
	import { playerSettings } from './player-settings.svelte.ts';
	import { SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { supportStatus } from '#lib/features/support/support-status.svelte.ts';
	import PlanMarkRow from '#lib/features/support/PlanMarkRow.svelte';
	import CreditsNameRow from '#lib/features/support/CreditsNameRow.svelte';
	import CreditsPictureRow from '#lib/features/support/CreditsPictureRow.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import AdultRow from '#lib/features/account/AdultRow.svelte';
	import AccountCard from '#lib/features/account/AccountCard.svelte';
	import AccountSheet from '#lib/features/account/AccountSheet.svelte';
	import ProfileAchievements from '#lib/features/achievements/ProfileAchievements.svelte';
	import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
	import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
	import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import { profileDialog } from './profile-dialog.svelte.ts';

	/**
	 * The player's Profile (Trevor, 2026-10-27): who they are at every table, apart from how
	 * their screen looks. Their seat as others see it stays pinned, at the top on a phone or in
	 * its own column on a wide screen, with who they are signed in as under it; every laurel,
	 * colour, motion and word they share is below it. One view for the Profile page and the
	 * dialog Settings opens over a game (Trevor, 2026-12-18: Profile and Account on one page,
	 * the account behind one button, A).
	 */
	let {
		surface,
		accountOpen = $bindable(false)
	}: {
		/** `dialog` pins the seat over the dialog's own padding; `page` at the page's top. */
		surface: 'dialog' | 'page';
		accountOpen?: boolean;
	} = $props();
	const group = $derived(surface === 'page' ? 'h2' : 'h3');

	const name = $derived(joinedRoom.player?.view?.me.name ?? savedPlayerName());
	const frame = $derived(seatFrame(playerSettings.current.frame));
	const flags = $derived(shownFlags(playerSettings.current.flags));

	// Admins only, with the Support page, until that opens (plan M196).
	const supporting = $derived(account.status === 'signed-in' && (SUPPORT_OPEN || account.admin));
	const mark = $derived(supportStatus.shownMark);
	$effect(() => {
		if (supporting) void supportStatus.load();
	});

	// History's counts beside the seat on a wide screen (Home's card shows them on a phone).
	const history = new HistorySummary();
	onMount(() => history.load());

	// Tapping the seat shows the profile as everyone else at the table sees it, over the
	// Profile so nothing moves (Trevor, 2026-11-16).
	let showing = $state(false);
	let paneWidth = $state(0);
	let screenHeight = $state(0);
	const words = $derived({
		...(playerSettings.current.pronouns ? { pronouns: playerSettings.current.pronouns } : {}),
		...(playerSettings.current.flavour ? { tagline: playerSettings.current.flavour } : {}),
		...(playerSettings.current.details ? { details: playerSettings.current.details } : {}),
		...(achievementSets.profile.length ? { achievements: achievementSets.profile } : {})
	});

	/** Search, open on the Workshop's laurels or their motions (Trevor, 2026-12-18, 2026-12-24). */
	const findLaurels = {
		get label() {
			return t('player.frameFind');
		},
		onclick: (kind: 'laurel' | 'laurel-motion') => {
			profileDialog.open = false;
			openSearch(kind);
		}
	};

	/**
	 * The room a seat shown by itself needs round it, as a share of its size, so the widest
	 * laurel at the height of a pulse and the name never run into the text below (Trevor,
	 * 2026-11-03). The same for every frame, so picking one moves nothing.
	 */
	const PULSE = 1 + PULSE_ROOM;
	const ROOM = (0.5 + FRAME_REACH) * PULSE - 0.5;
	const room = (size: number) => `${ROOM * size}px`;

	/** Wide enough for the seat's own column beside the choices. */
	const wide = $derived(paneWidth > 640);
	// Small enough on a phone that the choices keep most of the screen below it.
	const seatSize = $derived(
		wide
			? Math.min((paneWidth * 0.36) / (1 + 2 * ROOM), screenHeight * 0.3)
			: Math.min((paneWidth * 0.36) / (1 + 2 * ROOM), screenHeight * 0.14)
	);
</script>

<svelte:window bind:innerHeight={screenHeight} />

{#snippet seat(size: number)}
	<SeatDisc
		{size}
		{name}
		number={1}
		avatar={playerSettings.current.avatar}
		picture={avatarPicture.url}
		{frame}
		{flags}
		{mark}
		growIn={false}
	/>
{/snippet}

{#snippet face()}
	<AvatarFace avatar={playerSettings.current.avatar} {name} picture={avatarPicture.url} />
{/snippet}

<div
	class="layout"
	class:wide
	class:page={surface === 'page'}
	bind:clientWidth={paneWidth}
	data-testid="profile"
>
	<div class="pinned">
		<button
			type="button"
			class="enlarge"
			aria-label={t('player.seeAsOthers')}
			data-testid="profile-preview"
			style:padding={room(seatSize)}
			onclick={() => (showing = true)}
			>{#if seatSize}{@render seat(seatSize)}{/if}</button
		>
		<!-- Everyone at the table sees this look, so it mustn't hint at a character (Trevor,
		     2026-10-29: a warning, not a lock), behind an info button in the corner so it isn't
		     so loud (2026-11-16). -->
		<span class="fair-play"><FairPlayNotice kind="profile" info /></span>
		<span class="account"><AccountCard onOpen={() => (accountOpen = true)} /></span>
		{#if wide}<div class="stats">
				<StatCards stats={history.counts} testid="profile-stats" />
			</div>{/if}
	</div>
	<div class="choices">
		<svelte:element this={group} class="group">{t('player.profileLook')}</svelte:element>
		<!-- The laurel round this player's seat token, sent with their initials (L4, A1): the
		     app's frames and the laurels in their Library (2026-12-18). -->
		<SettingFrame
			label={t('player.frame')}
			colourLabel={t('player.frameColour')}
			motionLabel={t('player.frameMotion')}
			value={playerSettings.current.frame ?? DEFAULT_FRAME}
			defaultValue={DEFAULT_FRAME}
			onChange={(next) =>
				playerSettings.update({ frame: next === DEFAULT_FRAME ? undefined : next })}
			{face}
			laurels={libraryLaurels.list}
			motions={libraryMotions.list}
			find={findLaurels}
			testid="player-frame-setting"
		/>
		<!-- The player's own picture on their seat (2026-10-27). -->
		<AvatarPictureRow {name} />
		<svelte:element this={group} class="group">{t('player.profileAbout')}</svelte:element>
		<p class="seen-by">{t('player.seenByAll')}</p>
		<!-- This phone's name: in its room while it is in one, else kept for the next (Trevor,
		     2026-10-28: the Profile is where the player name is set). -->
		<PlayerNameRow player={joinedRoom.player} />
		<!-- Their pronouns (2026-12-22), and a line about themselves, their tag-line on their profile (2026-10-28, 2026-11-01). -->
		<PronounsRow />
		<!-- Flags beside their name or round their picture (2026-12-23), as each person picks. -->
		<FlagsRow />
		<NameColourRow />
		<FlavourTextRow />
		<!-- Their pages on other sites (2026-12-23), over the switch that decides who sees them. -->
		<LinksRow />
		<!-- Who sees all this outside a game (2026-12-22): only friends until this is on. -->
		<SettingToggle
			label={t('player.publicProfile')}
			description={t('player.publicProfile.who')}
			checked={playerSettings.current.publicProfile}
			onChange={async (publicProfile) => {
				if (!(await ensureSignedIn(t('player.signInToShare')))) return;
				playerSettings.update({ publicProfile });
				// Links and flags reach everyone only at 18 or over; without that they stay with friends.
				if (!publicProfile) return;
				if (playerSettings.current.links) void ensureAdult('profile-links');
				else if (playerSettings.current.flags?.everyone) void ensureAdult('profile-flags');
			}}
		/>
		<!-- Their 18 or over answer, beside what needs it: links and flags for everyone, the rating. -->
		<AdultRow onProfile />
		<StorytellerRatingRow />
		<!-- A word a code gave them (plan M216); with Pro and Supporter below for who may have those. -->
		{#if !supporting && account.user?.marks}<PlanMarkRow />{/if}
		<!-- Their own details, such as "Favorite script", all optional (Trevor, 2026-11-01).
		     Last, so adding one moves nothing above it. -->
		<ProfileDetailsRows />
		{#if supporting}
			<svelte:element this={group} class="group">{t('support.supporter')}</svelte:element>
			<PlanMarkRow />
			<CreditsNameRow />
			<CreditsPictureRow />
		{/if}
		<!-- The achievements they show, and the way to all of them (Trevor, 2026-12-24: their own
		     page), last: it only grows. -->
		<svelte:element this={group} class="group">{t('achievements.title')}</svelte:element>
		<ProfileAchievements onleave={() => (profileDialog.open = false)} />
	</div>
</div>

<AccountSheet bind:open={accountOpen} />

<PlayerProfileDialog
	bind:open={showing}
	{name}
	avatar={playerSettings.current.avatar}
	picture={avatarPicture.url}
	frame={playerSettings.current.frame}
	{flags}
	{mark}
	{words}
/>

<style>
	.layout {
		display: grid;
		gap: var(--space-3);
	}
	.layout.wide {
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		align-items: start;
	}
	/* The seat stays in view while the choices scroll under it: held at the dialog's own top,
	   over the dialog's padding, in the dialog's colour. */
	.pinned {
		position: sticky;
		top: calc(-1 * var(--space-4));
		z-index: var(--z-pinned-bar);
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		margin-block-start: calc(
			-1 * var(--space-4)
		); /* overlap-ok: over the dialog's own top padding, so the pinned seat covers what scrolls under it */
		padding-block: var(--space-4) var(--space-2);
		border-bottom: var(--control-border);
		background: var(--dialog-background);
	}
	/* On its own page a phone scrolls the seat away with the page; a wide screen keeps it in
	   its column. */
	.page .pinned {
		position: relative;
		z-index: auto;
		margin-block-start: 0;
		padding-block-start: 0;
		background: none;
	}
	.page.wide .pinned {
		position: sticky;
		top: var(--space-3);
	}
	.account {
		justify-self: stretch;
	}
	.group {
		margin: var(--space-4) 0 var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.group:first-child {
		margin-block-start: 0;
	}
	.seen-by {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.wide .pinned {
		border-bottom: 0;
	}
	/* In the corner, beside the seat's own room, so it moves nothing. */
	.fair-play {
		position: absolute;
		inset-block-start: var(--space-3);
		inset-inline-start: 0;
	}
	/* The totals from the left edge (Trevor, 2026-11-16), not bunched in the middle. */
	.stats {
		justify-self: stretch;
	}
	.choices {
		display: grid;
		min-width: 0;
	}
	.enlarge {
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
		cursor: pointer;
	}
</style>
