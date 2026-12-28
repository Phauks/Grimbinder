<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		MAX_SHOWN_USES,
		promoLink,
		shownCode,
		usesInAll,
		type AdminPromos,
		type PromoAsk,
		type PromoDetails,
		type PromoSummary,
		type PromoUse
	} from '#lib/core/promo/promo.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import QrCode from '#lib/ui/primitives/QrCode.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { askCodes, codeDetails } from './codes-api.ts';
	import { codeList } from './code-list.ts';
	import PrintCards from './PrintCards.svelte';
	import { givesWords, usedWords, worksWords } from './reward-words.ts';

	/** One code an admin made: handing it out, switching it off, and who used it. */
	interface Props {
		onChanged: (next: AdminPromos) => void;
	}
	let { onChanged }: Props = $props();

	let open = $state(false);
	let promo = $state.raw<PromoSummary>();
	/** Its codes and uses; undefined until they arrive. */
	let details = $state.raw<PromoDetails>();
	let busy = $state(false);
	let cards = $state<PrintCards>();

	export function show(next: PromoSummary): void {
		promo = next;
		details = undefined;
		open = true;
		void load(next.id);
	}

	async function load(id: string): Promise<void> {
		try {
			const next = await codeDetails(id);
			if (promo?.id === id) promo = details = next;
		} catch (e) {
			toast(t('codes.detailsFailed'), errorMessage(e));
		}
	}

	async function change(ask: Exclude<PromoAsk, { ask: 'one' }>): Promise<void> {
		if (!promo) return;
		busy = true;
		try {
			onChanged(await askCodes(ask));
			await load(promo.id);
		} catch (e) {
			toast(t('codes.changeFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** The one everyone shares; a batch has its list and its cards instead. */
	const shared = $derived(
		details?.settings.make.kind === 'shared' ? details.codes[0]?.code : undefined
	);
	const link = $derived(shared && promoLink(location.origin, shared));
	const most = $derived(promo ? usesInAll(promo.settings) : null);

	function download(): void {
		if (!promo || !details) return;
		const text = codeList(details, location.origin, [
			t('codes.code'),
			t('codes.link'),
			t('codes.used')
		]);
		downloadFile(fileNameFor(promo.settings.name, 'codes', 'csv'), text, 'text/csv');
	}

	const give = (use: PromoUse, reward: number, given: boolean) =>
		promo && change({ ask: 'given', id: promo.id, use: use.id, reward, given });
	const nameOf = ({ account }: PromoUse): string =>
		account ? (account.username ?? account.id) : t('codes.gone');
</script>

<Dialog bind:open title={promo?.settings.name ?? ''} size="wide">
	{#if promo}
		{@const { settings } = promo}
		<div class="details" data-testid="code-details">
			<div class="side">
				{#if shared && link}
					<div class="qr">
						<QrCode value={link} label={t('codes.qr', { code: shownCode(shared) })} />
					</div>
					<p class="shared">{shownCode(shared)}</p>
					<Button
						variant="accent"
						icon="copy"
						onclick={() =>
							void copyText(link, {
								copied: [t('codes.copied')],
								failed: [t('codes.copyFailed')]
							})}>{t('codes.copyLink')}</Button
					>
					<Button icon="print" disabled={!details} onclick={() => details && cards?.show(details)}
						>{t('codes.print')}</Button
					>
				{:else}
					<Button
						variant="accent"
						icon="print"
						disabled={!details}
						onclick={() => details && cards?.show(details)}>{t('codes.print')}</Button
					>
					<Button icon="download" disabled={!details} onclick={download}>{t('codes.list')}</Button>
				{/if}
				<Button icon="edit" href={resolve(`/codes/new-code#edit=${promo.id}`)}
					>{t('codes.change')}</Button
				>
				<Button variant="quiet" icon="copy" href={resolve(`/codes/new-code#like=${promo.id}`)}
					>{t('codes.like')}</Button
				>
				<dl>
					<dt>{t('codes.gives')}</dt>
					<dd>{givesWords(settings)}</dd>
					<dt>{t('codes.works')}</dt>
					<dd>{worksWords(settings)}</dd>
					<dt>{t('codes.who')}</dt>
					<dd>{settings.group?.name || t(`codes.who.${settings.who}`)}</dd>
				</dl>
				<Toggle
					label={t('codes.turnedOn')}
					description={t('codes.turnedOnLine')}
					checked={promo.on}
					disabled={busy}
					onChange={(on) => promo && change({ ask: 'switch', id: promo.id, on })}
				/>
			</div>
			<div class="people">
				<div class="count">
					<h3>{t('codes.used')}</h3>
					<span>{usedWords(promo)}</span>
				</div>
				{#if most !== null}<Meter have={promo.used} of={most} />{/if}
				<ul {@attach moreGlow} aria-busy={!details}>
					{#each details?.uses ?? [] as use (use.id)}
						<li>
							<div class="use">
								{#if use.account}
									<a href={resolve(`/accounts#${use.account.id}`)}>{nameOf(use)}</a>
								{:else}<span class="muted">{nameOf(use)}</span>{/if}
								<span class="muted">{intl.date(use.at)}</span>
							</div>
							{#each use.collect as { reward, text, given } (reward)}
								<div class="collect">
									<span class="muted">{text}</span>
									<TickButton
										label={t('codes.given', { what: text })}
										checked={given}
										disabled={busy}
										onChange={(on) => void give(use, reward, on)}
									/>
								</div>
							{/each}
						</li>
					{:else}
						{#if details}<NoneState as="li" icon="accounts" text={t('codes.nobody')} />{/if}
					{/each}
				</ul>
				{#if promo.used > MAX_SHOWN_USES}
					<p class="muted">{t('codes.newest', { count: MAX_SHOWN_USES })}</p>
				{/if}
			</div>
		</div>
	{/if}
</Dialog>

<PrintCards bind:this={cards} />

<style>
	.details {
		display: grid;
		gap: var(--space-5);
	}
	.side {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}
	.qr {
		width: 12rem;
		justify-self: center;
	}
	.shared {
		font-size: 1.4rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-align: center;
	}
	p,
	dl,
	dd,
	h3 {
		margin: 0;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-1) var(--space-3);
	}
	dt,
	.muted {
		color: var(--on-surface-muted);
	}
	h3 {
		color: var(--heading);
		font-size: 1.05rem;
	}
	.count,
	.use,
	.collect {
		display: flex;
		gap: var(--space-3);
		align-items: center;
		justify-content: space-between;
	}
	.count {
		margin-bottom: var(--space-2);
	}
	ul {
		max-height: 24rem;
		margin: var(--space-2) 0 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}
	li {
		border-top: 1px solid var(--border);
	}
	.use {
		min-height: var(--tap-target);
	}
	@media (min-width: 40rem) {
		.details {
			grid-template-columns: 18rem minmax(0, 1fr);
		}
	}
</style>
