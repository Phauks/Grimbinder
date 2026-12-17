<script lang="ts">
	/*
	 * The names on the bag draw's reveal, shown where the token will be until the player has
	 * picked theirs (Trevor, 2026-12-04, look G: "maybe we don't show token before name is
	 * selected?", "but we need ppl to confirm name"): the room's phones as seats to tap, with
	 * their pictures, then an Other field for a name nobody's phone gave. A phone with no name,
	 * or with a name another phone also gave, is marked, and a line under says why (Trevor,
	 * 2026-12-03). Reveal, in the dialog's actions, confirms the pick.
	 */
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { sharedNames, type NameChoice } from './name-choices.ts';

	interface Props {
		value: string;
		choices: readonly NameChoice[];
		/** Enter in the Other field: reveal, when the name allows it. */
		oncommit?: () => void;
	}

	let { value = $bindable(), choices, oncommit }: Props = $props();

	const host = roomHost();
	const fold = (name: string) => name.trim().toLocaleLowerCase();
	/** The Other field's text, starting with a name no seat here has; a tapped seat clears it. */
	let other = $state(
		untrack(() =>
			choices.some((c) => c.name !== undefined && fold(c.name) === fold(value)) ? '' : value
		)
	);
	const picked = (c: NameChoice) => c.name !== undefined && fold(c.name) === fold(value);
	function pick(c: NameChoice) {
		if (c.name === undefined) return;
		value = c.name;
		other = '';
	}

	/** The seat's name with what its marks say, as its name pill is drawn, not read out. */
	function label(c: NameChoice): string {
		if (c.name === undefined) return t('setup.reveal.noNameMark');
		const notes = [
			c.sameName ? t('setup.reveal.sameNameMark') : '',
			c.member ? '' : t('setup.reveal.noPhoneMark')
		];
		return [c.name, ...notes.filter((n) => n !== '')].join(', ');
	}

	const shared = $derived(sharedNames(host.members, host.sameName));
	const nameless = $derived(choices.filter((c) => c.name === undefined).length);
</script>

<div class="pick" data-testid="reveal-names">
	{#if choices.length > 0}
		<div class="seats" role="group" aria-label={t('setup.reveal.pickName')}>
			{#each choices as c, i (c.key)}
				<button
					type="button"
					class="seat"
					data-testid="reveal-name-choice"
					aria-label={label(c)}
					aria-pressed={picked(c)}
					disabled={c.name === undefined}
					onclick={() => pick(c)}
				>
					<SeatDisc
						size={56}
						name={c.name ?? t('setup.reveal.noName')}
						number={i + 1}
						avatar={c.member?.avatar ?? 'initials'}
						picture={c.member && host.memberPicture(c.member)}
						misfit={c.name === undefined}
						role={picked(c) ? 'source' : undefined}
					>
						{#snippet marks()}
							{#if c.name === undefined || c.sameName}<span class="mark warn"
									><Icon name="warning" /></span
								>{/if}
							{#if !c.member}<span class="mark no-phone"><Icon name="noPhone" /></span>{/if}
						{/snippet}
					</SeatDisc>
				</button>
			{/each}
		</div>
	{/if}
	<TextField
		label={t('setup.reveal.otherLabel')}
		hideLabel
		placeholder={t('setup.reveal.other')}
		value={other}
		enterkeyhint="done"
		oninput={(next) => {
			other = next;
			value = next.trim();
		}}
		oncommit={() => oncommit?.()}
	/>
	<p class="warnings" data-testid="reveal-name-warnings">
		{#each shared as group (group.name)}<span class="warning"
				><Icon name="warning" />{t('setup.reveal.sameName', group)}</span
			>{/each}
		{#if nameless > 0}<span class="warning"
				><Icon name="warning" />{t('setup.reveal.nameless', { count: nameless })}</span
			>{/if}
	</p>
</div>

<style>
	.pick {
		display: grid;
		align-content: center;
		gap: var(--space-3);
		width: min(100%, 36rem);
	}
	/* Every name in view at once, 15 on a phone (Trevor, 2026-12-03: worst case). */
	.seats {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.25rem, 1fr));
		justify-items: center;
		gap: var(--space-4) var(--space-2);
		padding-top: var(--space-2);
	}
	.seat {
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.seat:disabled {
		cursor: default;
	}
	.mark {
		position: absolute;
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 50%;
		font-size: 0.8rem;
	}
	.mark :global(svg) {
		width: 70%;
		height: 70%;
	}
	.mark.warn {
		top: -8%;
		left: calc(50% - 0.7rem);
		background: var(--accent);
		color: var(--on-accent);
	}
	.mark.no-phone {
		top: -4%;
		right: -4%;
		background: var(--surface-raised);
		color: var(--on-surface-muted);
		box-shadow: 0 0 0 1px var(--border); /* px-ok: hairline */
	}
	/* A player's name is in the player font, as on their seat. */
	.pick :global(input) {
		font-family: var(--font-player);
	}
	/* One line kept for the warnings, so the field never moves when one comes or goes. */
	.warnings {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-height: 1.4em;
		margin: 0;
		color: var(--accent);
		font-size: 0.85rem;
		text-align: start;
	}
	.warning {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
</style>
