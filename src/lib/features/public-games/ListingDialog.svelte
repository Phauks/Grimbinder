<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import {
		MAX_LISTING_DESCRIPTION,
		MAX_LISTING_NAME,
		PUBLIC_TAGS,
		type PublicLanguage,
		type PublicTag
	} from '#lib/core/sync/public-games.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { AGES } from '#lib/core/ages.ts';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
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
	import { languageOptions, startText, tagText } from './public-game-text.ts';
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

	// Each time it opens. Worked out first, then set once: reading `draft` back here would run
	// this again and again until Svelte stops it (tester report, 2026-12-20).
	$effect(() => {
		if (!open) return;
		const next = readListingDraft();
		const current = host.listing.current;
		// In a game, the room's own listing is what is shown.
		if (inGame && current) {
			const { name, description, tags, language, talk, rules } = current;
			next.listing = { name, description, tags, language, talk, ...(rules ? { rules } : {}) };
		}
		const { rules } = next.listing;
		draft = next;
		listed = !!current;
		rulesValue = {
			text: rules?.text ?? '',
			...(rules?.template ? { template: rules.template } : {})
		};
	});

	let signIn = $state(false);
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

	function toggleTag(tag: PublicTag) {
		const tags = draft.listing.tags.includes(tag)
			? draft.listing.tags.filter((x) => x !== tag)
			: [...draft.listing.tags, tag];
		draft.listing.tags = PUBLIC_TAGS.filter((x) => tags.includes(x));
	}

	async function save() {
		if (inGame && listed && account.status !== 'signed-in') {
			signIn = true;
			return;
		}
		if (inGame && listed && !(await ensureAdult('public-games'))) return;
		const kept: ListingDraft = $state.snapshot(draft);
		kept.listing.name = kept.listing.name.trim();
		kept.listing.description = kept.listing.description.trim();
		const rulesText = rulesValue.text.trim();
		// The room stamps their time; the same words keep the one they had.
		if (rulesText) kept.listing.rules = { ...rulesValue, text: rulesText, at: Date.now() };
		else delete kept.listing.rules;
		writeListingDraft(kept);
		if (inGame && !host.listing.set(listed ? draftListing(kept, Date.now()) : null)) {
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
			<fieldset class="tag-pick" disabled={off}>
				<legend>{t('public-games.tags')}</legend>
				{#each PUBLIC_TAGS as tag (tag)}<Chip
						pressed={draft.listing.tags.includes(tag)}
						onclick={() => toggleTag(tag)}>{tagText(tag)}</Chip
					>{/each}
			</fieldset>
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
<SignInSheet bind:open={signIn} reason={t('public-games.signInBody')} onSignedIn={save} />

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
	.tag-pick {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tag-pick legend {
		padding: 0 0 var(--space-1);
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
	}
</style>
