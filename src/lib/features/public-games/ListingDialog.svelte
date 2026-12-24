<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		MAX_LISTING_DESCRIPTION,
		MAX_LISTING_NAME,
		type PublicLanguage
	} from '#lib/core/sync/public-games.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { AGES } from '#lib/core/ages.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		STARTS_IN,
		draftListing,
		readListingDraft,
		writeListingDraft,
		type ListingDraft,
		type StartsIn
	} from './listing-draft.ts';
	import { languageOptions, startText } from './public-game-text.ts';
	import TagPick from './TagPick.svelte';
	import JoinRulesEditor from '#lib/features/join-rules/JoinRulesEditor.svelte';
	import type { JoinRulesText } from '#lib/core/join-rules/join-rules.ts';

	/**
	 * The Storyteller's public listing: what strangers read about the game in Public games. From
	 * New game it is kept for the game about to start; in a game (`inGame`, More > Session) it
	 * also lists the room, or takes it off the list. Seats are the game's own, never set here.
	 */
	let {
		open = $bindable(false),
		inGame = false,
		onSave
	}: { open?: boolean; inGame?: boolean; onSave?: () => void } = $props();

	const host = roomHost();
	const wide = new MediaQuery('min-width: 56rem', true);
	let draft = $state<ListingDraft>(readListingDraft());
	let listed = $state(false);

	// Each time it opens, and again when the room says its listing, until something is changed here:
	// the room says it on every connect, as after signing in, and what was typed must stay.
	let filled: string | undefined;
	const shown = () => JSON.stringify([draft, listed, rulesValue]);
	$effect(() => {
		if (!open) {
			filled = undefined;
			return;
		}
		void host.listing.current;
		untrack(() => {
			if (filled !== undefined && filled !== shown()) return;
			fill();
			filled = shown();
		});
	});
	function fill(): void {
		const next = readListingDraft();
		const current = host.listing.current;
		// In a game, the room's own listing is what is shown.
		if (inGame && current) {
			const { name, description, tags, players, language, talk, rules } = current;
			next.listing = {
				name,
				description,
				tags,
				players,
				language,
				talk,
				...(rules ? { rules } : {})
			};
		}
		const { rules } = next.listing;
		draft = next;
		listed = !!current;
		rulesValue = {
			text: rules?.text ?? '',
			...(rules?.template ? { template: rules.template } : {})
		};
	}

	/**
	 * The rules a newcomer accepts before joining (core/join-rules; Trevor, 2026-12-18: "Also allow
	 * rules to be set for lobbies and public rooms"); none when left empty.
	 */
	let rulesValue = $state<JoinRulesText>({ text: '' });

	// The room turned the listing down: say why.
	$effect(() => {
		const refused = host.listing.refused;
		if (refused === 'sign-in') toast(t('public-games.listRefusedSignIn'));
		else if (refused === 'age')
			toast(t('public-games.listRefusedAge', { age: AGES['public-games'] }));
		else if (refused === 'suspended') toast(t('public-games.listRefusedSuspended'));
		else if (refused === 'invalid') toast(t('public-games.listRefusedInvalid'));
	});

	const off = $derived(inGame && !listed);
	const named = $derived(draft.listing.name.trim().length > 0);

	const startsOptions = $derived(
		STARTS_IN.map((s) => ({
			value: String(s),
			label: startText(s === 'now' ? undefined : 60_000 * s, 0)
		}))
	);

	async function save() {
		if (inGame && listed) {
			if (!(await ensureSignedIn(t('public-games.signInBody')))) return;
			if (!(await ensureAdult('public-games'))) return;
		}
		const kept: ListingDraft = $state.snapshot(draft);
		kept.listing.name = kept.listing.name.trim();
		kept.listing.description = kept.listing.description.trim();
		const rulesText = rulesValue.text.trim();
		// The room stamps their time; the same words keep the one they had.
		if (rulesText) kept.listing.rules = { ...rulesValue, text: rulesText, at: Date.now() };
		else delete kept.listing.rules;
		writeListingDraft(kept);
		const sent = !inGame || host.listing.set(listed ? draftListing(kept, Date.now()) : null);
		// Just signed in, the room is connecting as this account and hears it in a moment.
		if (!sent && host.status !== 'connecting') {
			toast(t('public-games.listOffline'));
		}
		open = false;
		onSave?.();
	}
</script>

<Dialog bind:open title={t('public-games.listing')} size={wide.current ? 'wide' : 'max'} scroll>
	{#if inGame}
		<div class="listed">
			<Toggle label={t('public-games.listed')} checked={listed} onChange={(v) => (listed = v)} />
		</div>
	{/if}
	<div class="form">
		<section>
			<h3>{t('public-games.aboutGame')}</h3>
			<TextField
				label={t('public-games.name')}
				bind:value={draft.listing.name}
				maxlength={MAX_LISTING_NAME}
				disabled={off}
			/>
			<TextField
				label={t('public-games.description')}
				multiline
				rows={3}
				bind:value={draft.listing.description}
				maxlength={MAX_LISTING_DESCRIPTION}
				disabled={off}
			/>
			<TagPick
				players={draft.listing.players}
				tags={draft.listing.tags}
				legend={t('public-games.tags')}
				disabled={off}
				onPlayers={(p) => (draft.listing.players = p)}
				onTags={(tags) => (draft.listing.tags = tags)}
			/>
		</section>
		<section>
			<h3>{t('public-games.table')}</h3>
			<Select
				label={t('public-games.starts')}
				value={String(draft.startsIn)}
				options={startsOptions}
				disabled={off}
				onChange={(v) => (draft.startsIn = (v === 'now' ? 'now' : Number(v)) as StartsIn)}
			/>
			<Select
				label={t('public-games.language')}
				value={draft.listing.language}
				options={languageOptions()}
				disabled={off}
				onChange={(v) => (draft.listing.language = v as PublicLanguage)}
			/>
			<Toggle
				label={t('public-games.video')}
				checked={draft.listing.talk === 'video'}
				disabled={off}
				onChange={(v) => (draft.listing.talk = v ? 'video' : 'voice')}
			/>
			<h3 class="rules">{t('join-rules.title')}</h3>
			<JoinRulesEditor
				name={draft.listing.name.trim()}
				bind:value={rulesValue}
				rows={7}
				disabled={off}
			/>
		</section>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={!off && !named}
			confirmLabel={t('common.save')}
			confirmIcon="save"
		/>
	{/snippet}
</Dialog>

<style>
	.listed {
		padding-block-end: var(--space-3);
		margin-block-end: var(--space-3);
		border-block-end: 0.0625rem solid var(--border);
	}
	.form {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-5, 2rem);
	}
	@media (max-width: 56rem) {
		.form {
			grid-template-columns: 1fr;
			gap: var(--space-4);
		}
	}
	section {
		display: grid;
		align-content: start;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
		font-family: var(--font-heading);
		color: var(--heading);
		font-size: 1rem;
	}
	h3.rules {
		margin-block-start: var(--space-3);
	}
</style>
