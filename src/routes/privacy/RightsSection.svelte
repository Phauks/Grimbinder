<script lang="ts">
	// The privacy policy on reasons, who else handles data and rights: what GDPR Article 13 asks a
	// privacy notice to say (Trevor, 2026-12-22).
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
</script>

<PageSection title="Why we may use your data">
	<p>UK and EU law asks us to name a lawful reason for each use of personal data. Ours are:</p>
	<ul>
		<li>
			<strong>To give you what you asked for</strong> (a contract with you): your account and what it
			syncs, live rooms, calls and chat, friends, messages, rulings, the forum, groups, scheduled and
			public games, and what you publish, share, suggest or work on together.
		</li>
		<li>
			<strong>Because you agreed</strong> (consent): your microphone and camera, notifications, captions
			of your voice, being recorded or streamed, your pronouns, your flags, counting your achievements,
			letting us write back about a survey answer, letting spectators follow you, and showing your profile
			or your Storyteller rating to everyone. You can turn each off at any time, which doesn't change
			what was done before.
		</li>
		<li>
			<strong>To keep the app working and safe</strong> (our legitimate interests): request logs, limits
			on how often something can be done, checking that nobody uses a code twice, the list of accounts,
			choosing who helps us run the app, what each account costs us and signs of abuse, the game history,
			the names of other players in saved games and game histories, reports, hiding or removing what people
			report in the forum, what admins do about an account, the log of it (kept a year even when the account
			is deleted, so we can answer a complaint and see when something keeps happening), the ratings players
			give Storytellers, the counts of games and errors, our short surveys and the gifts for them, the
			copies of our server's data, and admins watching a room to look after the service.
		</li>
	</ul>
	<p>
		You don't have to give us any of it. Without an email address we can't make you an account, and
		without a microphone or camera you can still listen and chat. We never sell your data, use it
		for advertising, or let a computer alone make decisions about you that matter.
	</p>
</PageSection>
<PageSection title="Who else handles it, and where">
	<p>
		Cloudflare, a company in the United States, runs our servers, storage, email and calls, and
		handles the data for us under its
		<a href="https://www.cloudflare.com/cloudflare-customer-dpa/" target="_blank" rel="noopener"
			>data processing agreement</a
		>. It has data centres around the world, so your data may be kept or handled outside your
		country, including in the United States. For people in the EU and the UK, that agreement covers
		those moves with the EU-US Data Privacy Framework, its UK extension and the EU's standard
		contract terms. An email you send to <SupportEmail /> goes through Cloudflare to our mailbox at Google,
		where we keep it for as long as we need it to deal with what you wrote. Apart from what you share
		or publish yourself, and the other services named on this page, we give your data to nobody else unless
		the law makes us.
	</p>
</PageSection>
<PageSection title="Your rights">
	<p>Wherever you live, you can ask us to:</p>
	<ul>
		<li>tell you what we hold about you and give you a copy;</li>
		<li>correct it, delete it, or stop using it for a while;</li>
		<li>stop a use we make for our own legitimate interests;</li>
		<li>give you what you gave us as a file you can take to another service.</li>
	</ul>
	<p>
		These rights are yours even if you never used the app, for example when a Storyteller typed your
		name for a seat. We can't search games people keep on their devices or accounts, so ask the
		Storyteller or the people you played with first; if that doesn't settle it, ask us.
	</p>
	<p>
		The Account page does much of this straight away. For the rest, or to complain about how we
		handled your data, write to <SupportEmail />, or use Submit feedback and leave a way to reach
		you. We answer within one month. If you aren't happy with the answer, you can complain to your
		country's data protection authority: in the UK, the
		<a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener"
			>Information Commissioner's Office</a
		>; in the EU,
		<a
			href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en"
			target="_blank"
			rel="noopener">the authority where you live</a
		>.
	</p>
</PageSection>
