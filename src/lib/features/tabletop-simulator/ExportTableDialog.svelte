<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Character } from '#lib/core/data/index.ts';
	import { gameFileRuleset } from '#lib/core/modes/games.ts';
	import type { GameFile } from '#lib/core/modes/types.ts';
	import { tableCharacters, tableFromGame } from '#lib/core/tabletop-simulator/from-game.ts';
	import { tableSave } from '#lib/core/tabletop-simulator/save-file.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import { iconsColoured } from '#lib/features/characters/coloured-icon.svelte.ts';
	import { heldPicture } from '#lib/features/pictures/held-picture.svelte.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { screenshot } from '#lib/ui/screenshot.ts';
	import {
		AccountFullError,
		deleteTablePictures,
		putTablePicture,
		SuspendedError
	} from './table-picture-api.ts';
	import TableCard from './TableCard.svelte';

	/**
	 * Saves a game as a table for Tabletop Simulator (Trevor, 2026-12-25). Its cards and reminder
	 * tokens are drawn here as the app draws them, off screen, and their pictures put online,
	 * since Tabletop Simulator loads pictures from links only. Mount it only while open: it reads
	 * the page in the game's own words.
	 */
	let { open = $bindable(), game }: { open?: boolean; game: GameFile } = $props();

	const ruleset = $derived(gameFileRuleset(game));
	useGameWords(() => ruleset);

	interface Piece {
		key: string;
		/** None for the back of the cards. */
		character?: Character;
		/** A reminder token's words; a card has none. */
		words?: string;
	}
	const BACK = 'back';
	const cardKey = (character: Character) => `card ${character.id}`;
	const tokenKey = (character: Character, words: string) => `token ${character.id} ${words}`;
	const pieces = $derived.by((): Piece[] => {
		const all: Piece[] = [{ key: BACK }];
		for (const character of tableCharacters(game)) {
			all.push({ key: cardKey(character), character });
			for (const words of new Set(character.reminders))
				all.push({ key: tokenKey(character, words), character, words });
		}
		return all;
	});

	/** Drawn at once: a few, so an upload never waits for the next picture. */
	const AT_ONCE = 3;
	let drawing = $state(false);
	let done = $state(0);
	let failure = $state('');
	let forgetting = $state(false);
	let root = $state<HTMLElement>();
	/** Characters whose own picture may not show to others: they get the generic icon. */
	const plain = new SvelteSet<string>();
	let work: AbortController | undefined;
	onDestroy(() => work?.abort());

	const shown = (character: Character): Character =>
		plain.has(character.id) ? { ...character, id: '', image: undefined } : character;

	/** Waits for an icon, or for the generic one that takes the place of one that fails. */
	async function imageLoaded(image: HTMLImageElement): Promise<void> {
		// Off screen, a picture that loads lazily never would.
		image.loading = 'eager';
		for (let tries = 0; tries < 2 && !image.complete; tries++) {
			await new Promise((resolve) => {
				image.addEventListener('load', resolve, { once: true });
				image.addEventListener('error', resolve, { once: true });
			});
		}
	}

	async function picture(piece: Piece): Promise<Blob> {
		await tick();
		await iconsColoured();
		await tick();
		const element = root?.querySelector<HTMLElement>(`[data-piece="${CSS.escape(piece.key)}"]`);
		if (!element) throw new Error('The card is not drawn');
		// The box round the piece, as the pictured element's own background is replaced.
		await Promise.all([...element.querySelectorAll('img')].map(imageLoaded));
		return piece.words === undefined
			? screenshot(element, 'image/jpeg')
			: screenshot(element, 'image/png', { backgroundColor: 'transparent' });
	}

	/** Puts one piece's picture online; one others may not see is drawn again without its icon. */
	async function online(piece: Piece, signal: AbortSignal): Promise<string> {
		for (;;) {
			const drawn = await picture(piece);
			signal.throwIfAborted();
			const put = await putTablePicture(drawn, signal);
			if ('url' in put) return put.url;
			const { character } = piece;
			if (!character || plain.has(character.id)) throw new Error('A plain card was held');
			// Fine once an admin says so while its window is open: sent again as it is.
			if ((await heldPicture.settle(drawn, put.held)) !== 'fine') plain.add(character.id);
			signal.throwIfAborted();
		}
	}

	function whyNot(error: unknown): string {
		if (error instanceof AccountFullError) return t('table-export.full');
		if (error instanceof SuspendedError) return t('table-export.suspended');
		return t('table-export.failed');
	}

	async function save(): Promise<void> {
		if (drawing || !(await ensureSignedIn(t('table-export.signIn')))) return;
		const { signal } = (work = new AbortController());
		drawing = true;
		done = 0;
		failure = '';
		const links: Record<string, string> = {};
		try {
			await tick();
			const waiting = [...pieces];
			const next = async () => {
				for (let piece = waiting.shift(); piece; piece = waiting.shift()) {
					links[piece.key] = await online(piece, signal);
					done++;
				}
			};
			await Promise.all(Array.from({ length: AT_ONCE }, next));
			const link = (key: string) => links[key];
			const table = tableFromGame(
				game,
				{
					back: link(BACK),
					face: (character) => link(cardKey(character)),
					reminder: (character, words) => link(tokenKey(character, words))
				},
				{
					about: t('table-export.about'),
					players: t('table-export.players'),
					firstNight: t('table-export.firstNight'),
					otherNights: t('table-export.otherNights'),
					roles: t('table-export.roles'),
					playerCount: (count) => t('table-export.playerCount', { count })
				}
			);
			downloadFile(fileNameFor(game.name, 'table'), JSON.stringify(tableSave(table), null, 2));
			toast(t('table-export.saved'));
		} catch (error) {
			if (signal.aborted) return;
			console.error('Tabletop Simulator export', error);
			failure = whyNot(error);
		} finally {
			// The others stop too, once one failed.
			work.abort();
			drawing = false;
		}
	}

	async function forget(): Promise<void> {
		if (!(await ensureSignedIn(t('table-export.signIn')))) return;
		try {
			await deleteTablePictures();
			toast(t('table-export.forgotten'));
		} catch {
			toast(t('table-export.forgetFailed'));
		}
	}
</script>

<Dialog bind:open title={t('table-export.title')}>
	<div class="export" data-testid="table-export">
		<p>{t('table-export.what')}</p>
		<div class="online">
			<p>{t('table-export.online')}</p>
			<DeleteButton
				label={t('table-export.forget')}
				disabled={drawing}
				onclick={() => (forgetting = true)}
			/>
		</div>
		<h3>{t('table-export.opening')}</h3>
		<ol>
			<li>{t('table-export.step1')}</li>
			<li>{t('table-export.step2')}</li>
		</ol>
		<!-- Always there, so nothing moves as it starts, ends or fails. -->
		<div class="progress">
			<Meter have={drawing ? done : 0} of={pieces.length} />
			<p role="status" data-testid="table-export-status">
				{failure || (drawing ? t('table-export.drawing', { done, all: pieces.length }) : ' ')}
			</p>
		</div>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={drawing}
			confirmLabel={t('library.action.download')}
			confirmIcon="download"
		/>
	</div>
</Dialog>
<ConfirmDialog
	bind:open={forgetting}
	title={t('table-export.forgetAsk')}
	description={t('table-export.forgetLine')}
	danger
	onConfirm={() => void forget()}
/>

{#if drawing}
	<div class="drawn" bind:this={root} aria-hidden="true">
		{#each pieces as { key, character, words } (key)}
			<div data-piece={key}>
				{#if character && words !== undefined}
					<BoardReminder label={words} character={shown(character)} size={150} />
				{:else}
					<TableCard character={character && shown(character)} game={game.name} />
				{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.export {
		display: grid;
		gap: var(--space-3);
	}
	p,
	h3,
	ol {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
	}
	ol {
		padding-inline-start: 1.4em;
	}
	.online {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	.progress {
		display: grid;
		gap: var(--space-2);
	}
	.progress p {
		min-height: 2lh;
	}
	/* Off screen, but not hidden: a picture of something hidden is blank. */
	.drawn {
		/* A token is cut out where its picture is see-through, so it has no soft edge. */
		--shadow: none;
		position: fixed;
		top: 0;
		left: -300vw;
		display: grid;
		justify-items: start;
		pointer-events: none;
	}
</style>
