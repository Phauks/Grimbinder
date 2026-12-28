<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	import AdultRow from '#lib/features/account/AdultRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';

	// Every age rule in one place (Trevor, 2026-12-22: "a consolidated space to identify age
	// requirements", its own page, option A). A part of the app that isn't live yet gets its row
	// when it is: paying (core/ages.ts has its age already).
	const RULES = [
		{
			age: AGES.account,
			name: 'Make an account',
			text: 'An account lets you add friends, join groups and publish in the Workshop.'
		},
		{
			age: AGES.guest,
			name: 'Join a game without an account',
			text: 'We ask once on each device, before you join your first game.'
		},
		{
			age: AGES.call,
			name: 'Join a call',
			text: 'Voice and video with people you know, with or without an account.'
		},
		{
			age: AGES['voice-channel'],
			name: "Talk in a group's voice channel or a Workshop item's call",
			text: "Everyone in the group's chat, or working on the item, can join. You may not know them all."
		},
		{
			age: AGES['channel-camera'],
			name: "Use a camera in a group's voice channel or a Workshop item's call",
			text: 'Sharing your screen there too. We ask once, before the first time.'
		},
		{
			age: AGES['public-games'],
			name: 'Public games',
			text: 'Listing or joining one, because you may not know the other players.'
		},
		{
			age: AGES['call-host'],
			name: 'Run a call on your own computer',
			text: 'Every player in the call can see your internet address. Joining one is like any other call.'
		},
		{
			age: AGES.forum,
			name: 'The forum',
			text: 'Reading and writing in it, App requests included. Feedback only the admins read has no age.'
		},
		{
			age: AGES['public-rulings'],
			name: 'Rulings with the general public',
			text: "Asking people you don't know how to rule, or answering them. Friends and groups can ask you at any age."
		},
		{
			age: AGES.recording,
			name: 'Be recorded in a game',
			text: 'Your voice or camera, as you choose, because a recording can be downloaded and shared.'
		},
		{
			age: AGES['storyteller-rating'],
			name: 'Show your Storyteller rating',
			text: 'On your profile and beside your name, where anyone can see it.'
		},
		{
			age: AGES['profile-links'],
			name: 'Show your links to everyone',
			text: 'The links on your profile. Your friends see them at any age.'
		},
		{
			age: AGES['profile-flags'],
			name: 'Show your flags to everyone',
			text: 'The flags on your profile. Your friends can see them at any age, if you like.'
		},
		{
			age: AGES.streaming,
			name: 'Live streams',
			text: 'Streaming a game, or being seen or heard on one. Anyone can watch.'
		},
		{
			age: AGES.moderator,
			name: 'Be an admin or a moderator',
			text: 'They read what people report, some of it private or upsetting.'
		},
		{
			age: AGES.code,
			name: 'Codes for adults',
			text: 'A code we handed out for adults only. Other codes work at any age.'
		}
	];
</script>

<svelte:head>
	<title>Age Requirements · {APP_NAME}</title>
</svelte:head>

<Page title="Age Requirements" legal>
	<Panel first>
		<PageSection title="How old you must be" card>
			<ul class="rules">
				{#each RULES as rule (rule.name)}
					<li>
						<span class="age">{rule.age}<small>or over</small></span>
						<div>
							<h3>{rule.name}</h3>
							<p>{rule.text}</p>
						</div>
					</li>
				{/each}
			</ul>
		</PageSection>
		{#snippet second()}
			<PageSection title="Your answer" card>
				<AdultRow />
			</PageSection>
			<PageSection title="If you're younger" card>
				<ul class="younger">
					<li>
						<strong>Under {AGES.account}:</strong> play with a parent or guardian, without an account
						or calls.
					</li>
					<li>
						<strong>{AGES.account} to 15:</strong> in some European countries, a parent has to agree before
						you use a microphone or camera.
					</li>
				</ul>
			</PageSection>
			<PageSection title="What we keep" card>
				<p>
					Your answer and its date, never your birthday or proof. Without an account, it stays on
					your device.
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
	.rules li {
		display: grid;
		grid-template-columns: 4.6rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-3) 0;
	}
	.rules li + li {
		border-top: 1px solid var(--border); /* px-ok: a hairline */
	}
	.rules li:first-child {
		padding-top: 0;
	}
	.rules li:last-child {
		padding-bottom: 0;
	}
	.age {
		display: grid;
		justify-items: center;
		color: var(--heading);
		font-size: 1.9rem;
		font-weight: 700;
		line-height: 1;
	}
	small {
		margin-top: 0.3em;
		font-size: 0.8rem;
		font-weight: var(--text-weight);
	}
	h3 {
		color: var(--on-surface);
		margin: 0 0 0.15em;
		font-size: 1.05rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	p {
		margin: 0;
	}
	.younger {
		gap: var(--space-3);
	}
</style>
