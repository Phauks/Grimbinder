<script lang="ts">
	import { ADULT_AGE, AGES } from '#lib/core/ages.ts';
	import AdultRow from '#lib/features/account/AdultRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';

	// Every age rule in one place (Trevor, 2026-12-22: "a consolidated space to identify age
	// requirements", its own page, option A), as one section for each age, which its heading alone
	// names (Trevor, 2027-01-02: "extremely duplicative with ages, can we just have two sections").
	// A part of the app that isn't live yet gets its row when it is: paying (core/ages.ts has its
	// age already).
	interface Rule {
		/** The parts of the app it is about: their age picks its section. */
		parts: (keyof typeof AGES)[];
		name: string;
		/** Only what the name can't say. */
		text?: string;
	}
	const RULES: Rule[] = [
		{ parts: ['account'], name: 'Make an account' },
		{ parts: ['guest', 'call'], name: 'Join a game or its call, with or without an account' },
		{
			parts: ['voice-channel'],
			name: "Talk in a group's voice channel or a Workshop item's call",
			text: 'You may not know everyone there.'
		},
		{
			parts: ['public-games'],
			name: 'List or join public games',
			text: 'You may not know the other players.'
		},
		{
			parts: ['channel-camera'],
			name: "Show your camera or screen in a group's voice channel or a Workshop item's call"
		},
		{
			parts: ['forum'],
			name: 'Use the forum and App requests',
			text: 'Feedback that only the admins read is for any age.'
		},
		{
			parts: ['public-rulings'],
			name: 'Ask the general public for rulings, or answer them',
			text: 'Friends and groups can ask you at any age.'
		},
		{
			parts: ['recording'],
			name: 'Be recorded in a game',
			text: 'A recording can be downloaded and shared.'
		},
		{
			parts: ['streaming'],
			name: 'Stream a game, or be seen or heard on a stream',
			text: 'Anyone can watch.'
		},
		{
			parts: ['call-host'],
			name: 'Run a call on your own computer',
			text: 'Every player in the call can see your internet address.'
		},
		{
			parts: ['storyteller-rating', 'profile-links', 'profile-flags'],
			name: 'Show everyone your Storyteller rating, links or flags',
			text: 'Your friends can see your links and flags at any age.'
		},
		{
			parts: ['moderator'],
			name: 'Be an admin or a moderator',
			text: 'Some reports they read are private or upsetting.'
		},
		{ parts: ['code', 'survey'], name: 'Use codes and answer surveys meant for adults' }
	];
	const rulesAt = (age: number) => RULES.filter(({ parts }) => parts.some((p) => AGES[p] === age));
</script>

{#snippet rules(age: number)}
	<ul>
		{#each rulesAt(age) as { name, text } (name)}
			<li>
				<div>
					{name}
					{#if text}<small>{text}</small>{/if}
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

<Page legal>
	<Panel first>
		<PageSection title="{AGES.account} or over" card>
			{@render rules(AGES.account)}
			<p>If you're younger, play with a parent or guardian, without an account or calls.</p>
			<p>
				In some European countries, a parent has to agree before anyone under 16 uses a microphone
				or camera.
			</p>
		</PageSection>
		{#snippet second()}
			<PageSection title="{ADULT_AGE} or over" card>
				{@render rules(ADULT_AGE)}
				<AdultRow label="Your answer" />
				<p>
					We keep your answer and its date, never your birthday or proof. Without an account, it
					stays on your device.
				</p>
			</PageSection>
		{/snippet}
	</Panel>
</Page>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--border); /* px-ok: a hairline */
		color: var(--on-surface);
		line-height: calc(1.35 * var(--line-spacing));
	}
	/* Names, not sentences: the page's justified text would pull them apart. */
	div {
		text-align: start;
	}
	li:first-child {
		padding-top: 0;
	}
	small {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
