<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import { lastUpdated } from '#lib/features/account/policy-dates.ts';
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageDate from '#lib/ui/layout/PageDate.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	// The rules for using the app, and how to have something removed (Trevor, 2026-12-22, from the
	// GDPR review). It says what the EU's Digital Services Act asks of a host in its terms (what is
	// not allowed, how reports are handled, a reason for every removal) and the 48 hours of the US
	// TAKE IT DOWN Act. Accepted with the privacy policy, so one `PRIVACY_VERSION` covers both.
</script>

<svelte:head>
	<title>Terms · {APP_NAME}</title>
</svelte:head>

<Page title="Terms" legal>
	<PageSection title="Using the app">
		<p>
			{APP_NAME} is free. You can run and join games without an account. Using it means you agree to these
			terms, and the <a href={resolve('/privacy')}>privacy policy</a> says what we store and why.
		</p>
		<ul>
			<li>
				You must be {AGES.account} or over to make an account, and {AGES.call} or over to join a call.
			</li>
			<li>
				You must be {AGES['public-games']} or over to list a public game or join one, because they put
				you in a room with people you don't know. <a href={resolve('/ages')}>Age requirements</a>
				lists every age.
			</li>
			<li>
				You must be {AGES.forum} or over, with an account, to use the forum. Anyone can still send feedback
				that only the admins read.
			</li>
			<li>
				You must be {AGES['call-host']} or over to run a call on your own computer, because every player
				in it can see your internet address.
			</li>
			<li>
				You must be {AGES['profile-links']} or over to show the links on your profile to everyone. Your
				friends see them whatever your age. The same goes for showing your flags to everyone.
			</li>
			<li>
				Keep your sign-in codes, password and API keys to yourself. Tell us if someone else has used
				your account.
			</li>
		</ul>
	</PageSection>
	<PageSection title="What you make and share">
		<p>
			What you make stays yours: scripts, characters, games, pictures and anything else. When you
			share or publish something, you let us store it and show it to the people you shared it with,
			and let them use it in their games, for as long as it is shared. Only share what you made or
			have permission to share.
		</p>
	</PageSection>
	<!-- The forum's rules link to the sections with an id (forum/ForumRules.svelte). -->
	<div id="not-allowed">
		<PageSection title="What is not allowed">
			<p>
				In names, pictures, messages, chat, calls, groups, public games, the forum and the Workshop,
				don't:
			</p>
			<ul>
				<li>Harass, threaten or stalk anyone, or attack people for who they are.</li>
				<li>
					Share anything sexual that involves someone under 18. We remove it and report it to the
					authorities.
				</li>
				<li>
					Share intimate pictures or video of someone without their consent, including ones made or
					changed by a computer.
				</li>
				<li>
					Share pornography, or anything that encourages suicide, self-harm or an eating disorder.
				</li>
				<li>
					Bully anyone, or encourage violence, dangerous stunts or taking harmful substances.
					Made-up violence in a game's story is fine.
				</li>
				<li>Share someone's private details, or record a call without telling everyone in it.</li>
				<li>Post a recording of someone who asked you not to.</li>
				<li>
					Stream or post the app's own screen, sound or video of people who haven't agreed to it.
				</li>
				<li>
					Add links to your profile that aren't your own pages, that lead to anything on this list,
					or that mislead people about where they go. An admin can remove them.
				</li>
				<li>Pretend to be someone else in a way that misleads people.</li>
				<li>Share what the law forbids, or what someone else owns, without permission.</li>
				<li>Send spam, or try to break, overload or get around the limits of the app.</li>
			</ul>
		</PageSection>
	</div>
	<!-- The window that says a word was stopped links here. -->
	<div id="words-we-stop">
		<PageSection title="Words we stop">
			<p>
				A program looks at what you write before other people can see it. It stops slurs against
				people for who they are, and sexual words, mostly in English, even when some of the letters
				are changed. Plain swearing is fine.
			</p>
			<p>
				It checks names, messages, forum posts, ruling questions and answers, reviews, profiles,
				groups, polls, public and scheduled games, and what you publish to the Workshop. It doesn't
				check calls, a room's own script, or what stays on your device.
			</p>
			<p>
				When it stops something, nothing is sent and nobody is told. The app shows you which word it
				was, so you can change it. If the program got it wrong, press This is a mistake, and an
				admin will look at it.
			</p>
		</PageSection>
	</div>
	<PageSection title="Pictures we check">
		<p>
			A program looks at the pictures you choose for your profile, publish to the Workshop or show
			as a background in a room, normally before other people can see them. It holds back ones that
			look sexual. It doesn't look inside other files people publish, such as icon packs, so report
			a picture there that breaks these rules. The program can be wrong, so you can take the picture
			out or ask an admin, and only you see it until they decide.
		</p>
	</PageSection>
	<PageSection title="Young people">
		<p>
			Children can come across other people here, so what is not allowed applies to everyone,
			everywhere in the app. You can report any message, ruling question or answer, forum post,
			profile, group, public game or Workshop item, and block anyone who writes to you. Only friends
			can send you messages directly, except that players in the same game can write to each other
			privately in its chat, and you join a chat with several people, or a group's chat, only if you
			say yes. Friends and groups can ask you about a ruling only if you say yes to that too. Asking
			the general public about a ruling, and answering them, is for people of
			{AGES['public-rulings']} or over who said yes to it, and can't hold links. Public games are for
			people of {AGES['public-games']} or over, and the forum for people of
			{AGES.forum} or over.
		</p>
	</PageSection>
	<div id="ask-for-removal">
		<PageSection title="Ask for something to be removed">
			<p>
				Anyone can ask, with or without an account. Use Report on a message, forum post, profile,
				group, public game or Workshop item, or the button here, or write to <SupportEmail />. Say
				what it is, where it is, what is wrong with it and how to reach you. Our admins read these.
				Moderators can read reports about something in the app, but never your contact.
			</p>
			<Button icon="report" align="start" onclick={() => reportDialog.show({ kind: 'removal' })}
				>Report something</Button
			>
			<ul>
				<li>
					Intimate pictures or video shared without consent: we remove them, and any copies we know
					of, within 48 hours of a valid request. For that, include your name as a signature, where
					the picture is, a line saying you believe in good faith that the person in it did not
					agree to it being shared, and how to reach you. Someone you trust can ask for you.
				</li>
				<li>
					Work you own: say what the work is, where the copy is, and that you own it or act for the
					owner.
				</li>
				<li>Anything else: a person reads each report and decides.</li>
			</ul>
			<p>
				If someone is in danger, contact the emergency services first. Calls are not stored unless
				someone chose to be recorded, and room chat only until the game ends (a week after it in a
				slow game), so a report about them needs to say what happened.
			</p>
		</PageSection>
	</div>
	<div id="what-we-may-do">
		<PageSection title="What we may do">
			<p>
				When something breaks these terms, we may remove it, remove a username, rename or delete a
				group, end a public listing, close a room, or suspend or close the account, depending on how
				serious it is and whether it keeps happening. A person decides, never a program alone. We
				tell you what we did and why when we have a way to reach you, unless the law stops us, and
				you can answer with a report or by email if you think we got it wrong. We then look at it
				again. You can also go to court.
			</p>
			<p>
				One thing happens before a person looks: a forum post or reply that three people report as
				harmful is hidden until one of us has looked at it. Then it comes back, or we delete it and
				tell its writer why.
			</p>
			<p>
				A Storyteller or a group's owner runs their own room or group: they can remove people from
				it and set rules of their own.
			</p>
		</PageSection>
	</div>
	<PageSection title="What we can and can't promise">
		<p>
			The app is made by a very small team and offered as it is. It may stop working, change or lose
			something, so keep an export of anything you would miss. As far as the law allows, we are not
			responsible for losses from using it. Nothing here takes away rights the law gives you where
			you live.
		</p>
	</PageSection>
	<PageSection title="Changes and leaving">
		<p>
			When these terms change in a way that matters, the date below changes and we ask everyone with
			an account to accept them again. You can stop at any time, and delete your account on the
			<a href={resolve('/account')}>Account</a> page.
		</p>
	</PageSection>
	<PageSection title="Contact">
		<p>
			To reach the people who run {BRAND.domain}, write to <SupportEmail />, or use "Submit
			feedback" in the menu or the button above and leave a way to contact you if you want an
			answer.
		</p>
	</PageSection>
	<PageDate>Last updated {lastUpdated('terms')}</PageDate>
</Page>

<style>
	/* A link to a section leaves room over its heading, as the text moves up a little when the
	   app's font loads after the jump. */
	div[id] {
		scroll-margin-top: calc(var(--app-top) + var(--tap-target));
	}
</style>
