<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { untrack, type Component, type Snippet } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import '#lib/ui/base.css';
	import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
	import LaunchScreen from '#lib/features/about/LaunchScreen.svelte';
	import { launchUpdate } from '#lib/features/about/launch-update.svelte.ts';
	import { startItems } from '#lib/features/about/start-items.svelte.ts';
	import UpdateBanner from '#lib/features/about/UpdateBanner.svelte';
	import { updateCheck } from '#lib/features/about/update-check.svelte.ts';
	import { recordBuild } from '#lib/features/about/seen-builds.ts';
	import { buildInfo } from '#lib/build-info.ts';
	import {
		recoverMissingFile,
		recoverPreloadError,
		updateOnNavigate,
		watchAway
	} from '#lib/features/about/auto-update.svelte.ts';
	import { unlocks } from '#lib/features/achievements/unlocks.svelte.ts';
	import { glossaryDialog } from '#lib/features/glossary/glossary-dialog.svelte.ts';
	import { glossaryPopover } from '#lib/features/glossary/glossary-popover.svelte.ts';
	import { firstOpen } from '#lib/features/account/first-open.svelte.ts';
	import { firstSignIn } from '#lib/features/account/first-sign-in.svelte.ts';
	import { asksAboutPolicy } from '#lib/features/account/policy-due.ts';
	import { privacyConsent } from '#lib/features/account/privacy-consent.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { startAccount } from '#lib/features/account/start.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { settingsDialog } from '#lib/features/settings/settings-dialog.svelte.ts';
	import { profileDialog } from '#lib/features/player/profile-dialog.svelte.ts';
	import {
		isMissingBuildFile,
		isMissingPageFile,
		loadAfresh,
		staleBuild
	} from '#lib/features/offline/stale-build.svelte.ts';
	import { markStreamerMode } from '#lib/features/offline/streamer-mark.ts';
	import { keepData } from '#lib/features/settings/data/keep-data.ts';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import AdultDialog from '#lib/features/account/AdultDialog.svelte';
	import { identity, secondStep } from '#lib/features/account/identity.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { channelNow } from '#lib/features/voice-channels/channel-now.svelte.ts';
	import { roomNow } from '#lib/features/room/room-now.svelte.ts';
	import { navDrawer } from '#lib/features/shell/nav-drawer.svelte.ts';
	import AppNav from '#lib/features/shell/AppNav.svelte';
	import NavDrawer from '#lib/features/shell/NavDrawer.svelte';
	import {
		isBroadcast,
		guardBlocksReload,
		leaveTo,
		lockedDrawHidesShell,
		mustAskBeforeLeaving,
		showsAppShell,
		showsSidebar
	} from '#lib/features/shell/shell.ts';
	import { drawLock } from '#lib/features/setup/draw-lock.svelte.ts';
	import { followLabFrame } from '#lib/features/shell/app-frame.ts';
	import { hasAppSounds } from '#lib/core/sound/soundboard.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import { pageName } from '#lib/features/shell/page-names.ts';
	import PageGlow from '#lib/ui/layout/PageGlow.svelte';
	import { pageGlow } from '#lib/ui/layout/page-glow.svelte.ts';
	import { trackKeyboardInset } from '#lib/ui/keyboard-inset.ts';
	import { trackScreenHeight } from '#lib/ui/screen-height.ts';
	import { tellAppStreaming } from '#lib/features/push/push-way.ts';
	import { parseMoveHash } from '#lib/core/sync/room-move-links.ts';
	import { moving } from '#lib/features/room/move/moving.svelte.ts';
	import { followAppClosing, followAppLinks } from '#lib/ui/own-app.ts';
	import { closing } from '#lib/features/call-host/closing.svelte.ts';
	import { trackPointer } from '#lib/ui/using-mouse.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Announcer from '#lib/ui/primitives/Announcer.svelte';
	import { atSignIn, signInCovers } from '#lib/features/account/sign-in-page.ts';
	import { overlaysAside } from '#lib/ui/primitives/steps-aside.svelte.ts';
	import Toaster from '#lib/ui/primitives/Toaster.svelte';
	import { hasWorkshopDownloads } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { heldPicture } from '#lib/features/pictures/held-picture.svelte.ts';
	import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
	import { applyAppearance } from '#lib/ui/themes/apply.ts';
	import { moveTo } from '#lib/ui/storage-slot.ts';
	import { applyZoom } from '#lib/ui/page-zoom.ts';
	import { markMotion } from '#lib/ui/animations.svelte.ts';
	import { madeFonts } from '#lib/ui/fonts/made-fonts.svelte.ts';
	import { whenIdle } from '#lib/ui/when-idle.ts';
	import { screenTheme } from '#lib/ui/themes/screen-theme.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Before the first render, and again whenever the theme or a preference changes. A screen
	// with its own colours (screen-theme.svelte.ts) replaces the theme and its custom colours.
	$effect.pre(() => {
		const screen = screenTheme.current;
		applyAppearance(
			screen ?? preferences.theme,
			screen ? { ...preferences.current, colors: {} } : preferences.current,
			madeFonts.current
		);
	});

	// Two fingers zoom any page but a game's own screens (page-zoom.ts). Drawing up a room's map
	// is all dragging, so it counts as one.
	const zooms = $derived(
		(showsAppShell(page.data) && !page.url.pathname.startsWith('/spaces/')) ||
			preferences.current.allowZoom
	);
	$effect.pre(() => applyZoom(zooms));

	// Animations off (the Animations setting, or the device's Reduce motion), before the first
	// render so nothing starts moving first.
	$effect.pre(() => markMotion());

	// The interface language for this device (English until another language exists).
	$effect(() => {
		void locale.init();
	});

	// Who is signed in, checked once for every page, including games.
	$effect(() => {
		void startAccount();
	});

	// Another account came into use, here or in another tab: the page starts again with what this
	// device keeps for it (storage-slot.ts). A game on screen, or anything a reload would lose, is
	// left first; the next page asks again.
	$effect(() => {
		void page.url.pathname;
		if (account.placed || !shell || guardBlocksReload() || window.parent !== window) return;
		if (moveTo(account.user?.id)) location.reload();
	});

	// Asks the browser, silently, not to clear saved games and settings to free up space
	// (Storage plan, Trevor 2026-10-18; always on, no setting, 2026-10-19).
	$effect(() => keepData());

	// Which build ran before this one, for what the Changelog marks New (seen-builds.ts).
	$effect(() => recordBuild(buildInfo.commit));

	// Lifts dialogs above the on-screen keyboard (keyboard-inset.ts).
	$effect(() => trackKeyboardInset());

	// What fills the screen ends at its foot, above a bar held there (screen-height.ts).
	$effect(() => trackScreenHeight());

	// Whether a mouse or a finger is in use, for what only a mouse needs (using-mouse.svelte.ts).
	$effect(() => trackPointer());

	// Streamer mode, where the offline worker's notifications can read it (streamer-mark.ts).
	$effect(() => {
		void markStreamerMode(globalThis.caches, preferences.current.streamerMode);
		tellAppStreaming(preferences.current.streamerMode);
	});

	// In our own app: a room's link or a notification pressed opens here (own-app.ts).
	$effect(() =>
		followAppLinks(async ({ url, account: whose }) => {
			// Going on here with a game from the browser: nothing of this page's is asked about.
			if (parseMoveHash(new URL(url).hash)) return moving.take(new URL(url));
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- a whole address of this site
			await goto(url);
			// Staying in a game keeps the account that plays it.
			if (!whose || location.href !== new URL(url).href) return;
			const { deviceAccounts } = await import('#lib/features/account/device-accounts.ts');
			// Refused when it is in use already, or was signed out of since.
			await deviceAccounts.switchTo(whose).catch(() => {});
		})
	);

	// A link that brings someone's game here from our app or their browser (features/room/move).
	$effect(() => {
		const { url } = page;
		const { hash, href } = url;
		if (hash.startsWith('#move=')) untrack(() => void moving.take(new URL(href)));
		else if (hash.startsWith('#moved=')) untrack(() => moving.left(new URL(href)));
	});

	$effect(() => followAppClosing(() => (closing.open = true)));

	// Holds the browser's install prompt for Settings' Install app button, which loads later.
	$effect(() => installApp.listen());

	// The app's own sounds, fetched only once one is chosen (Settings > Sound).
	const appSounds = $derived(hasAppSounds(preferences.current.momentSounds));
	$effect(() => {
		if (!appSounds) return;
		let stop: (() => void) | undefined;
		let gone = false;
		import('#lib/features/sound/app-sounds.svelte.ts').then(
			({ startAppSounds }) => {
				if (!gone) stop = startAppSounds();
			},
			// Offline before it was stored: the app is silent this visit.
			() => {}
		);
		return () => {
			gone = true;
			stop?.();
		};
	});

	// Settings is the largest part of the app most visits never open, so it isn't loaded
	// before the first paint: the browser fetches it when idle, or when Settings first opens
	// (initial load review, /mnt/project-files/initial-load/findings.md).
	let SettingsModal = $state<Component>();
	let loadingSettings: Promise<unknown> | undefined;
	function loadSettings(): Promise<unknown> {
		loadingSettings ??= import('#lib/features/settings/SettingsModal.svelte').then(
			(module) => (SettingsModal = module.default),
			(error: unknown) => {
				// Tried again next time (offline before the app was stored, say).
				loadingSettings = undefined;
				throw error;
			}
		);
		return loadingSettings;
	}
	$effect(() => {
		if (!settingsDialog.open) return;
		loadSettings().catch((error) => {
			settingsDialog.open = false;
			// This build's Settings file is gone: the page moves onto the newest build.
			if (isMissingBuildFile(error) && recoverMissingFile()) return;
			reportError(error, { area: 'settings' });
		});
	});
	$effect(() => {
		const warm = () => void loadSettings().catch(() => {});
		return whenIdle(warm, { within: 5000, fallback: 3000 });
	});

	// Before the update screen, which is a child and asks as it mounts.
	startItems.from(() => import('#lib/features/workshop/start-update.ts'));
	// Workshop items on Latest update on their own once the app is idle (Trevor, 2026-12-19), or
	// sooner under the update screen (start-items.svelte.ts). Asked once, at the start: an item
	// set to Latest on Updates waits for its Update button.
	$effect(() => {
		if (!untrack(hasWorkshopDownloads)) return;
		return whenIdle(() => void startItems.start(), { within: 8000, fallback: 5000 });
	});

	// The Profile dialog loads the first time it opens (Trevor, 2026-11-15: its own dialog).
	let ProfileDialog = $state<Component>();
	let loadingProfile: Promise<unknown> | undefined;
	$effect(() => {
		if (!profileDialog.open) return;
		loadingProfile ??= import('#lib/features/player/ProfileDialog.svelte').then(
			(module) => (ProfileDialog = module.default),
			(error: unknown) => {
				loadingProfile = undefined;
				profileDialog.open = false;
				if (isMissingBuildFile(error) && recoverMissingFile()) return;
				reportError(error, { area: 'settings' });
			}
		);
	});

	// A downloaded build takes over by itself where that interrupts nothing (auto-update.svelte.ts).
	$effect(() => watchAway(() => !showsAppShell(page.data)));
	// Inside a frame of the app on its own page (the Character Analyzer's game, the Features
	// page's demo), each target opens in this app (app-frame.ts).
	$effect(() => followLabFrame());
	// A code file loaded later (a dialog, an icon set) is gone from this build: Vite reports it
	// here, and the page moves onto the newest build instead of failing (auto-update.svelte.ts).
	$effect(() => {
		const onPreloadError = (event: Event) => {
			// A page's own code: the navigation that wants it loads that page afresh.
			if (isMissingPageFile((event as Event & { payload?: unknown }).payload)) {
				return staleBuild.mark();
			}
			if (recoverPreloadError(!showsAppShell(page.data))) event.preventDefault();
		};
		window.addEventListener('vite:preloadError', onPreloadError);
		return () => window.removeEventListener('vite:preloadError', onPreloadError);
	});

	// A game in progress or a bag draw asks before any navigation leaves it (shell.ts).
	beforeNavigate((navigation) => {
		const to = navigation.to?.url ?? null;
		if (!to) return;
		if (mustAskBeforeLeaving(new URL(to.href), navigation.type, new URL(page.url.href))) {
			navigation.cancel();
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- an app URL SvelteKit resolved
			leaveTo(() => void goto(to.href));
			return;
		}
		// Out of the app, or to a file: the browser loads that itself.
		if (navigation.willUnload) return;
		// This build's files are gone (a newer build replaced them): the page loads afresh, on the
		// build the service worker holds, instead of failing (stale-build.svelte.ts).
		if (staleBuild.current && loadAfresh(to.href)) {
			// Back and forward have moved already, and cancelling would move them again.
			if (navigation.type !== 'popstate') navigation.cancel();
			return;
		}
		// Outside a game, a downloaded build takes over on the way to the next page.
		const inCall = !!channelNow.call?.place || roomNow.shown;
		const toGame = navigation.to?.route.id?.startsWith('/game/[gameId]') ?? false;
		if (updateOnNavigate(to.href, !showsAppShell(page.data) || inCall, toGame)) {
			navigation.cancel();
		}
	});

	// The sign-in page takes the place of the page that asked for it, which stays loaded under it
	// with its dialogs (sign-in-page.ts).
	const signIn = $derived(page.state.signIn);
	// Our own app's first question covers the page too, but not the sign-in page it leads to.
	const asksFirst = $derived(firstOpen.asking && !signIn && !atSignIn() && !moving.stage);
	$effect.pre(() => {
		if (signIn) signInCovers(signIn.from);
		overlaysAside.current = !!signIn || asksFirst || !!moving.stage;
	});

	// A game in progress hides the sidebar (src/lib/features/shell/shell.ts), and so
	// does a locked draw while the phone is passed round. An error screen takes the whole
	// window too (ErrorPage).
	const sidebar = $derived(
		!page.error &&
			showsSidebar(page.data) &&
			!lockedDrawHidesShell(page.url.pathname, drawLock.lockedGame)
	);
	/** One of the app's pages, with its messages and prompts: the Room has the sidebar alone. */
	const shell = $derived(sidebar && showsAppShell(page.data));

	// A game has its own call and no room for a voice channel's buttons, so opening one leaves it:
	// nobody is heard with no way to see it. Just after the effect: it follows what leaving changes,
	// and the message about it draws at once, which an effect can't do to itself.
	const channel = $derived(channelNow.call);
	$effect(() => {
		if (!shell && channel?.place) queueMicrotask(() => channel.leaveForGame());
	});
	// Out of the game, they are offered the channel again. Joining a room and choosing its game
	// are on the way to one.
	const onTheWay = $derived(['/join-game', '/new-game'].includes(page.route.id ?? ''));
	$effect(() => {
		if (shell && !onTheWay && !roomNow.shown && channel?.leftFor)
			queueMicrotask(() => channel.offerBack());
	});
	// On another page they are still in the Room, until a game's screen opens or they join a
	// channel: one call at a time.
	$effect(() => {
		if (showsSidebar(page.data) && !(shell && channel?.place)) return;
		untrack(() => roomNow.end());
	});

	// The site is closed for maintenance: a message over every page of the menu's, never over a
	// game, until the person goes on offline. Admins use the site as ever (M190).
	const closed = $derived(
		maintenance.on &&
			!maintenance.playing &&
			!maintenance.hasSeen('screen') &&
			showsAppShell(page.data) &&
			account.status !== 'checking' &&
			!account.admin &&
			window.parent === window
	);

	// The Terms or privacy policy changed while this account was signed in: asked on the first
	// page that nothing else covers, and never during a game, on this page or in a room.
	const policyChanged = $derived(
		!!account.user?.policyDue &&
			shell &&
			!maintenance.playing &&
			!closed &&
			!signIn &&
			!atSignIn() &&
			!moving.stage &&
			!launchUpdate.showing &&
			!account.user.notices?.length &&
			!firstSignIn.offer &&
			asksAboutPolicy(page.route.id) &&
			window.parent === window
	);

	// A survey may show in the corner only where nothing else asks for the person: not in a game or
	// a call, nor on the way to one, and not over an update's card, which has the same corner.
	const surveysClear = $derived(
		shell &&
			!onTheWay &&
			!channel?.place &&
			!roomNow.shown &&
			!maintenance.playing &&
			!closed &&
			!signIn &&
			!atSignIn() &&
			!asksFirst &&
			!moving.stage &&
			!launchUpdate.showing &&
			!updateCheck.ready &&
			!account.user?.notices?.length &&
			!firstSignIn.offer &&
			!policyChanged &&
			page.route.id !== '/room-vote' &&
			window.parent === window
	);
	let SurveyHere = $state<Component<{ clear: boolean }>>();
	$effect(() => {
		const load = () =>
			void import('#lib/features/surveys/later.ts')
				.then(async ({ surveyHere }) => (SurveyHere = await surveyHere()))
				// Offline before it was stored: no surveys this visit.
				.catch(() => {});
		return whenIdle(load, { within: 8000, fallback: 5000 });
	});

	// The tab says the page's name, as its heading does (page-names.ts). A page named by what it
	// shows sets its own.
	const named = $derived(pageName(page.route.id));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{named ? `${t(named)} · ${APP_NAME}` : APP_NAME}</title>
</svelte:head>

{#if pageGlow.shown && !isBroadcast(page.data)}<PageGlow />{/if}
<!-- The status bar's strip keeps the theme's colour while the page scrolls under it (an installed
     app on iPhone and iPad draws the page there; zero high elsewhere). A real element, not a
     ::before: iOS 26 and later blur the top of an installed web app unless a fixed, full-width,
     solid box sits at the top edge, and WebKit finds that box by hit-testing, which reports a
     pseudo-element as its parent (WebKit LocalFrameView::fixedContainerEdges, HitTestResult::
     setInnerNonSharedNode). Seen as a blurry app name on an iPad, 2026-11-13. -->
<div class="status-edge" aria-hidden="true"></div>
<div
	class="app-body"
	class:bare={!sidebar}
	inert={launchUpdate.showing || closed || asksFirst || !!moving.stage}
>
	{#if sidebar}<AppNav />{/if}
	<!-- `--page-start`: where the page begins, for what is fixed to the screen over it. -->
	<div
		class="app-main"
		class:covered={signIn}
		style:--page-start={navDrawer.beside ? 'calc(16 * var(--u))' : undefined}
	>
		<div class="current" inert={!!signIn}>{@render children()}</div>
		{#if signIn}
			{#await import('#lib/features/account/SignInPage.svelte') then { default: SignInPage }}<SignInPage
					ask={signIn}
				/>{/await}
		{/if}
	</div>
</div>

<!-- They went on in our app or their browser, or are coming here from there. -->
{#if moving.stage}
	{#await import('#lib/features/room/move/Moved.svelte') then { default: Moved }}<Moved />{/await}
{/if}

<!-- Our own app, opened for the first time: sign in or go on as a guest, before anything else. -->
{#if asksFirst}
	{#await import('#lib/features/account/FirstOpen.svelte') then { default: FirstOpen }}<FirstOpen
		/>{/await}
{/if}

<!-- None of the app's own dialogs, messages and prompts over what viewers of a stream see. -->
{#if !isBroadcast(page.data)}
	<SettingsModal />
	<ProfileDialog />
	<NavDrawer />
	<!-- The rulebook's popover and dialog, downloaded the first time a term or the Glossary opens. -->
	{#if glossaryPopover.term || glossaryDialog.used}
		{#await import('#lib/features/glossary/GlossaryPopover.svelte') then { default: GlossaryPopover }}<GlossaryPopover
			/>{/await}
	{/if}
	<!-- What a game that just ended unlocked, over whichever screen it ended on. -->
	{#if unlocks.cue}
		{#await import('#lib/features/achievements/UnlockShow.svelte') then { default: UnlockShow }}<UnlockShow
			/>{/await}
	{/if}
	<!-- Accepting the Terms and Privacy policy, wherever someone is signing in. -->
	{#if privacyConsent.wanted}
		{#await import('#lib/features/account/PrivacyConsent.svelte') then { default: PrivacyConsent }}<PrivacyConsent
			/>{/await}
	{/if}
	<!-- The first sign-in's question, wherever the person is by the time it is ready; never over a game. -->
	{#if shell && firstSignIn.wanted}
		{#await import('#lib/features/account/FirstSignIn.svelte') then { default: FirstSignIn }}<FirstSignIn
			/>{/await}
	{/if}
	<!-- A toast's character slots (slots.ts) draw as badges: names always show as badges. -->
	{#snippet characterBadge(id: string)}<CharacterPiece
			template="badge"
			characterId={id}
		/>{/snippet}
	{#snippet toastText(text: string, badge?: Snippet<[string]>)}<Sentence
			{text}
			fill={badge ?? characterBadge}
		/>{/snippet}
	<Toaster describe={toastText} />
	<Announcer />
	<!-- This device's call in a group's voice channel, on whichever page: its bar is the menu's
	     where that shows beside the page. -->
	{#if channel?.socket}
		{#await import('#lib/features/voice-channels/ChannelCallHere.svelte') then { default: ChannelCallHere }}<ChannelCallHere
			/>{/await}
	{/if}
	{#if shell && channel?.held?.main && channel.place && !(navDrawer.wide && !navDrawer.hidden)}
		{#await import('#lib/features/voice-channels/ChannelBar.svelte') then { default: ChannelBar }}<ChannelBar
				foot
				held={channel.held}
				call={channel.held.main}
				place={channel.place}
			/>{/await}
	{/if}
	<!-- This device's place in the Room, and its call, while another page is open. -->
	{#if roomNow.code && roomNow.parts && showsAppShell(page.data)}
		{@const { Here, Bar } = roomNow.parts}
		{#key roomNow.code}<Here code={roomNow.code} />{/key}
		{#if shell && roomNow.shown && roomNow.room && !(navDrawer.wide && !navDrawer.hidden)}
			{#key roomNow.room}<Bar foot room={roomNow.room} />{/key}
		{/if}
	{/if}
	<LazyDialog
		load={() => import('#lib/features/settings/InstallDialog.svelte')}
		bind:open={installApp.dialog}
	/>
	<AdultDialog />
	<LazyDialog
		load={() => import('#lib/features/pictures/HeldPictureDialog.svelte')}
		bind:open={heldPicture.open}
	/>
	<LazyDialog
		load={() => import('#lib/features/call-host/ClosingDialog.svelte')}
		bind:open={closing.open}
	/>
	<LazyDialog
		load={() => import('#lib/features/words/StoppedWordsDialog.svelte')}
		bind:open={stoppedWords.open}
	/>
	<LazyDialog
		load={() => import('#lib/features/account/NoticeDialog.svelte')}
		open={!!account.user?.notices?.length}
	/>
	<LazyDialog
		load={() => import('#lib/features/account/PolicyChanged.svelte')}
		open={policyChanged}
	/>
	<!-- Closed any other way than by answering counts as no; the answer itself comes first. -->
	<LazyDialog
		load={() => import('#lib/features/account/IdentityDialog.svelte')}
		bind:open={
			() => identity.asking, (open) => open || queueMicrotask(() => identity.answer(false))
		}
	/>
	<LazyDialog
		load={() => import('#lib/features/account/SecondStepDialog.svelte')}
		bind:open={
			() => secondStep.asking, (open) => open || queueMicrotask(() => secondStep.answer(false))
		}
	/>
	<UpdateBanner gamePage={!showsAppShell(page.data)} />
	{#if SurveyHere}<SurveyHere clear={surveysClear} />{/if}
	{#if maintenance.plan}
		{#await import('#lib/features/maintenance/Maintenance.svelte') then { default: Maintenance }}<Maintenance
				{closed}
				gamePage={!showsAppShell(page.data)}
			/>{/await}
	{/if}
	<!-- A vote on screen (/room-vote) is a room's, though its page keeps the menu. -->
	<LaunchScreen
		gamePage={!showsAppShell(page.data) || page.route.id === '/room-vote'}
		signingIn={!!signIn || atSignIn()}
	/>
{/if}

<style>
	/* The sidebar (wide screens only) beside the page. */
	.app-body {
		display: flex;
		flex: 1 0 auto;
		min-width: 0;
		/* Clear of a landscape phone's notch (viewport-fit=cover in app.html). */
		padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
	}
	/* Clear of the phone's status and navigation bars: there is no app header (2026-10-22) or
	   footer (2026-10-23). */
	.app-body {
		padding-block: var(--app-top) env(safe-area-inset-bottom);
	}
	/* The status bar's strip (see the element above). Opaque and the screen's full width, or
	   WebKit doesn't take it as the top edge's colour and blurs the edge instead. */
	.status-edge {
		position: fixed;
		inset: 0 0 auto;
		z-index: var(--z-raised);
		height: var(--app-top);
		background: var(--surface);
	}
	.app-main {
		flex: 1;
		min-width: 0;
	}
	.current {
		display: contents;
	}
	/* Out of sight but still laid out at its width, so a board or a chat is as it was after. */
	.covered {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
	}
	.covered > .current {
		display: block;
		grid-area: 1 / 1;
		block-size: 0;
		overflow: clip;
		visibility: hidden;
	}
	.covered > :global(:not(.current)) {
		grid-area: 1 / 1;
		inline-size: 100%;
	}
</style>
