<script lang="ts">
	import { goto } from '$app/navigation';
	import { partyPage } from '#lib/features/room/party-route.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { sharedElection } from './shared-election.svelte.ts';

	/**
	 * New game's part for an election game: only Create (Trevor, 2026-12-18: New game is "to
	 * select what game to [play], not the details yet"). The players come on the game's screen.
	 */
	interface Props {
		game: string;
	}

	let { game }: Props = $props();

	function create() {
		sharedElection(game).clear();
		const page = partyPage(game);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- partyPage resolves it
		if (page) void goto(page);
	}
</script>

<Button variant="accent" icon="grimoire" onclick={create} data-testid="election-create"
	>{t('modes.start')}</Button
>
