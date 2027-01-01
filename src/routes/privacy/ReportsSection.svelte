<!-- The Privacy policy's parts on reports, and on what admins do about them. -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
</script>

<PageSection title="Reports">
	<p>
		"Submit feedback", "Report a problem" and the problem log open a form in the app. Nothing is
		sent until you press Send or Post. What you send holds:
	</p>
	<ul>
		<li>
			What you write: what you ask for or the kind of report, a title, a description and, if you add
			one, a way to contact you.
		</li>
		<li>
			When you apply to help on the Contribute page: the role, your hours a week and what you write
			about yourself, with your username. Only you and the admins can read it. It goes a year after
			we close it, or sooner if you delete it or your account.
		</li>
		<li>
			If you keep a request between you and the admins, the replies you and they write under it.
			They go when the request does.
		</li>
		<li>
			The page you were on, the app version and your browser's description, listed under "See what's
			sent" before you send.
		</li>
		<li>
			A problem's details, or from the Diagnostics page its summary of this device and the app, only
			if you leave them in.
		</li>
		<li>
			When you send it from a script, the grimoire or the player view, that script, only if you
			leave it in.
		</li>
		<li>
			When you send it from a game you run, that game, only if you turn on "Include this game": its
			whole history, its players' names and characters, your notes, and where the board draws its
			seats and reminders, so the maintainer can open it and step through what happened. Only the
			maintainer can open it, and you too if you sent it signed in.
		</li>
		<li>
			When you report a chat message, its words and who sent it, and the room's code, only if you
			leave them in. A report of a message between accounts always goes with that message's words,
			one of a forum post or reply with its words, one of a channel's name with that name, and one
			of a group's poll with its question and answers, so an admin can check it and delete it.
		</li>
		<li>
			When you report a message, a forum post, a poll, a profile, a player, a group, a public game,
			a Workshop item or an event, which one it is, what you say is wrong, and the account behind
			it, found by our server, so an admin can open it. You don't see that account, and the report
			stops naming it when the account is deleted.
		</li>
		<li>
			When you report someone's profile, the names of the flags and a copy of the links to other
			sites you see on it, only if you leave them in, so an admin can judge what only friends or
			players see.
		</li>
		<li>
			When you report a recording, which one it is, when it started and what you say is wrong.
			Admins can't play it. They can delete it.
		</li>
		<li>
			Otherwise a report never holds player names, notes, games or room codes, and web addresses are
			shortened.
		</li>
	</ul>
	<p>
		Reports are stored on our server (Cloudflare Durable Object storage) for the app's maintainer to
		read. The admins can read them, and you too if you sent it signed in. Moderators, people we
		chose who are 18 or over and agreed to keep it private, can read reports about messages,
		profiles, groups, public games, the forum and the Workshop, with the username each is about. We
		never show them who sent a report, your contact or your device, or anyone's email address. The
		one exception is a request you post on the forum's App requests board: everyone in the forum can
		read its title and words under your username. Your contact, the page, the app version, your
		device, problem details and any script or game you send with it stay with the admins. When a
		report of harmful or private content, of a security problem, of a word stopped by mistake, of a
		Workshop item or of a picture to check arrives, the admins get an email with its number and
		nothing it says. Your IP address is used to limit how many reports can be sent each minute and
		is not stored with the report. A report is deleted a year after we close it, or sooner when
		storage fills. What only admins see of a request goes at the same time, when you delete the
		request, or two years after you sent it if we never closed it.
	</p>
</PageSection>

<PageSection title="When an admin or a moderator acts on an account">
	<p>
		When something breaks the terms, an admin or a moderator may suspend an account, clear a
		profile, rename a group, delete a reported message or forum post, hide a Workshop item or take a
		game off Public games. A moderator suspends for 7 days at most. Only an admin may delete an
		account or a group, take away a username, delete a recording or close a room. A person decides
		each one.
	</p>
	<ul>
		<li>
			Your account keeps what was done, which rule was broken, whether someone reported it (never
			who), what happened in our words and when, so the app can tell you. It goes when you close the
			notice, and a suspension when it ends. If your account is suspended or deleted, we also email
			you the same.
		</li>
		<li>
			When an admin deletes an account or a group, it closes straight away and is erased seven days
			later, so that a mistake can be undone.
		</li>
		<li>
			While an account is suspended it can't send messages to other accounts, ask for or answer
			rulings, join calls, list or join public games, write in a public game's chat, post in the
			forum or the Workshop, suggest events, or put pictures online for Tabletop Simulator. You can
			still download your data and delete the account.
		</li>
		<li>
			We keep a log of what admins and moderators did, and of what the app hid by itself: the id of
			the account, the room's code, the number of the report, Workshop item or forum post, or the
			name of the event, the action, the rule, the reason, the date and who did it. It holds no
			email address and no messages. Only admins see it, and each line is deleted after a year, also
			when the account is deleted sooner, so that we can answer a complaint and see when something
			keeps happening. Download my data has the lines about you.
		</li>
		<li>
			We keep a list of who is an admin or a moderator: the account, the role, who gave it and when,
			and when they agreed to our rules, until the role ends.
		</li>
		<li>
			Admins were once named by email address in a setting of ours. We keep a one-way code of each
			such address until it is out of that setting.
		</li>
		<li>
			If you sent the report while signed in, the app tells you whether we acted on it, never what
			was done to someone else.
		</li>
		<li>
			A recording we delete is gone from the app for everyone who was in it. We can't delete a copy
			its owner already downloaded.
		</li>
		<li>To have a decision looked at again, write to <SupportEmail />.</li>
	</ul>
</PageSection>
