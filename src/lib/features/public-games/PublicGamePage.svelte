<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import {
		asksRecordingConsent,
		seatedCount,
		shownTags,
		type PublicGame
	} from '#lib/core/sync/public-games.ts';
	import type { SlowTerms } from '#lib/core/sync/slow-game.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import ListingFacts from './ListingFacts.svelte';
	import ListingSeats from './ListingSeats.svelte';
	import ListingTags from './ListingTags.svelte';
	import AcceptRulesSheet from '#lib/features/join-rules/AcceptRulesSheet.svelte';
	import JoinRulesView from '#lib/features/join-rules/JoinRulesView.svelte';
	import { acceptRoomRules, termsToAgree } from '#lib/features/join-rules/accepted.svelte.ts';
	import { loadPublicGame, pingPublicGame } from './public-games-api.ts';
	import { playsText } from './public-game-text.ts';
	import NeedsDialog from '#lib/features/room/NeedsDialog.svelte';
	import NeedsList from '#lib/features/room/NeedsList.svelte';
	import OwnFileInspect from '#lib/features/room/OwnFileInspect.svelte';
	import OwnFileRows from '#lib/features/room/OwnFileRows.svelte';
	import OwnMark from '#lib/features/room/OwnMark.svelte';
	import { fetchRoomPreview, streamedText } from '#lib/features/room/room-preview.ts';
	import { untrusted } from '#lib/features/room/room-answers.svelte.ts';
	import { unanswered } from '#lib/features/room/room-needs.svelte.ts';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import type { OwnFile } from '#lib/core/sync/own-files.ts';

	/**
	 * A listed game's own page (Trevor, 2026-12-17, option B): what the host wrote, its facts and
	 * its seats as they are now. Join opens the room's join page, where a seat can be taken or
	 * the game watched; Public games need an account, so a signed-out reader is asked first.
	 */
	let { code }: { code: string } = $props();

	let game = $state<PublicGame>();
	/** Not listed (any more), or the list couldn't be reached. */
	let missing = $state<'gone' | 'failed'>();
	let ping = $state<number>();
	let streamedBy = $state<string>();
	/** What a slow game keeps (plan M198), agreed to with the rules. */
	let slow = $state.raw<SlowTerms>({});
	let now = $state(Date.now());
	let sharing = $state(false);
	/** Asking about the Workshop items the game uses that this player lacks (room-needs.ts). */
	let asking = $state(false);
	const lacking = $derived(unanswered(code, game?.needs));
	/** The Storyteller's own files, not on the Workshop, this player hasn't trusted yet. */
	const own = $derived(untrusted(code, game?.own));
	let inspecting = $state<OwnFile>();

	async function load() {
		try {
			// With it, whether it is streamed live: a newcomer knows before joining.
			const [listed, room] = await Promise.all([
				loadPublicGame(code),
				fetchRoomPreview(code).catch(() => undefined)
			]);
			game = listed;
			streamedBy = room?.streamedBy;
			const { slow: isSlow, standIn } = room?.joinRules ?? {};
			slow = { ...(isSlow && { slow: isSlow }), ...(standIn && { standIn }) };
			missing = game ? undefined : 'gone';
			now = Date.now();
		} catch {
			if (!game) missing = 'failed';
		}
	}

	onMount(() => {
		void load();
		void pingPublicGame(code).then((ms) => (ping = ms));
		const timer = setInterval(() => void load(), 15_000);
		return () => clearInterval(timer);
	});

	const url = $derived(
		globalThis.location
			? new URL(resolve('/public-games/[code]', { code }), location.href).href
			: ''
	);

	/** Join game's Public tab (JoinTabs). */
	const publicTab = `${resolve('/join-game')}#public` as ResolvedPathname;

	/**
	 * The game's rules, accepted before joining (core/join-rules; Trevor picked A, 2026-12-19),
	 * and its being recorded or streamed, agreed to the same way (Trevor, 2026-12-24).
	 */
	let accepting = $state(false);
	const rules = $derived(game?.listing.rules);
	const recorded = $derived(game ? asksRecordingConsent(game.listing) : false);
	const tags = $derived(game ? shownTags(game) : []);

	async function join() {
		if (!(await ensureSignedIn(t('public-games.signInBody')))) return;
		if (!(await ensureAdult('public-games'))) return;
		else if (termsToAgree(code, { rules, recorded: recorded || undefined, ...slow }))
			accepting = true;
		else accepted();
	}

	function accepted() {
		if (lacking.length || own.length) asking = true;
		else enter();
	}

	function accept(rules: JoinRules | undefined) {
		acceptRoomRules(code, { rules, recorded: recorded || undefined, ...slow });
		accepting = false;
		accepted();
	}

	const enter = () => void goto(resolve('/join/[code]', { code }));
</script>

<Page title={game?.listing.name ?? t('public-games.title')}>
	{#snippet subtitle()}
		{#if game}<span class="sub">{playsText(game)}</span>{#if game.own?.length}&nbsp;<OwnMark
				/>{/if}{/if}
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="share"
			label={t('public-games.share')}
			disabled={!game}
			onclick={() => (sharing = true)}
		/>
		<!-- A listing that breaks the Terms (Trevor, 2026-12-22). -->
		<IconButton
			icon="report"
			label={t('reports.content')}
			disabled={!game}
			onclick={() =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.publicGame', {
						name: game?.listing.name ?? formatRoomCode(code)
					}),
					about: { kind: 'game', id: code }
				})}
		/>
	{/snippet}
	{#snippet side()}
		{#if game}
			<div class="side">
				<Button variant="accent" icon="join" onclick={join} data-testid="public-game-join"
					>{t('public-games.join')}</Button
				>
				<ListingFacts {game} {ping} {now} />
				{#if streamedBy !== undefined}<p class="streamed">{streamedText(streamedBy)}</p>{/if}
			</div>
		{/if}
	{/snippet}
	{#if missing}
		<NoneState text={t(missing === 'gone' ? 'public-games.gone' : 'public-games.loadFailed')} />
		<Button icon="players" href={publicTab}>{t('public-games.backToList')}</Button>
	{:else if game}
		<PageSection title={t('public-games.about')}>
			{#if game.listing.description}<p class="about">{game.listing.description}</p>{/if}
			{#if tags.length}<ListingTags {tags} />{/if}
			{#if !game.listing.description && !tags.length}<NoneState
					icon="info"
					text={t('none.about')}
				/>{/if}
		</PageSection>
		<PageSection title={t('join-rules.title')}>
			{#if game.listing.rules}<JoinRulesView rules={game.listing.rules} />{:else}<NoneState
					testid="public-game-rules-none"
					icon="conduct"
					text={t('none.rules')}
				/>{/if}
		</PageSection>
		<PageSection title={t('room.needs.title')}>
			{#if game.needs?.length || !game.own?.length}<NeedsList needs={game.needs ?? []} />{/if}
			{#if game.own?.length}<OwnFileRows files={game.own} inspect={(f) => (inspecting = f)} />{/if}
		</PageSection>
		<PageSection title={t('public-games.seats')}>
			{#snippet aside()}<span class="sub"
					>{t('public-games.seatedOf', {
						seated: seatedCount(game!),
						seats: game!.seats.length
					})}</span
				>{/snippet}
			{#if game.seats.length}<ListingSeats seats={game.seats} />{:else}<NoneState
					icon="players"
					text={t('none.seats')}
				/>{/if}
		</PageSection>
	{/if}
</Page>

<AcceptRulesSheet
	bind:open={accepting}
	name={game?.listing.name ?? ''}
	{rules}
	{recorded}
	{slow}
	onAccept={accept}
/>
<NeedsDialog bind:open={asking} {code} needs={lacking} {own} onDone={enter} />
<OwnFileInspect {code} bind:file={inspecting} />
<Dialog bind:open={sharing} title={t('public-games.share')}>
	<SharePanel
		{url}
		title={game?.listing.name ?? t('public-games.title')}
		qrLabel={t('room.qrLabel')}
		pending=""
		code={{ label: t('public-games.joinCode'), value: formatRoomCode(code) }}
	/>
</Dialog>

<style>
	.sub {
		color: var(--on-surface-muted);
	}
	.side {
		display: grid;
		gap: var(--space-4);
	}
	.streamed {
		margin: 0;
		font-weight: 700;
	}
	.about {
		margin: 0 0 var(--space-2);
		max-inline-size: 60ch;
		line-height: calc(1.45 * var(--line-spacing));
		white-space: pre-line;
	}
</style>
