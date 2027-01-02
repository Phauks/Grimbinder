<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { QrFrameCollector } from '#lib/core/codes/qr-frames.ts';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import { normaliseRoomCode, ROOM_CODE_LENGTH, scannedRoom } from '#lib/core/sync/room-code.ts';
	import type { JoinTerms } from '#lib/core/sync/room.ts';
	import { ensureTerms } from '#lib/features/account/guest-terms.svelte.ts';
	import { acceptRoomRules, termsToAgree } from '#lib/features/join-rules/accepted.svelte.ts';
	import ScriptByline from '#lib/features/player/ScriptByline.svelte';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { offlineHash, offlineRoomFrom, scannedScriptHash } from '#lib/features/scripts/share.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { streamerMode } from '#lib/ui/streamer-mode.ts';
	import { isCodeFrame, roomInJoinHash } from './join-link.ts';
	import SwitchPlace from './move/SwitchPlace.svelte';
	import { thisPhonesRemovedProbe } from './room-memory.svelte.ts';
	import { fetchRoomPreview, streamedText, type GamePreview } from './room-preview.ts';

	/**
	 * Where a room's code is typed or scanned, with the game it opens and Join: a card in its
	 * column on Home, and Join game's `bar` across the top of its page (plan M273; Trevor,
	 * 2027-01-02, picked "A: Code, your games, one list"). Either keeps its height as a game is
	 * found.
	 */
	interface Props {
		/** Join was pressed for a room, its rules accepted. */
		onOpen: (code: string) => void;
		/** One strip where there is room, and a card of three short rows on a phone. */
		bar?: boolean;
	}
	let { onOpen, bar = false }: Props = $props();

	const wide = new MediaQuery('min-width: 62rem', true);
	let typed = $state('');
	// The room's link and QR open Join game with its code filled in (Trevor, 2026-10-26), so
	// the person picks Join as player, Grim view or Public Town.
	// As the form opens, and when a room's link is pressed while it is open: what is typed
	// after is the person's own.
	const fromLink = $derived(roomInJoinHash(page.url.hash));
	$effect.pre(() => {
		if (fromLink) typed = fromLink;
	});

	// Once all six digits are in, the page shows which game the code opens (Trevor,
	// 2026-10-19), so a mistyped code is caught before joining.
	const typedCode = $derived(normaliseRoomCode(typed));
	let lookup = $state.raw<
		| { code: string; state: 'looking' }
		| { code: string; state: 'found'; game: GamePreview }
		| { code: string; state: 'none' | 'failed' }
	>();
	$effect(() => {
		const c = typedCode;
		if (!c) {
			lookup = undefined;
			return;
		}
		const abort = new AbortController();
		lookup = { code: c, state: 'looking' };
		thisPhonesRemovedProbe(c)
			.then((probe) => fetchRoomPreview(c, abort.signal, probe))
			.then(
				(game) => (lookup = game ? { code: c, state: 'found', game } : { code: c, state: 'none' }),
				() => {
					if (!abort.signal.aborted) lookup = { code: c, state: 'failed' };
				}
			);
		return () => abort.abort();
	});
	/**
	 * The Storyteller removed this phone from that game (plan J37): it is told here, as the
	 * code is typed, and can't join (Trevor, 2026-10-31: "it should show error before you get to
	 * that screen").
	 */
	const blocked = $derived(lookup?.state === 'found' && !!lookup.game.removed);
	const found = $derived(lookup?.state === 'found' && !blocked ? lookup.game : undefined);
	/** Joining goes ahead when the lookup fails (offline Worker, too many tries): the room page says why. */
	const canJoin = $derived(!blocked && (lookup?.state === 'found' || lookup?.state === 'failed'));
	const lookupText = $derived(
		blocked
			? t('room.removedYou')
			: lookup?.state === 'looking'
				? t('room.lookingUp')
				: lookup?.state === 'none'
					? t('room.noGame')
					: lookup?.state === 'failed'
						? t('room.lookupFailed')
						: ''
	);

	/*
	 * A game in Public games with rules (Trevor picked A, 2026-12-19): the Rules sheet opens as
	 * Join is pressed, and the room is joined once they are accepted. A game tagged Recorded or
	 * streamed asks the same way (`recorded`; Trevor, 2026-12-24: "consent before joining"), and a
	 * slow game says what it keeps (`slow`).
	 */
	let gate = $state<JoinTerms & { code: string }>();
	let accepting = $state(false);

	function accept(rules: JoinRules | undefined) {
		if (!gate) return;
		const { code, recorded, slow, standIn } = gate;
		acceptRoomRules(code, { rules, recorded, slow, standIn });
		accepting = false;
		onOpen(code);
	}

	let transferOpen = $state(false);

	async function enterCode(event: SubmitEvent) {
		event.preventDefault();
		if (!lookup || !canJoin) return;
		// Asked over the form, so Cancel leaves the code and its game as they are.
		if (!(await ensureTerms()) || !lookup) return;
		const terms = found?.joinRules;
		if (terms && termsToAgree(lookup.code, terms)) {
			gate = { code: lookup.code, ...terms };
			accepting = true;
			return;
		}
		onOpen(lookup.code);
	}

	/*
	 * Scan a code (plan J2, 2026-10-22): the Share screen's QR code read in the app, or an
	 * older players link, or a room code on its own.
	 */
	let scanning = $state(false);
	let scanProblem = $state('');
	/** An animated code's frames read so far (offline codes, Trevor 2026-10-26). */
	let scanProgress = $state('');
	let scanPieces = $state.raw<boolean[]>([]);
	/** The live room an animated code's frames name, carried on to /play (2026-10-27). */
	let scanRoom: string | undefined;
	let frames: QrFrameCollector | undefined;
	/** The camera and what reads an animated code, downloaded the first time someone scans. */
	async function loadScanner() {
		const [scanner, { QrFrameCollector }] = await Promise.all([
			import('#lib/ui/share/QrScanner.svelte'),
			import('#lib/core/codes/qr-frames.ts')
		]);
		frames ??= new QrFrameCollector();
		return scanner;
	}
	$effect(() => {
		if (scanning) return;
		scanProblem = '';
		scanProgress = '';
		scanPieces = [];
		scanRoom = undefined;
		frames = undefined;
	});
	function scanned(text: string): boolean {
		const frame = frames?.add(text);
		if (frame) scanRoom = offlineRoomFrom(text) ?? scanRoom;
		if (frame?.kind === 'frame') {
			scanProblem = '';
			scanProgress = t('share.scan.frames', { read: frame.read, total: frame.total });
			scanPieces = frame.have;
			return false;
		}
		if (frame?.kind === 'bytes') {
			scanning = false;
			const room = scanRoom ? `&r=${scanRoom}` : '';
			// The script travels in the hash, which never reaches the server; the path is resolved.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			void goto(`${resolve('/play')}${offlineHash(frame.bytes)}${room}`);
			return true;
		}
		const room = scannedRoom(text);
		if (!room) {
			if (openScannedScript(text)) return true;
			scanProblem = t('room.scanNotRoom');
			return false;
		}
		scanning = false;
		// A players' code fills the boxes and shows its game, so the choice of Join as player
		// or ⋯ (Public Town) is still the person's (Trevor, 2026-10-26: one QR, no third).
		typed = room.code;
		return true;
	}

	/*
	 * One frame of an animated code, opened by a phone's own camera app (`/join-game#q=...`, or
	 * `#r=<room>&q=...` when it names the live room; Trevor, 2026-10-27): the scanner opens
	 * here, with that frame already in, to read the rest.
	 */
	onMount(() => {
		if (!isCodeFrame(location.hash)) return;
		const first = location.hash;
		history.replaceState(history.state, '', location.pathname + location.search);
		scanning = true;
		void loadScanner().then(() => scanned(first));
	});

	/**
	 * A script's link (a Share screen's QR code, or an offline code, Trevor 2026-10-26) opens
	 * on this app's own /play, whichever site made it, so an offline code needs no internet.
	 */
	function openScannedScript(text: string): boolean {
		const hash = scannedScriptHash(text);
		if (!hash) return false;
		scanning = false;
		// The script travels in the hash, which never reaches the server; the path is resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(`${resolve('/play')}${hash}`);
		return true;
	}
</script>

{#snippet label()}<label class="like-heading" for="room-code">{t('room.codeLabel')}</label
	>{/snippet}
{#snippet boxes()}
	<CodeField
		id="room-code"
		bind:value={typed}
		length={ROOM_CODE_LENGTH}
		covered={streamerMode()}
		group={3}
		centred={!bar}
		large={!bar || !wide.current}
	/>
{/snippet}
{#snippet join()}
	<Button
		type="submit"
		variant="accent"
		disabled={!canJoin}
		aria-label={t('room.join')}
		data-testid="join-as-player"
	>
		{t(bar ? 'public-games.join' : 'room.join')}
	</Button>
{/snippet}
{#snippet others()}
	<!-- A camera icon, not words (Trevor, 2026-10-23). -->
	<IconButton icon="scan" label={t('share.scan')} onclick={() => (scanning = true)} />
	<!-- Public Town and Room transfer are for fewer people, so they wait behind ⋯ and Join
	     as player stays the one big button (Trevor, 2026-10-26). -->
	<Menu
		label={t('room.moreWays')}
		items={[
			// A tablet for the middle of the table shows the players' grim (Public Town,
			// Trevor 2026-10-26).
			{
				value: 'town',
				label: t('room.town.title'),
				disabled: !canJoin,
				onSelect: () => {
					if (lookup) void goto(resolve('/town/[code]', { code: lookup.code }));
				}
			},
			// Another Storyteller's device hands this one the room (Trevor, 2026-10-28).
			{
				value: 'transfer',
				label: t('room.transfer.title'),
				disabled: lookup?.state !== 'found',
				onSelect: () => (transferOpen = true)
			}
		]}
	/>
{/snippet}
<!-- Who runs the game, its table and who streams it: a line each on the card, one line here. -->
{#snippet about(game: GamePreview)}
	{#if !bar}<ScriptByline author={game.author} inline />{/if}
	{#if game.storyteller}
		<span data-testid="game-storyteller"
			>{t('room.storytellerLine', { name: game.storyteller })}</span
		>
	{/if}
	{#if game.streamedBy !== undefined}<span data-testid="game-streamed"
			>{streamedText(game.streamedBy)}</span
		>{/if}
	{#if game.seats !== undefined}
		<span
			>{bar
				? t('public-games.seatedOf', { seats: game.seats, seated: game.seated ?? 0 })
				: t('room.tableSize', { seats: game.seats, seated: game.seated ?? 0 })}</span
		>
	{/if}
{/snippet}
<!-- Always this size, so the game arriving moves nothing. Only a found game has a logo; until
     then the status line has the whole box (Trevor, 2026-10-31). -->
{#snippet preview()}
	<section
		class="game"
		class:found={!!found}
		aria-label={t('room.gameToJoin')}
		aria-live="polite"
		data-testid="room-preview"
	>
		{#if found}
			<ScriptName
				name={found.name}
				logo={found.logo}
				logoRoom={!bar || !!found.logo}
				empty={t('room.noGameYet')}
			>
				{#snippet sub()}{#if bar}<span class="about">{@render about(found)}</span
						>{:else}{@render about(found)}{/if}{/snippet}
			</ScriptName>
		{:else}
			<p class="game-status" role="status">{lookupText}</p>
		{/if}
	</section>
{/snippet}

<form class={bar ? 'bar' : 'card'} onsubmit={enterCode}>
	{@render label()}
	{#if bar}
		<div class="others">{@render others()}</div>
		<div class="boxes">{@render boxes()}</div>
		{@render preview()}
		<div class="go">{@render join()}</div>
	{:else}
		{@render boxes()}
		{@render preview()}
		<div class="entry">{@render join()}{@render others()}</div>
	{/if}
	<SwitchPlace code={lookup?.code} join disabled={!canJoin} />
</form>
<Dialog bind:open={scanning} title={t('share.scan')}>
	{#if scanning}{#await loadScanner() then { default: QrScanner }}<QrScanner
				onRead={scanned}
				problem={scanProblem}
				progress={scanProgress}
				pieces={scanPieces}
			/>{/await}{/if}
</Dialog>
{#if lookup}<LazyDialog
		load={() => import('./TransferClaimDialog.svelte')}
		bind:open={transferOpen}
		roomCode={lookup.code}
	/>{/if}
<LazyDialog
	load={() => import('#lib/features/join-rules/AcceptRulesSheet.svelte')}
	bind:open={accepting}
	name={gate?.name ?? ''}
	rules={gate?.rules}
	recorded={gate?.recorded}
	slow={gate}
	onAccept={accept}
/>

<style>
	form {
		display: grid;
		align-content: start;
		min-width: 0;
		box-sizing: border-box;
		width: 100%;
		border: 1px solid var(--border);
		background: var(--surface-raised);
	}
	/* The code, the game it opens and Join, down the middle of the page, in one bordered box
	   set off from the page (Trevor, 2026-10-28). */
	.card {
		justify-items: center;
		gap: var(--space-4);
		max-width: calc(28 * var(--u));
		margin-inline: auto;
		padding: var(--space-4);
		border-radius: var(--radius-md);
		text-align: center;
	}
	.card :global(.button) {
		min-width: calc(10 * var(--u));
	}
	/* Styled as the section titles below it (Trevor, 2026-11-15). */
	label {
		font-size: var(--section-title-size);
		letter-spacing: 0.04em;
		white-space: nowrap;
	}
	.bar {
		grid-template:
			'label others' auto
			'boxes boxes' auto
			'game go' auto / minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) var(--space-4) var(--space-4);
		border-radius: var(--radius-lg);
	}
	.bar label {
		grid-area: label;
	}
	.others {
		grid-area: others;
		display: flex;
		justify-content: flex-end;
		margin-inline-end: calc(-1 * var(--space-2));
	}
	.boxes {
		grid-area: boxes;
		min-width: 0;
	}
	.go {
		grid-area: go;
		display: grid;
		min-width: calc(6.5 * var(--u));
	}
	.game {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		text-align: start;
	}
	.card .game {
		/* Room for the name, the author, the Storyteller and the table, so none of them moves the page. */
		min-height: calc(9 * var(--u));
		padding: var(--space-3);
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
	}
	/* Its room is kept, with no outline until there is a game to show (Trevor, 2026-12-31). */
	.card .game:not(.found) {
		border-color: transparent;
		justify-content: center;
		text-align: center;
	}
	/* The box is raised already, so the game it opens sits back in the page's own surface. */
	.card .game.found {
		border-style: solid;
		background: var(--surface);
	}
	/* The name over two lines about it: a phone wraps who runs it and who streams it. */
	.bar .game {
		grid-area: game;
		min-height: 4.5rem;
	}
	.about {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.about > :global(span:not(:last-child))::after {
		content: ' · ';
	}
	.game-status {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.entry {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}
	.bar > :global([data-testid='switch-place']) {
		grid-column: 1 / -1;
		justify-self: start;
	}
	@media (min-width: 62rem) {
		.bar {
			grid-template: 'label boxes game go others' auto / auto auto minmax(0, 1fr) auto auto;
			gap: var(--space-2) var(--space-4);
			padding: var(--space-2) var(--space-4);
		}
		.bar .game {
			min-height: 3.5rem;
		}
		.about {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
	}
</style>
