<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { onMount } from 'svelte';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { GameData } from '#lib/core/data/index.ts';
	import { DEFAULT_GAME, gameCharacters } from '#lib/core/data/game-characters.ts';
	import { builderGame } from './builder-game.ts';

	/**
	 * A list of character ids in a mode file: the chosen characters as badges, and the shared
	 * character picker over the characters of the file's game to change them: a game of
	 * its own has the ones it holds (Blood on the Clocktower's until it holds any).
	 */
	interface Props {
		label: string;
		ids: readonly CharacterId[];
		onChange: (ids: CharacterId[]) => void;
		disabled?: boolean;
	}

	let { label, ids, onChange, disabled = false }: Props = $props();

	let data = $state.raw<GameData>();
	const game = $derived(builderGame());
	const characters = $derived<readonly Character[]>(
		game.cast?.length ? game.cast : data ? gameCharacters(game.id ?? DEFAULT_GAME, data) : []
	);
	const byId = $derived(new Map(characters.map((c) => [c.id, c])));
	let choosing = $state(false);
	onMount(() => {
		loadOfficialData()
			.then((d) => (data = d))
			.catch((e) => reportError(e, { area: 'modes' }));
	});

	function toggle(id: CharacterId) {
		onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
	}
</script>

<div class="characters">
	<Button variant="field" icon="players" {disabled} onclick={() => (choosing = true)}>
		{t('modes.builder.chooseCharacters')}
		<CountBadge count={ids.length} />
	</Button>
	<p class="badges">
		{#each ids as id (id)}
			<CharacterPiece template="badge" characterId={id} character={byId.get(id)} />
		{:else}
			<NoneState inline />
		{/each}
	</p>
</div>

<Dialog bind:open={choosing} title={label} size="full">
	<CharacterPicker {characters} mode="multi" selected={ids} onSelect={toggle} />
</Dialog>

<style>
	.characters {
		display: grid;
		gap: var(--space-1);
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin: 0;
	}
</style>
