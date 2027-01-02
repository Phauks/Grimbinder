<script lang="ts">
	import { STREAM_LAYOUTS, type StreamLayout } from '#lib/core/stream/stream-rules.ts';
	import { TWITCH_OPEN } from '#lib/core/twitch/open.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import OwnStreamSwitches from './OwnStreamSwitches.svelte';
	import { prediction } from '#lib/features/twitch/prediction.ts';
	import { makeStream, streamLink } from './own-stream.ts';

	/**
	 * Stream this game's own window: the rules to agree to, then the private link to add to OBS,
	 * covered until they press the eye, and what goes with it.
	 */
	interface Props {
		call: VoiceCall | undefined;
		open?: boolean;
	}
	let { call, open = $bindable(false) }: Props = $props();
	const live = $derived(call?.stream?.live);
	const mine = $derived(!!live && live.by === call?.you);
	const link = $derived(mine ? streamLink(call) : undefined);
	let shown = $state(false);
	let settingUp = $state(false);
	let chatting = $state(false);
	let asking = $state(false);
	const game = $derived(call?.streamGame);
	/** The stream goes along to whichever town its streamer is in. */
	const MINE = 'mine';
	/** Dots in place of the link: its length says nothing. */
	const COVER = '•'.repeat(28);

	async function make(): Promise<void> {
		if (call) await makeStream(call, live?.layout ?? 'table');
	}
	/** Who won a game with no board only people can say, and a Twitch prediction waits for it. */
	function askEnd(): void {
		if (call?.code && game?.party !== undefined && prediction.runs(call.code)) asking = true;
		else end();
	}
	function end(): void {
		call?.streamOwn({ type: 'stream-end' });
		open = false;
	}
	$effect(() => {
		if (!open) shown = false;
	});
</script>

<Dialog bind:open title={mine ? t('stream.yours') : t('stream.this')}>
	{#if mine}
		<div class="body" data-testid="your-stream">
			<div class="field">
				<h3>{t('stream.link')}</h3>
				<div class="link">
					<code data-testid="stream-link">{shown && link ? link : COVER}</code>
					<CopyButton label={t('stream.copy')} text={link} failed={t('stream.copyFailed')} />
					<IconButton
						icon={shown ? 'hide' : 'show'}
						label={shown ? t('stream.hide') : t('stream.show')}
						disabled={!link}
						onclick={() => (shown = !shown)}
					/>
					<IconButton icon="refresh" label={t('stream.newLink')} onclick={() => void make()} />
				</div>
				<p>{link ? t('stream.desktop') : t('stream.lost')}</p>
				<div class="set-up">
					<Button icon="stream" onclick={() => (settingUp = true)}>{t('obs.title')}</Button>
					{#if TWITCH_OPEN || account.admin}<Button
							icon="siteTwitch"
							onclick={() => (chatting = true)}>{t('extensions.twitch')}</Button
						>{/if}
				</div>
			</div>
			<ChoiceGroup
				fromRoom
				label={t('stream.layout')}
				layout="joined"
				options={STREAM_LAYOUTS.map((value) => ({ value, label: t(`stream.layout.${value}`) }))}
				value={live?.layout ?? 'table'}
				onChange={(layout: StreamLayout) => call?.streamOwn({ type: 'stream-layout', layout })}
			/>
			{#if call?.stream?.towns}
				<Select
					label={t('stream.town')}
					options={[
						{ value: MINE, label: t('stream.town.mine') },
						...Array.from({ length: call.stream.towns }, (_, i) => ({
							value: String(i),
							label: t('modes.towns.town', { number: i + 1 })
						}))
					]}
					value={String(live?.town ?? MINE)}
					onChange={(town) =>
						call?.streamOwn({ type: 'stream-town', town: town === MINE ? null : Number(town) })}
				/>
			{/if}
			<OwnStreamSwitches {call} />
		</div>
	{:else}
		<div class="body">
			<p>{t('stream.agree.what')}</p>
			<ul>
				<li>{t('stream.agree.each')}</li>
				<li>{t('stream.agree.twitch')}</li>
				<li>{t('stream.agree.only')}</li>
				<li>{t('stream.agree.name')}</li>
				<li>{t('stream.agree.yours')}</li>
				<li>{t('stream.agree.age')}</li>
			</ul>
		</div>
	{/if}
	{#snippet actions()}
		{#if mine}
			<Button variant="quiet" onclick={askEnd}>{t('stream.end')}</Button>
			<Button variant="solid" onclick={() => (open = false)}>{t('voice.record.done')}</Button>
		{:else}
			<ModalActions
				onCancel={() => (open = false)}
				onConfirm={() => void make()}
				confirmLabel={t('stream.agree.yes')}
			/>
		{/if}
	{/snippet}
</Dialog>
<LazyDialog load={() => import('./SetUpObsDialog.svelte')} bind:open={settingUp} {link} />
<LazyDialog load={() => import('#lib/features/twitch/TwitchDialog.svelte')} bind:open={chatting} />
<LazyDialog
	load={() => import('#lib/features/twitch/WhoWonDialog.svelte')}
	bind:open={asking}
	room={call?.code ?? ''}
	seats={game?.seats ?? []}
	onend={end}
/>

<style>
	/* No wider than the dialog, however long the link. */
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	p,
	ul,
	h3 {
		margin: 0;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		padding-inline-start: 1.2em;
	}
	.field {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-1);
	}
	h3 {
		font-size: 1.05rem;
	}
	.set-up {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-block-start: var(--space-1);
	}
	.field p {
		color: var(--on-surface-muted);
	}
	.link {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	code {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		padding: var(--space-2) var(--space-3);
		border: 0.06rem solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
