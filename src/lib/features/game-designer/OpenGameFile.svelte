<script lang="ts">
	import { onMount } from 'svelte';
	import {
		GAME_MODES,
		type AnyGameFile,
		type GameMode,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { gameTalk } from '#lib/features/helper/helper-talk.svelte.ts';
	import { itemTests } from '#lib/features/modes/item-tests.svelte.ts';
	import { modeFileText } from '#lib/features/modes/mode-share.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { isEmptyDraft, modeDraft } from './draft.svelte.ts';

	/**
	 * Opens a game, a mode or a rule on the Game designer: from its Open list, or from a link to
	 * one of this device's own. It asks first when that would replace what is being made.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	let replacing = $state.raw<GameMode | SpecialRule | AnyGameFile>();
	let replaceOpen = $state(false);
	onMount(openFromHash);

	/** Every game, mode and rule: this device's own to edit, built-in ones to start a copy from. */
	const openable = $derived<(GameMode | SpecialRule | AnyGameFile)[]>([
		...customGames.all,
		...customModes.list,
		...customRules.list,
		...GAME_MODES
	]);
	const isOwn = (m: GameMode | SpecialRule | AnyGameFile) =>
		customModes.list.includes(m as GameMode) ||
		customRules.list.includes(m as SpecialRule) ||
		customGames.all.includes(m as AnyGameFile);

	function choose(m: GameMode | SpecialRule | AnyGameFile) {
		open = false;
		if (isEmptyDraft(modeDraft.current)) openOne(m);
		else {
			replacing = m;
			replaceOpen = true;
		}
	}
	function openOne(m: GameMode | SpecialRule | AnyGameFile) {
		gameTalk.clear();
		const copy = JSON.parse(modeFileText(m)) as Record<string, unknown>;
		const tests = isOwn(m) ? itemTests.of(m.id) : undefined;
		if (isOwn(m))
			modeDraft.replace({ file: copy, editing: m.id, ...(tests === undefined ? {} : { tests }) });
		else modeDraft.replace({ file: { ...copy, id: `${m.id}-copy` } });
	}

	/** `/game-designer#edit=<id>` opens one of this device's own (Special rules' and New game's Edit). */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('edit');
		if (!id) return;
		history.replaceState(history.state, '', location.pathname);
		const own = [...customModes.list, ...customRules.list, ...customGames.all].find(
			(m) => m.id === id
		);
		if (own && own.id !== modeDraft.current.editing) choose(own);
	}
</script>

<svelte:window onhashchange={openFromHash} />

<OpenSavedDialog
	bind:open
	title={t('modes.builder.openTitle')}
	items={openable}
	key={(m) => `${m.kind ?? 'game-mode'}:${m.id}:${isOwn(m) ? 'own' : 'built-in'}`}
	onChoose={choose}
	search={{
		label: t('modes.builder.search'),
		matches: (m, words) => words.every((w) => m.name.toLocaleLowerCase().includes(w))
	}}
	testid="saved-modes"
>
	{#snippet row(m)}
		<span class="open-row">
			<span>{m.name}</span>
			<span class="muted"
				>{t(`modes.builder.makes.${m.kind ?? 'game-mode'}`)}{isOwn(m)
					? ''
					: ` · ${t('modes.builder.builtIn')}`}</span
			>
		</span>
	{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('modes.builder.openReplace', { name: replacing?.name ?? '' })}
	danger
	onConfirm={() => replacing && openOne(replacing)}
>
	<p>{t('modes.builder.openReplaceBody')}</p>
</ConfirmDialog>

<style>
	.open-row {
		display: grid;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
