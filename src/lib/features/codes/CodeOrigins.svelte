<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PromoCard from './PromoCard.svelte';

	/** How someone may have got a code, beside a card that shows what one looks like. */
	const origins = [
		{ icon: 'about', name: 'codes.where.card', line: 'codes.where.cardLine' },
		{ icon: 'pasteLink', name: 'codes.where.link', line: 'codes.where.linkLine' },
		{ icon: 'players', name: 'codes.where.event', line: 'codes.where.eventLine' }
	] as const;
</script>

<section>
	<h2>{t('codes.where')}</h2>
	<div class="columns">
		<!-- A picture: its QR code opens this page with no code. -->
		<div class="sample" aria-hidden="true">
			<PromoCard
				card={{
					heading: t('codes.start.heading'),
					line: '',
					look: 'gold',
					size: 'card',
					logo: true,
					qr: true
				}}
				code=""
				shown="K7QM-2XRD-9FHT"
				until={null}
			/>
		</div>
		<ul>
			{#each origins as { icon, name, line } (name)}
				<li>
					<span class="icon"><Icon name={icon} /></span>
					<div>
						<h3>{t(name)}</h3>
						<p>{t(line)}</p>
					</div>
				</li>
			{/each}
		</ul>
	</div>
</section>

<style>
	section {
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-4);
		border-top: 1px solid var(--border);
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		color: var(--heading);
		font: 600 1.35rem var(--font-heading);
	}
	h3 {
		color: var(--on-surface);
		font: 600 1em var(--font-body);
	}
	p {
		color: var(--on-surface-muted);
	}
	.columns {
		display: grid;
		gap: var(--space-4) calc(2 * var(--u));
		align-items: center;
	}
	.sample {
		overflow: hidden;
		border-radius: var(--radius-md);
	}
	ul {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-3);
	}
	.icon {
		color: var(--heading);
		font-size: 1.5rem;
		line-height: 1;
	}
	@media (min-width: 48rem) {
		.columns {
			grid-template-columns: 19rem minmax(0, 1fr);
		}
	}
</style>
