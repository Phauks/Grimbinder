<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { firstOpen } from './first-open.svelte.ts';

	const id = $props.id();
</script>

<!-- Over the whole page the first time our own app opens (first-open.svelte.ts). -->
<main class="screen" aria-label={t('account.firstOpen.title')} data-testid="first-open">
	<div class="scroll" {@attach moreGlow}>
		<div class="column">
			<div class="brand">
				<AppName />
				<p>{BRAND.tagline}</p>
			</div>
			<div class="ways">
				<div class="way">
					<Button
						variant="accent"
						icon="account"
						aria-describedby="{id}-account"
						onclick={() => void firstOpen.signIn()}>{t('account.signIn.orUp')}</Button
					>
					<p id="{id}-account">{t('account.firstOpen.account')}</p>
				</div>
				<div class="way">
					<Button aria-describedby="{id}-guest" data-way-back onclick={() => firstOpen.asGuest()}
						>{t('account.firstOpen.guest')}</Button
					>
					<p id="{id}-guest">{t('account.firstOpen.guestCan')}</p>
				</div>
			</div>
		</div>
	</div>
</main>

<style>
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		background: radial-gradient(circle at 50% 35%, var(--surface-raised), var(--surface) 70%);
		color: var(--on-surface);
	}
	.scroll {
		display: grid;
		justify-items: center;
		overflow-y: auto;
		height: 100%;
		padding: max(var(--space-6), env(safe-area-inset-top)) var(--space-5)
			max(var(--space-6), env(safe-area-inset-bottom));
	}
	/* The name in the middle of what is left, the choices at the foot, where a thumb reaches. */
	.column {
		display: grid;
		grid-template-rows: 1fr auto;
		gap: var(--space-6);
		width: min(100%, calc(26 * var(--u)));
	}
	.brand {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-4);
		--logo-height: calc(7 * var(--u));
		font-size: 1.7rem;
		text-align: center;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 1rem;
		line-height: calc(1.45 * var(--line-spacing));
		text-align: center;
		text-wrap: balance;
	}
	.ways {
		display: grid;
		gap: var(--space-5);
	}
	.way {
		display: grid;
		gap: var(--space-2);
	}
	.way :global(.button) {
		inline-size: 100%;
		min-block-size: calc(3.5 * var(--u));
	}
	/* A computer's window or a tablet: one group in the middle, the choices straight under the name. */
	@media (min-width: 40rem) and (min-height: 36rem) {
		.column {
			grid-template-rows: auto auto;
			align-content: center;
		}
	}
</style>
