<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { fromScript, type LoadedScript } from '#lib/core/data/index.ts';
	import { scriptLogo } from '#lib/core/data/script-logo.ts';
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { parsePlayersPhase, parseSetupLook } from '#lib/core/rules/game-phase.ts';
	import { seatCandles } from '#lib/core/sync/seat-presence.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import PlayersDayStatus from '#lib/features/day/PlayersDayStatus.svelte';
	import { keepScreenAwake } from '#lib/features/day/timer-wake-lock.ts';
	import PlayerGrim from '#lib/features/player/PlayerGrim.svelte';
	import PlayerScriptActions from '#lib/features/player/PlayerScriptActions.svelte';
	import ScriptByline from '#lib/features/player/ScriptByline.svelte';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { scriptVersion } from '#lib/features/player/player-script.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { scriptShareable } from '#lib/features/scripts/share-codes.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { parseAspect } from '#lib/ui/seating/seat-layout.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { screenTheme } from '#lib/ui/themes/screen-theme.svelte.ts';
	import { sheetTheme } from '#lib/ui/themes/sheet-backgrounds.ts';
	import { forgetRoom } from './room-memory.svelte.ts';
	import { rememberRoom } from './recent-rooms.ts';
	import { RoomTown } from './town.svelte.ts';
	import SharedBoard from './SharedBoard.svelte';
	import { settingsDialog } from '#lib/features/settings/settings-dialog.svelte.ts';
	import type { EndedGame } from '#lib/features/board/game-progress.ts';

	/**
	 * Public Town (Trevor, 2026-10-26): a tablet in the middle of the table showing the
	 * players' grim. It is the player screen's Grim, top of the app and corner alike (Trevor:
	 * "same as storyteller/player shared grim"), except that it sets no guesses or notes. It
	 * opens with the room's code alone, as a phone joins, but is no player: the room sends it
	 * only what every phone already has. The screen stays on while it shows.
	 *
	 * `admin`: an admin watching from Live games (plan J31), over the admins' route and unseen.
	 * While the room holds the whole grimoire it shows that, view-only, as the Grim view link
	 * does; otherwise the town as the table sees it. Nothing is remembered on this device.
	 */
	interface Props {
		code: string;
		admin?: boolean;
	}

	let { code, admin = false }: Props = $props();

	const room = $derived(normaliseRoomCode(code));
	let town = $state.raw<RoomTown>();
	let script = $state.raw<LoadedScript>();

	onMount(() => {
		if (room) {
			town = new RoomTown(room, admin, playerSettings.current.townMatchShape);
			// Your games on Join game opens it here again (Trevor, 2026-10-26).
			if (!admin) rememberRoom(room, undefined, true);
		}
		if (!admin) keepScreenAwake(true, 'town');
		return () => {
			if (!admin) keepScreenAwake(false, 'town');
			town?.stop();
		};
	});

	// The player screen's background, as on /play (Trevor, 2026-10-25).
	$effect.pre(() => {
		return screenTheme.show(sheetTheme(playerSettings.current.sheetBackground, preferences.theme));
	});

	// The room's script draws the title, the Travellers and the corner. It is loaded here only,
	// and never becomes this device's current script, as a phone's does.
	$effect(() => {
		const sent = town?.script;
		if (!sent) return;
		let cancelled = false;
		void loadOfficialData()
			.then((data) => {
				const { script: loaded } = fromScript(sent, data);
				if (cancelled || loaded.characters.length === 0) return;
				script = loaded;
				if (room && !admin) rememberRoom(room, loaded.name, true);
			})
			.catch(() => {});
		return () => (cancelled = true);
	});

	const logo = $derived(script && scriptLogo(script));
	const version = $derived(scriptVersion(undefined, script?.meta));
	const shareable = $derived(script && scriptShareable(script, undefined));

	const status = $derived(town?.status);
	const message = $derived(
		!room
			? t('room.notACode')
			: town?.refusedReason === 'too-old'
				? t('room.tooOld')
				: town?.refusedReason === 'removed'
					? t('room.town.removed')
					: town?.refusedReason === 'waiting-room'
						? t('room.waiting.noTown')
						: status === 'refused' || status === 'closed'
							? t('room.closedOrWrong')
							: undefined
	);
	// A closed room leaves Your games, as it does for a phone.
	$effect(() => {
		if (room && !admin && (status === 'refused' || status === 'closed')) forgetRoom(room);
	});
	const table = $derived(town?.view?.public);
	/** The town in the Storyteller's board's shape (Trevor, 2026-10-27), on unless switched off. */
	const townShape = $derived(playerSettings.current.townMatchShape);
	const showTown = $derived(!message && !!script && !!table?.seats.length);
	// The Storyteller's Players says how this display draws the board (Trevor, 2026-12-18).
	$effect(() => town?.setShape(townShape));
	/**
	 * The Storyteller's day timer, as phones show it (Trevor, 2026-10-26: "During day, public
	 * Town can show the timer as well"); their board sends it during the day only.
	 */
	const dayTimer = $derived(showTown ? dayTimers.parsePublicTimer(table?.timer) : undefined);
	/** Where the game is up to, as players' phones show it (Trevor, 2026-10-26). */
	const phase = $derived(showTown ? parsePlayersPhase(table?.now) : undefined);
	const setupLook = $derived(phase ? parseSetupLook(table?.setupLook) : undefined);
	const candles = $derived(
		setupLook === 'candles' ? seatCandles(table?.seats ?? [], undefined) : undefined
	);

	/**
	 * The finished grimoire the Storyteller shared at game end (Share grim, R5), in place of the
	 * town, as on every phone's Grim tab; it goes when the game runs again or a new one begins.
	 */
	const final = $derived(showTown ? town?.revealed : undefined);
	let arrivedAt = $state(0);
	$effect(() => {
		if (final) arrivedAt = Date.now();
	});
	const over = $derived<EndedGame | undefined>(
		final ? ({ endedAt: arrivedAt, ...town?.view?.ended } as EndedGame) : undefined
	);
	/**
	 * An admin's grimoire, once drawn. The board stays while each new grimoire comes, so one
	 * that can't be shown is said in a toast and the next one that can replaces it.
	 */
	let boardReady = $state(false);
	let themeOpen = $state(false);
	let boardProblem = $state<string>();
	const showBoard = $derived(admin && !message && !!town?.grimoire);
	$effect(() => {
		if (boardProblem) toast(t('room.liveGames.boardProblem'), boardProblem);
	});
</script>

{#snippet townCorner(filled: boolean)}
	{#if filled && phase}<PlayersDayStatus {phase} timer={dayTimer} />{/if}
	<!-- The town's settings (Trevor, 2026-10-26: "pre-emptively place a setting cog next to
	     full screen"), also in Settings > Player: the board's shape. -->
	{#if table}<span class="corner-button"
			><Menu
				icon="settings"
				label={t('room.town.settings')}
				items={[
					{
						value: 'shape',
						label: t(townShape ? 'room.town.fillScreen' : 'room.town.boardShape'),
						disabled: !parseAspect(table.layout?.aspect),
						onSelect: () => playerSettings.update({ townMatchShape: !townShape })
					},
					// The board's looks beside the town, as from the player's cog (Trevor, 2026-11-18).
					{
						value: 'theme',
						label: t('settings.theme.title'),
						onSelect: () => (themeOpen = true)
					},
					// The one Settings, at its list of sections, as everywhere (Trevor, 2026-10-27).
					{
						value: 'settings',
						label: t('settings.title'),
						onSelect: () => settingsDialog.show()
					}
				]}
			/></span
		>{/if}
{/snippet}

{#if showBoard}<SharedBoard
		shared={town?.grimoire}
		room={room ?? undefined}
		history
		onReady={(r) => (boardReady = r)}
		onProblem={(p) => (boardProblem = p)}
	/>{/if}
{#if !(showBoard && boardReady)}
	<!-- The player screen's title line: the script's logo and name, its byline, Print and Share,
	     with the title under the app's buttons as on /play, so a phone has room for the name. -->
	<Page title={script?.name ?? t('room.town.title')} titleBelow>
		{#snippet lead()}
			<ScriptName name={script?.name} {logo} size="lead" />
		{/snippet}
		{#snippet actions()}
			{#if script}<PlayerScriptActions
					{script}
					{version}
					share={shareable}
					room={room ?? undefined}
				/>{/if}
		{/snippet}
		{#snippet subtitle()}
			<ScriptByline
				author={script?.meta.author}
				{version}
				storyteller={table?.storytellerName?.trim() || undefined}
				profile={room ? { roomCode: room, look: table?.storyteller } : undefined}
				inline
			/>&nbsp;
		{/snippet}

		<!-- Where the game is up to, with the day's timer, in its own row over the town as on
		     /play's Grim tab, its sky wide and its words large, to read across a table (Trevor,
		     2026-12-23); the row is kept while there is none yet, so nothing moves. -->
		<div class="status-line">
			{#if phase}<PlayersDayStatus {phase} timer={dayTimer} {setupLook} {candles} wide />{/if}
		</div>
		<div data-testid="public-town">
			{#if showTown && script && table && room}
				<!-- Full screen in the town's own top right corner (Trevor, 2026-10-26: "supposed to
				     be in the town square, and makes it so the townsquare takes up the whole
				     screen"). In full screen the title line is gone, so the game's status sits
				     beside it. The finished grimoire brings its own toolbar, full screen included,
				     as on the Grim tab. -->
				{#if final}<div class="final" data-testid="final-grimoire">
						<SharedBoard shared={final.grimoire} {over} {room} />
					</div>{:else}<PlayerGrim
						{script}
						display
						fullScreen
						corner={townCorner}
						town={{
							seats: table.seats,
							layout: table.layout,
							storytellerName: table.storytellerName,
							storyteller: table.storyteller,
							corner: table.corner,
							look: table.look,
							block: table.block,
							roomCode: room,
							pictures: town?.view?.pictures,
							profiles: town?.view?.profiles,
							followed: town?.view?.followed,
							vote: town?.view?.nominationVote,
							secretChoice: town?.view?.secretChoice
						}}
					/>{/if}
			{:else}
				<div class="message" data-testid="town-status">
					<p role={message ? 'alert' : 'status'}>
						{message ?? (status === 'offline' ? t('room.playerOffline') : t('room.town.waiting'))}
					</p>
					{#if message}<Button href={resolve(admin ? '/live-games' : '/join-game')}
							>{admin ? t('room.liveGames.title') : t('room.joinTitle')}</Button
						>{/if}
				</div>
			{/if}
		</div>
	</Page>
{/if}

<LazyDialog load={() => import('#lib/features/settings/ThemeSheet.svelte')} bind:open={themeOpen} />

<style>
	.status-line {
		display: flex;
		min-height: calc(min(7rem, 17vw) + 2 * var(--space-1));
		margin-bottom: var(--space-2);
	}
	.status-line > :global([data-testid='players-status']) {
		flex: 1;
		font-size: clamp(1rem, 3vw, 2rem);
	}
	/* The finished board, the town's height, with room under it for History's Previous and
	   Next, as on the Grim tab. */
	.final {
		position: relative;
		height: 75dvh;
		margin-bottom: calc(2 * var(--tray-h, var(--tap-target)));
	}
	.message {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
	.message p {
		margin: 0;
	}
</style>
