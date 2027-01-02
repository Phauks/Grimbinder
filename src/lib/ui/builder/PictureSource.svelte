<script lang="ts">
	import { untrack } from 'svelte';
	import EMOJI from '#lib/core/data/icon-emoji.json';
	import { emojiIcon, emojiOfIcon } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { afterPaint } from '#lib/ui/after-paint.ts';
	import { KEPT_ICON } from '#lib/ui/kept-icon.ts';
	import { keptPicture } from '#lib/ui/kept-picture.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/**
	 * Where a small picture comes from, in a window: an emoji, an upload kept in the file, or a
	 * link. A character's icon and a game's pictures pick theirs here.
	 */
	interface Props {
		image: string;
		/** The picture the window opened with, which says the tab it starts on. */
		from: string;
		/** The window is open: each opening starts afresh. */
		open: boolean;
		/** What is wrong with a linked picture, under its address. */
		linkProblem?: string;
	}

	let { image = $bindable(), from, open, linkProblem = '' }: Props = $props();

	const EMOJI_OPTIONS = Object.values(EMOJI)
		.flat()
		.map((name) => ({ value: name, label: name.replaceAll('-', ' ') }));

	type Source = 'emoji' | 'upload' | 'link';
	let source = $state<Source>('emoji');
	let find = $state('');
	let failed = $state(false);
	let input = $state<HTMLInputElement>();
	/**
	 * How many emoji are built: none until the window is up, so pressing its button answers at
	 * once, then more as they are scrolled to (all 500 at once held a phone up for seconds).
	 */
	const EMOJI_STEP = 72;
	let built = $state(0);

	const isLink = (picture: string) => /^https?:/i.test(picture);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			const started = from.trim();
			source = isLink(started) ? 'link' : started.startsWith('data:') ? 'upload' : 'emoji';
			find = '';
			built = 0;
			failed = false;
		});
		return afterPaint(() => (built = EMOJI_STEP));
	});

	const words = $derived(find.trim().toLowerCase());
	const found = $derived(
		words ? EMOJI_OPTIONS.filter((option) => option.label.includes(words)) : EMOJI_OPTIONS
	);

	function buildMore({ currentTarget: box }: { currentTarget: HTMLElement }) {
		if (built < found.length && box.scrollTop + 3 * box.clientHeight > box.scrollHeight)
			built += EMOJI_STEP;
	}

	async function picked(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (input) input.value = '';
		if (!file) return;
		failed = false;
		try {
			image = await keptPicture(file, KEPT_ICON);
		} catch {
			failed = true;
		}
	}
</script>

<Tabs
	bind:value={source}
	steady
	dense
	label={t('character-builder.icon')}
	tabs={[
		{ value: 'emoji', label: t('character-builder.icon.emoji') },
		{ value: 'upload', label: t('character-builder.icon.upload') },
		{ value: 'link', label: t('character-builder.icon.link') }
	]}
>
	{#snippet panel(shown: Source)}
		<div class="panel">
			{#if shown === 'emoji'}
				<TextField
					label={t('character-builder.icon.search')}
					hideLabel
					type="search"
					placeholder={t('character-builder.icon.search')}
					bind:value={find}
				/>
				<div class="grid" data-testid="icon-emoji" onscroll={buildMore} {@attach moreGlow}>
					{#if !found.length}<NoneState inline />{/if}
					{#if built}
						<ChoiceGroup
							label={t('character-builder.icon.emoji')}
							hideLabel
							layout="row"
							value={emojiOfIcon(image) ?? ''}
							options={found.slice(0, built)}
							onChange={(name) => (image = emojiIcon(name))}
						>
							{#snippet item(option)}<img
									class="emoji"
									src={emojiIcon(option.value)}
									alt={option.label}
									title={option.label}
									loading="lazy"
								/>{/snippet}
						</ChoiceGroup>
					{/if}
				</div>
			{:else if shown === 'upload'}
				<Button icon="add" onclick={() => input?.click()}
					>{t('character-builder.icon.choose')}</Button
				>
				<input
					bind:this={input}
					class="file"
					type="file"
					accept="image/*"
					aria-label={t('character-builder.icon.choose')}
					onchange={picked}
				/>
				<p class="status" role="status">
					{failed ? t('character-builder.icon.unread') : ''}
				</p>
			{:else}
				<TextField
					label={t('character-builder.icon.address')}
					type="url"
					value={isLink(image) ? image : ''}
					oninput={(link) => (image = link.trim())}
					testid="icon-link"
				/>
				<p class="status" role="status">{isLink(image) ? linkProblem : ''}</p>
			{/if}
		</div>
	{/snippet}
</Tabs>

<style>
	.panel {
		display: grid;
		gap: var(--space-2);
		align-content: start;
	}
	.grid {
		height: calc(3.5 * var(--tap-target));
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: calc(0.25 * var(--u));
	}
	.grid :global([data-scope='radio-group'] .options) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--tap-target), 1fr));
		gap: var(--space-1);
	}
	/* Two rows and a half on a phone, so the whole window fits its screen. */
	@media (max-width: 40rem) {
		.grid {
			height: calc(2.6 * var(--tap-target));
		}
	}
	.emoji {
		display: block;
		width: 1.75em;
		height: 1.75em;
		margin: auto;
	}
	.file {
		display: none;
	}
	/* A line kept for it, so a message never moves what is under it. */
	.status {
		min-height: 2lh;
		margin: 0;
		color: var(--evil-text);
		font-size: 0.85rem;
	}
</style>
