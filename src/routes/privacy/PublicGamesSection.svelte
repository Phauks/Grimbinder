<!-- The Privacy policy's part on public and scheduled games: who sees what, and how long it is kept. -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Public and scheduled games">
	<ul>
		<li>
			A Storyteller can list their live room in Public games. Anyone can then see, without an
			account, what the Storyteller wrote (its name, description, tags, language and rules), their
			username, their Storyteller rating if they show one, the script's name, how far the game is,
			each seat's player name, and the country the room was opened from, which Cloudflare estimates
			from the Storyteller's IP address. Only signed-in people who said they are 18 or over can
			join. Taking the game off the list, or closing the room, removes all of it.
		</li>
		<li>
			A scheduled game keeps what the person who posted it wrote (its name, description, place, date
			and time, their time zone, seats and games), who posted it, who hosts it, who is going, who is
			waiting for a seat, and when each of them last had its page open. Anyone with its link can see
			the game, who posted it, who hosts it and how many are going. An app you paste the link into
			can show its name, games, seats and start. It also shows in the groups the poster picks, and
			to anyone if they make it public.
		</li>
		<li>
			The usernames and profile icons of the people going to a scheduled game, or waiting for a
			seat, are shown to its poster, to each other and to members of the groups it shows in. Its
			place is shown to its poster and the people going. If the game is or was public, it is shown
			only to those of them the poster picks, and the game keeps who they are. The description is
			shown to everyone who can see the game, so don't write a home address there.
		</li>
		<li>
			If you pick a time under "Remind me", the game keeps it until the start, and your account
			keeps that device's push address (up to 5 devices) to send you reminders and tell you of a
			cancelled game or a free seat. The same goes for a device that already gets game invites when
			you say you are going. It stops once that device gets no game invites and no game has a
			reminder of yours. "Add to calendar" gives your own calendar the game's name, description,
			place, start and link: with Google Calendar, Google gets them.
		</li>
		<li>
			The room's code goes only to the people going. A scheduled game is deleted six hours after it
			starts. One its poster cancels says so to the people who were going or waiting for up to seven
			days, then is deleted. One that repeats moves to its next date and forgets everyone going or
			waiting but its host.
		</li>
	</ul>
</PageSection>
