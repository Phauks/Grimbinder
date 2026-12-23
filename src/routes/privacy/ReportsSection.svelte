<!-- The Privacy policy's part on reports. -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Reports">
	<p>
		"Submit feedback", "Report a problem" and the problem log open a report form in the app. Nothing
		is sent until you press Send. A report holds:
	</p>
	<ul>
		<li>
			What you write: the kind of report, a title, a description and, if you add one, a way to
			contact you.
		</li>
		<li>
			The page you were on, the app version and your browser's description, listed under "Sent with
			it" before you send.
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
			one of a channel's name with that name, and one of a group's poll with its question and
			answers, so an admin can check it and delete it.
		</li>
		<li>
			When you report a message, a poll, a profile, a player, a group, a public game or a Workshop
			item, which one it is, what you say is wrong, and the account behind it, found by our server,
			so an admin can open it. You don't see that account, and the report stops naming it when the
			account is deleted.
		</li>
		<li>
			When you report someone's profile, the names of the flags and a copy of the links to other
			sites you see on it, only if you leave them in, so an admin can judge what only friends or
			players see.
		</li>
		<li>
			Otherwise a report never holds player names, notes, games or room codes, and web addresses are
			shortened.
		</li>
	</ul>
	<p>
		Reports are stored on our server (Cloudflare Durable Object storage) for the app's maintainer to
		read. If you send one while signed in, other signed-in people can see its title and description
		with your username on the Reports page, so leave out anything private. Reports of harmful or
		private content, of security problems and of Workshop items are the exception: only the admins
		and you can read them. When one of those arrives, the admins get an email with its number and
		nothing it says. Your IP address is used to limit how many reports can be sent each minute and
		is not stored with the report. A report is deleted a year after we close it, or sooner when
		storage fills.
	</p>
</PageSection>

<style>
	p,
	ul {
		margin: 0;
	}
	li + li {
		margin-top: var(--space-2);
	}
</style>
