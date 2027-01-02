<!-- The Privacy policy's part on slow games (plan M198): the chat their rooms keep, and the grimoire. -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Slow games">
	<p>
		A slow game is played by text over days or weeks, so its chat has to wait for people. Before you
		join, the app says that a game is slow and that its messages are kept.
	</p>
	<p>
		For a slow game our server keeps the last 2,000 messages written to everyone in Town, the last
		500 between each two players, and the chat with the Storyteller: who wrote each one, its words,
		when, its reactions and who it was for. Only the people a message was for can read it. A private
		message between two players is for those two alone: neither the Storyteller nor the site's
		admins can open it in the app. Whoever runs our storage at Cloudflare could technically reach
		it, and it isn't end-to-end encrypted.
	</p>
	<p>
		All of it is deleted 7 days after the game ends. It goes sooner if the Storyteller closes the
		room, deletes the game, turns Chat off or starts another game, or after 14 days with nobody in
		the room. An unfinished game is then kept as in Live rooms, above. No message is kept for more
		than 90 days, however long the game lasts. It then leaves Cloudflare's own history of our
		storage within 30 days.
	</p>
	<p>
		While you're in the game, you can delete your own message, which deletes it for everyone. If you
		leave, what you wrote stays for the others until the game's messages are deleted. We don't keep
		what a message said before an edit. If you leave the room or are removed from it, you get no
		more of its messages. Someone who takes over your seat, or becomes the Storyteller, doesn't get
		the private messages from before. You can report any message, and one you report stays with the
		report. If you block someone, their private messages don't reach you. In the chat between a
		player and the Storyteller, they arrive but stay hidden.
	</p>
	<p>
		If the Storyteller turns on "Someone can run it if you're away", the room also keeps a copy of
		the whole grimoire: names, characters, reminders and the Storyteller's notes. It is sent to
		nobody unless the Storyteller has been away for 3 days and the players choose someone watching
		to take over. That person then gets it, but no private messages. The copy is deleted when the
		game ends or when the Storyteller turns this off.
	</p>
</PageSection>
