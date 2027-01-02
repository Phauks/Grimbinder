<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import { asksRecordingConsent, type PublicGame } from '#lib/core/sync/public-games.ts';
	import type { SlowTerms } from '#lib/core/sync/slow-game.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { acceptRoomRules, termsToAgree } from '#lib/features/join-rules/accepted.svelte.ts';
	import { untrusted } from '#lib/features/room/room-answers.svelte.ts';
	import { unanswered } from '#lib/features/room/room-needs.svelte.ts';
	import { fetchRoomPreview, slowTerms } from '#lib/features/room/room-preview.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Joining a game in Public games, from its page or its row on Join game: an account and being
	 * 18 first, then its rules (core/join-rules; Trevor picked A, 2026-12-19) with its being
	 * recorded or streamed, agreed to the same way (Trevor, 2026-12-24), then what it uses that
	 * this device lacks. Its room opens after, where a seat can be taken or the game watched.
	 */
	let game = $state.raw<PublicGame>();
	/** What a slow game keeps (plan M198), agreed to with the rules. */
	let slow = $state.raw<SlowTerms>({});
	let accepting = $state(false);
	/** Asking about the Workshop items the game uses that this player lacks (room-needs.ts). */
	let asking = $state(false);

	const code = $derived(game?.code ?? '');
	const rules = $derived(game?.listing.rules);
	const recorded = $derived(game ? asksRecordingConsent(game.listing) : false);
	const lacking = $derived(unanswered(code, game?.needs));
	/** The Storyteller's own files, not on the Workshop, this player hasn't trusted yet. */
	const own = $derived(untrusted(code, game?.own));

	/** `terms` are a slow game's, when the page has read them; its room is asked otherwise. */
	export async function join(listed: PublicGame, terms?: SlowTerms) {
		if (!(await ensureSignedIn(t('public-games.signInBody')))) return;
		if (!(await ensureAdult('public-games'))) return;
		game = listed;
		slow = terms ?? (listed.slow ? await readTerms(listed.code) : {});
		if (termsToAgree(code, { rules, recorded: recorded || undefined, ...slow })) accepting = true;
		else accepted();
	}

	/** A room that can't be reached asks for them itself. */
	const readTerms = (room: string) => fetchRoomPreview(room).then(slowTerms, (): SlowTerms => ({}));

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

<LazyDialog
	load={() => import('#lib/features/join-rules/AcceptRulesSheet.svelte')}
	bind:open={accepting}
	name={game?.listing.name ?? ''}
	{rules}
	{recorded}
	{slow}
	onAccept={accept}
/>
<LazyDialog
	load={() => import('#lib/features/room/NeedsDialog.svelte')}
	bind:open={asking}
	{code}
	needs={lacking}
	{own}
	onDone={enter}
/>
