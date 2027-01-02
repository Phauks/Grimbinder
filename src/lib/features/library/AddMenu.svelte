<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import { making } from '#lib/features/table-maker/making.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import type LibraryBrowser from './LibraryBrowser.svelte';
	import { characterKey, clockKey, dataKey, diceKey } from './library-items.ts';

	/**
	 * The Library's +, for everything that can go in it and not only files (Trevor, 2026-12-23,
	 * with option A). What is made or imported here opens straight away, in the open folder.
	 */
	let { browser }: { browser: LibraryBrowser | undefined } = $props();
	let importer = $state<ImportBox>();
	let makingClock = $state(false);
	let makingDice = $state(false);
	let makingPack = $state(false);
	let makingCharacter = $state(false);

	const items = $derived<MenuEntry[]>([
		{
			value: 'import',
			label: t('library.add.import'),
			icon: 'pasteLink',
			onSelect: () => importer?.open()
		},
		{
			value: 'find',
			label: t('library.add.find'),
			icon: 'search',
			onSelect: () => void goto(resolve('/workshop/search'))
		},
		{
			value: 'script',
			label: t('library.add.script'),
			icon: 'buildScript',
			onSelect: () => void goto(resolve('/script-builder'))
		},
		{
			value: 'character',
			label: t('library.add.character'),
			icon: 'buildCharacter',
			onSelect: () => (makingCharacter = true)
		},
		{
			value: 'game',
			label: t('library.add.game'),
			icon: 'buildMode',
			onSelect: () => {
				making.table = false;
				void goto(resolve('/game-designer'));
			}
		},
		{
			value: 'table',
			label: t('library.add.table'),
			icon: 'deal',
			onSelect: () => void goto(resolve('/game-designer#table'))
		},
		{
			value: 'background',
			label: t('library.add.background'),
			icon: 'background',
			onSelect: () => void goto(resolve('/background-builder'))
		},
		{
			value: 'laurel',
			label: t('library.add.laurel'),
			icon: 'laurel',
			onSelect: () => void goto(resolve('/laurel-builder'))
		},
		{
			value: 'collection',
			label: t('library.newCollection'),
			icon: 'players',
			onSelect: () => browser?.newCollection()
		},
		{
			value: 'clock',
			label: t('nomination-clock.new'),
			icon: 'timer',
			onSelect: () => (makingClock = true)
		},
		{
			value: 'dice',
			label: t('dice-sets.new'),
			icon: 'roll',
			onSelect: () => (makingDice = true)
		},
		{
			value: 'data-pack',
			label: t('word-games.newPack'),
			icon: 'hide',
			onSelect: () => (makingPack = true)
		},
		{
			value: 'folder',
			label: t('library.newFolder'),
			icon: 'folder',
			onSelect: () => browser?.newFolder()
		}
	]);
</script>

<Menu label={t('library.addMenu')} icon="add" {items} />

<!-- Adding files lives here, not on Search (Trevor, 2026-10-17); one dropped on the page too. -->
<ImportBox
	bind:this={importer}
	face="none"
	fileGuide
	onsaved={() => browser?.openAdded()}
	onadded={(added) => browser?.openAdded(added.key)}
/>

{#if makingClock}<LazyDialog
		load={() => import('#lib/features/nomination-clock/ClockMaker.svelte')}
		bind:open={makingClock}
		onsaved={(id: string) => browser?.openAdded(clockKey(id))}
	/>{/if}

{#if makingDice}<LazyDialog
		load={() => import('#lib/features/dice-sets/DiceMaker.svelte')}
		bind:open={makingDice}
		onsaved={(id: string) => browser?.openAdded(diceKey(id))}
	/>{/if}

{#if makingPack}<LazyDialog
		load={() => import('#lib/features/word-games/DataPackDialog.svelte')}
		bind:open={makingPack}
		onsaved={(id: string) => browser?.openAdded(dataKey(id))}
	/>{/if}

{#if makingCharacter}<LazyDialog
		load={() => import('#lib/features/character-builder/CharacterBuilderDialog.svelte')}
		bind:open={makingCharacter}
		onsaved={(saved: { savedId: string }) => browser?.openAdded(characterKey(saved.savedId))}
	/>{/if}
