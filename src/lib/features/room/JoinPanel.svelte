<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { normaliseRoomCode, ROOM_CODE_LENGTH, scannedRoom } from '#lib/core/sync/room-code.ts';
	import { ensureTerms } from '#lib/features/account/guest-terms.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import type { QrFrameCollector } from '#lib/core/codes/qr-frames.ts';
	import { offlineHash, offlineRoomFrom, scannedScriptHash } from '#lib/features/scripts/share.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import CodeEntry from './CodeEntry.svelte';
	import SlowGameTold from './SlowGameTold.svelte';
	import VoteChoice from './VoteChoice.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { streamerMode } from '#lib/ui/streamer-mode.ts';
	import type { RoomPlayer } from './player.svelte.ts';
	import { forgetRoom, thisPhonesRemovedProbe } from './room-memory.svelte.ts';
	import type { joinRoom } from './join-room.ts';
	import { acceptRoomRules, termsToAgree } from '#lib/features/join-rules/accepted.svelte.ts';
	import { refusedText } from './refused-text.ts';
	import { rateGame } from './rate-game.svelte.ts';
	import { roomPlace } from './party-route.ts';
	import { isCodeFrame, roomInJoinHash } from './join-link.ts';
	import SwitchPlace from './move/SwitchPlace.svelte';
	import { followScript, unfollowRoom } from './followed-script.svelte.ts';
	import { fetchRoomPreview, streamedText, type GamePreview } from './room-preview.ts';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import type { JoinTerms } from '#lib/core/sync/room.ts';
	import { rememberRoom } from './recent-rooms.ts';
	import { leaveWithoutAsking } from '#lib/features/shell/shell.ts';
	import { finalGrimoire } from './final-grimoire.svelte.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import ScriptByline from '#lib/features/player/ScriptByline.svelte';
	import { seatToPick } from '#lib/core/sync/room-seating-open.ts';

	/**
	 * Joining a live room on a phone: the code form (with the game it opens), then one "You" row
	 * over /play's tabs, which says where this phone sits (plan J12: no Room tab), and the
	 * Specters vote. The player sets only the name that shows, from You on the title line
	 * (YouDialog, plan E2); the Storyteller seats them (Trevor, 2026-10-25).
	 */
	interface Props {
		/** The room's code; undefined shows the code form. */
		code?: string;
		/**
		 * A typed code was entered. Without it the phone goes to /join/[code]; /play's Room
		 * tab switches rooms in place.
		 */
		onCode?: (code: string) => void;
		/** Told whether the phone is in a room (not the code form), for the page around it. */
		onJoined?: (joined: boolean) => void;
		/** Told the Storyteller's name the room gives, for the share text around it. */
		onStoryteller?: (name: string | undefined) => void;
		/** Told when the phone has a seat here, or has asked for one, as it does or on its return. */
		onSeated?: () => void;
		/** Told whether a room vote is open, when the ballot is the page's content (2026-10-26). */
		onVoting?: (voting: boolean) => void;
		/**
		 * Whether the code form shows while the phone is not in a room (Join game); /play's
		 * own row for the last room shows nothing then.
		 */
		entry?: boolean;
		/** Told whether this phone has no seat yet and could take one (seatToPick). */
		onSeatToPick?: (unseated: boolean) => void;
		/**
		 * While this phone has a seat to pick, the status box says Select seat and opens this
		 * (Trevor, 2026-11-16: away from the Grim tab, where seats are picked).
		 */
		selectSeat?: () => void;
		/**
		 * What joins a room and shows it. The page brings it (`join-room.ts`), as Home only ever
		 * shows the code form and shouldn't download it.
		 */
		joining?: typeof joinRoom;
		/** The code form is Join game's bar across the page (CodeEntry). */
		bar?: boolean;
		/** Above the code form, in its column (Home's last game and Create room, plan M69). */
		lead?: Snippet;
		/** The column beside the code form: Home's games to play. */
		beside?: Snippet;
		/** Under the code form, in its column (Home's tour, on a first visit). */
		under?: Snippet;
	}

	let {
		code,
		onCode,
		onJoined,
		onStoryteller,
		onSeated,
		onVoting,
		onSeatToPick,
		selectSeat,
		entry = true,
		joining,
		bar = false,
		lead,
		beside,
		under
	}: Props = $props();

	const valid = $derived(code === undefined ? null : normaliseRoomCode(code));
	let player = $state.raw<RoomPlayer>();

	/** Bumped to open the room again, once its rules are accepted (core/join-rules). */
	let attempt = $state(0);
	const dropRoom = (room: RoomPlayer) => joining?.dropRoom(room);
	$effect(() => {
		if (!valid || !joining) return;
		void attempt;
		// Only the code is tracked: opening the room reads settings (the avatar, the frame).
		const p = untrack(() => joining.useRoom(valid));
		player = p;
		return () => joining.releaseRoom(p);
	});

	// The player's avatar, frame, picture, tag-line and details go to the room as they pick
	// them (plan R6; 2026-11-01).
	$effect(() => {
		void playerSettings.current.avatar;
		void playerSettings.current.frame;
		void playerSettings.current.flags;
		void playerSettings.current.pronouns;
		void playerSettings.current.flavour;
		void playerSettings.current.details;
		void achievementSets.shown;
		void avatarPicture.url;
		void player?.view;
		void player?.sendLook();
	});

	// The game's script becomes this phone's current script, for /play.
	$effect(() => {
		const sent = player?.script;
		const keep = player?.keepScript ?? false;
		const room = valid;
		if (!sent || !room || !inRoom) return;
		let cancelled = false;
		void followScript(sent, room, keep)
			.then((loaded) => {
				if (cancelled || !loaded) return;
				if (valid) rememberRoom(valid, loaded.name);
			})
			.catch(() => {});
		return () => (cancelled = true);
	});

	const view = $derived(player?.view);
	const status = $derived(player?.status);
	/** Not once they only went on in our app or their browser (room/move). */
	const out = $derived(
		status === 'closed' || (status === 'refused' && player?.refusedReason !== 'moved')
	);
	/** In a room (not the code form): the script, your seat and the table show. */
	const inRoom = $derived(!!valid && !out);
	// A party game (core/party), and the Room before a game, have screens of their own. A
	// room this device is out of keeps its last view, which would send it back there for ever.
	$effect(() => {
		if (!view || !valid || !inRoom) return;
		const here = resolve('/join/[code]', { code: valid });
		let moved = false;
		void roomPlace(view, valid).then((to) => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- roomPlace resolves it
			if (!moved && to !== here) leaveWithoutAsking(() => void goto(to));
		});
		return () => (moved = true);
	});
	// Waiting to be let in, on a screen of its own too (features/waiting-room).
	const waits = $derived(!!player?.waiting);
	$effect(() => {
		if (!waits || !valid || !inRoom) return;
		const to = `${resolve('/room')}#${valid}`;
		// The code rides in the hash, which never reaches the server; the path is resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		leaveWithoutAsking(() => void goto(to, { replaceState: true }));
	});
	$effect(() => onJoined?.(inRoom));
	/** A room vote is open: its ballot is the screen, under the room row (Trevor, 2026-10-26). */
	const balloting = $derived(inRoom && !!view?.scriptVote);
	$effect(() => onVoting?.(balloting));
	/**
	 * Someone without an account who didn't accept the Terms (guest-terms.svelte.ts): this device
	 * never spoke to the room, which keeps any seat it had, and may accept them from here.
	 */
	const turnedForTerms = $derived(status === 'refused' && player?.refusedReason === 'terms');
	async function readTerms() {
		if (await ensureTerms()) openAgain();
	}
	// A closed or refused room is forgotten, so /play's Room tab opens on the code form.
	$effect(() => {
		if (valid && !turnedForTerms && out) forgetRoom(valid);
	});
	// Out of the room, its game closes on this device, which lands on the room's join screen,
	// saying why, with no script or tabs: closed, or removed by the Storyteller (plan J37; Trevor,
	// 2026-10-31). A room found gone on /play was only the last one: nothing to say there.
	const saysWhy = $derived(
		turnedForTerms || status === 'closed' || player?.refusedReason === 'removed'
	);
	$effect(() => {
		if (!valid || inRoom) return;
		unfollowRoom(valid);
		if (!entry && saysWhy)
			void goto(resolve('/join/[code]', { code: valid }), { replaceState: true });
	});
	const seats = $derived(view?.public?.seats ?? []);
	const storyteller = $derived(view?.public?.storytellerName);
	$effect(() => onStoryteller?.(storyteller));
	const mine = $derived(view?.me.seatId);
	$effect(() => {
		if (view?.me.name || mine) untrack(() => onSeated?.());
	});
	/** The seat this phone sits in, for tests to read; the screen doesn't say it. */
	const mySeat = $derived(seats.find((x) => x.seatId === mine)?.seatNumber);
	const unseated = $derived(inRoom && !!view && !view.following && seatToPick(view));
	$effect(() => onSeatToPick?.(unseated));
	/** Select seat in the status box, away from the Grim tab (Trevor, 2026-11-16). */
	const askSeat = $derived(unseated ? selectSeat : undefined);
	/**
	 * This phone's link to the room, for the status box: joining until the room first answers,
	 * then offline whenever it is reconnecting, at any point of the game (Trevor, 2026-11-16).
	 */
	const link = $derived(
		status === 'offline' ? ('offline' as const) : view ? ('open' as const) : ('joining' as const)
	);

	// Specters: a spectators' vote opens over the page, once for each new vote.
	const vote = $derived(view?.vote);
	let voting = $state(false);
	// Leaving the room takes its Game over sheet with it.
	$effect(() => () => void (rateGame.open = false));
	let seenVote: string | undefined;
	$effect(() => {
		const id = vote?.voteId;
		if (id && id !== seenVote) voting = true;
		if (!id) voting = false;
		seenVote = id;
	});

	const transferDialog = () => import('./TransferClaimDialog.svelte');
	/**
	 * The Storyteller handed this phone's account the room (plan F14): Room transfer opens with
	 * what comes and Take over, no code to type.
	 */
	let offerOpen = $state(false);
	let offersSeen = 0;
	$effect(() => {
		const offers = player?.transferOffers ?? 0;
		if (offers <= offersSeen) return;
		offersSeen = offers;
		offerOpen = true;
	});

	function openRoom(roomCode: string) {
		if (onCode) onCode(roomCode);
		else void goto(resolve('/join/[code]', { code: roomCode }));
	}

	/*
	 * A phone that came by the room's link, and not through the code form, is turned away by a
	 * room with something to agree to (CodeEntry says what), and its Rules sheet opens then.
	 */
	let rulesGate = $state<JoinTerms & { code: string }>();
	let acceptingRules = $state(false);

	function acceptRules(rules: JoinRules | undefined) {
		if (!rulesGate) return;
		const { code, recorded, slow, standIn } = rulesGate;
		acceptRoomRules(code, { rules, recorded, slow, standIn });
		acceptingRules = false;
		openAgain();
	}

	/** Says hello again to a room that turned this phone away. */
	function openAgain() {
		if (player) dropRoom(player);
		attempt++;
	}

	/** The Storyteller turned this phone away at the waiting room; it may ask again. */
	const turnedAway = $derived(status === 'refused' && player?.refusedReason === 'turned-away');
	const turnedForRules = $derived(
		status === 'refused' && ['rules', 'recorded', 'slow'].includes(player?.refusedReason ?? '')
	);
	$effect(() => {
		const room = valid;
		if (!turnedForRules || !room) return;
		const abort = new AbortController();
		void fetchRoomPreview(room, abort.signal)
			.then((game) => {
				if (!game?.joinRules) return;
				rulesGate = { code: room, ...game.joinRules };
				acceptingRules = true;
			})
			.catch(() => {});
		return () => abort.abort();
	});

	// A listed game takes newcomers who are signed in: the room is asked again once they are.
	const turnedForAccount = $derived(status === 'refused' && player?.refusedReason === 'sign-in');
	$effect(() => {
		// Turned away while signed in (a sign-in that has ended): asking would join again without end.
		if (turnedForAccount && untrack(() => account.status) !== 'signed-in')
			void ensureSignedIn(t('room.signInPublic')).then((ok) => ok && joinSignedIn());
	});
	function joinSignedIn() {
		if (player) dropRoom(player);
		attempt++;
	}

	// A listed game is for people 18 or over: the room asks, and joins once they say so.
	const turnedForAge = $derived(status === 'refused' && player?.refusedReason === 'age');
	$effect(() => {
		if (!turnedForAge) return;
		void ensureAdult('public-games').then((adult) => {
			if (adult) openAgain();
		});
	});

	/*
	 * Share grim (Trevor, 2026-10-20, plan R5): when the finished grimoire the Storyteller
	 * shared arrives, /play turns to its Grim tab, where it shows (Trevor, 2026-10-24). So does
	 * Grim view, when the Storyteller gives it (2026-11-16).
	 */
	const shown = $derived(player?.revealed?.gameId ?? (player?.view?.grimView && 'grim-view'));
	let seenShown: string | undefined;
	$effect(() => {
		const id = shown || undefined;
		if (id && id !== seenShown) finalGrimoire.open = true;
		if (!id) finalGrimoire.open = false;
		seenShown = id;
	});
</script>

{#if !inRoom && entry}
	{#if code !== undefined}
		<p class="problem" role="alert">
			{valid ? refusedText(player) : t('room.notACode')}
		</p>
		{#if turnedForTerms || turnedAway}
			<div class="again">
				<Button onclick={turnedAway ? openAgain : readTerms}>
					{t(turnedAway ? 'room.waiting.askAgain' : 'room.termsRead')}
				</Button>
			</div>
		{/if}
	{/if}
	<!-- Home: once there is room, the code on the left and the games to play on the right
	     (Trevor, 2026-10-28). -->
	<div class="continue">
		<div class="columns" class:split={beside && code === undefined}>
			<div class="entry-column">
				{#if lead}<div class="lead">{@render lead()}</div>{/if}
				<CodeEntry onOpen={openRoom} {bar} />
				{@render under?.()}
			</div>
			{#if beside && code === undefined}<div class="beside">{@render beside()}</div>{/if}
		</div>
	</div>
{:else if inRoom && player && joining}
	<joining.RoomRow
		{player}
		{link}
		selectSeat={askSeat}
		mySeat={mine}
		seatNumber={mySeat}
		{balloting}
		onRate={() => (rateGame.open = true)}
	/>
{/if}

<Dialog bind:open={voting} title={t('room.vote.title')}>
	<!-- What the vote is for, as the Storyteller set it (Specters, Trevor 2026-10-18). -->
	{#if vote?.ability}<p class="ability" data-testid="spectator-ability">{vote.ability}</p>{/if}
	<ul class="vote" data-testid="spectator-vote">
		{#each vote?.options ?? [] as option (option)}
			{@const s = seats.find((x) => x.seatId === option)}
			<li>
				<VoteChoice
					mark={s?.seatNumber}
					pressed={vote?.choice === option}
					disabled={status !== 'open'}
					onclick={() => player?.vote(option)}
					>{#if s?.playerName}<PlayerBadge name={s.playerName} />{:else}{t('common.seat', {
							number: s?.seatNumber ?? 0
						})}{/if}</VoteChoice
				>
			</li>
		{/each}
	</ul>
</Dialog>

{#if valid && inRoom}<SlowGameTold code={valid} game={view?.public} />{/if}
{#if player}<LazyDialog
		load={() => import('./FeedbackSheet.svelte')}
		{player}
		bind:open={rateGame.open}
	/>{/if}
{#if player}<LazyDialog
		load={transferDialog}
		bind:open={offerOpen}
		roomCode={player.code}
		offered
	/>{/if}

<LazyDialog
	load={() => import('#lib/features/join-rules/AcceptRulesSheet.svelte')}
	bind:open={acceptingRules}
	name={rulesGate?.name ?? ''}
	rules={rulesGate?.rules}
	recorded={rulesGate?.recorded}
	slow={rulesGate}
	onAccept={acceptRules}
/>

<style>
	.entry-column {
		display: grid;
		gap: var(--space-3);
		align-content: start;
		min-width: 0;
	}
	/* As wide as the code form under it, so their edges line up. */
	.lead {
		display: grid;
		gap: var(--space-2);
		width: 100%;
		max-width: calc(28 * var(--u));
		margin-inline: auto;
	}
	.beside {
		display: grid;
		gap: var(--space-5);
	}
	.continue {
		container: continue / inline-size;
	}
	.columns {
		display: grid;
		gap: var(--space-5);
		align-items: start;
	}
	@container continue (min-width: 48rem) {
		.columns.split {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		}
	}
	.problem {
		margin: 0;
		color: var(--on-surface-muted);
	}
	/* As wide as its words, not the page. */
	.again {
		display: flex;
	}
	.ability {
		margin: 0 0 var(--space-2);
	}
	.vote {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
