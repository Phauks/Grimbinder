<script lang="ts">
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import YourGames from '#lib/features/game/YourGames.svelte';
	import LastGameRow from '#lib/features/game/LastGameRow.svelte';
	import { useSharedWords } from '#lib/features/reference/game-words.svelte.ts';
	import JoinPanel from '#lib/features/room/JoinPanel.svelte';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import TourCard from '#lib/features/tour/TourCard.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import AppName from './AppName.svelte';
	import { firstVisit } from './first-visit.svelte.ts';
	import GameTiles from './home/GameTiles.svelte';
	import OnNow from './home/OnNow.svelte';
	import { navDrawer } from './nav-drawer.svelte.ts';

	/**
	 * Home (plan M69, Trevor 2026-11-06: "want ppl to be able to type in code from home"; plan
	 * M191, Trevor 2026-12-24, picked "B: Games lead"): the last game, Create room and the room code,
	 * then the games to play beside them, and under both what is on now, what is coming up and
	 * this device's games. On a first visit the last two would only say None, so they wait, and the
	 * tour is offered under the room code (plan M223; Trevor, 2026-12-31, picked "A: A card on
	 * Home"). The menu's own places aren't repeated here. The
	 * app's logo is the title, so on a phone the hamburger has its row and covers nothing; beside
	 * the sidebar, whose top is the logo, the title is "Home" (Trevor, 2026-12-23).
	 */
	const first = firstVisit();
	useSharedWords();
</script>

<!-- Beside the sidebar the title is plain text: its top already shows the logo. -->
{#snippet logo()}<AppName moment="appOpens" pressable />{/snippet}
<!-- Above the room code, in its column. The last game is the same row as the menu's top. -->
{#snippet start()}
	<LastGameRow />
	<!-- A room with no game yet (Trevor, 2026-12-25); a tile starts with its game. -->
	<Button icon="room" variant="accent" href={resolve('/room')}>{t('shell.createRoom')}</Button>
{/snippet}
{#snippet games()}<GameTiles />{/snippet}
<!-- There from the start on a new device, so nothing under it moves once it is known. -->
{#snippet tour()}{#if first.current !== false}<TourCard />{/if}{/snippet}
<Page
	title={navDrawer.pageButton ? APP_NAME : t('shell.navHome')}
	heading={navDrawer.pageButton ? logo : undefined}
>
	<div class="home">
		<JoinPanel lead={start} beside={games} under={tour} />
		<!-- Nothing until it is known, so the lists never flash up on a first visit. -->
		{#if first.current}
			<OnNow />
		{:else if first.current === false}
			<div class="lists">
				<OnNow />
				<ComingUp list="mine" />
				<YourGames rows={3} skipLast />
			</div>
		{/if}
	</div>
</Page>

<style>
	.home {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		align-items: start;
		gap: var(--space-5);
	}
</style>
