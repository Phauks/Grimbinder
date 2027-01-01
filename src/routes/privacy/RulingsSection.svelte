<!-- The Privacy policy's part on asking friends, groups and the general public for a ruling (plan M159). -->
<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import { MAX_PUBLIC, PUBLIC_QUIET_MS } from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';

	const QUIET_DAYS = PUBLIC_QUIET_MS / (24 * 60 * 60 * 1000);
</script>

<PageSection title="Rulings">
	<p>
		Someone running a game can ask other people how they would rule. You get no questions until you
		turn them on, for your friends, for each group on its own and for the general public, and you
		can turn them off at any time. You also say which games you know, and get questions only about
		those. The one exception is a game that isn't on the Workshop: friends and groups you take
		questions from can ask you about it, as long as you chose at least one game. While questions
		from them are on, your friends or that group's members who run a game see your name in the list
		of people they can ask. The Storyteller picks who gets each question, and nobody in the game's
		room gets it.
	</p>
	<p>
		The general public is anyone here you may not know. Asking them, and taking their questions, is
		for people who told us they are {AGES['public-rulings']} or over. Our server picks up to
		{MAX_PUBLIC} people at random from those who said yes and know the game. The Storyteller is never
		shown who they are, only how many, and sees your username if you answer. You see the username of whoever
		asks. These questions and answers can't hold links, and a board sent with one has no pictures of its
		own.
	</p>
	<p>Our server keeps:</p>
	<ul>
		<li>Whether you take questions from your friends, and from which groups.</li>
		<li>
			Which games you said you know. Nobody else is shown this list, but someone who can ask you
			about a game can tell that you know it. We use it only to pick which questions reach you.
		</li>
		<li>
			Whether you take questions from the general public. While you do, your account is on the list
			we pick from, with the last day you opened the app and how many of these questions you got in
			the last day. We don't pick anyone who hasn't opened the app for {QUIET_DAYS} days. You leave the
			list as soon as you turn this off, take back that you are {AGES['public-rulings']} or over, or delete
			your account.
		</li>
		<li>
			Each question: who asked it, its words, the answers to choose from (which can be the seats by
			number or the script's characters), which game it is, the script's name, how many players
			there are, the night or day, who it went to, how the Storyteller ruled, and which live room it
			was asked from, which nobody is shown.
		</li>
		<li>
			The board, only if the Storyteller turns on Share Storyteller View: the script, the characters
			and the reminders. It never holds the players' names or the Storyteller's notes.
		</li>
		<li>
			Each answer: who gave it, what they picked and why. Only the person who asked sees who
			answered and what they said.
		</li>
	</ul>
	<p>
		A question is deleted seven days after it was asked, with its board and answers. You can report
		or block whoever wrote a question or an answer. A report goes with its words, the script's name
		and its own characters, and who wrote them, and an admin or a moderator can delete them. A
		question or answer someone reported stays with the report. If you turn on Notify me on this
		device, our server keeps your device's push address, as for game invites, and sends it who asked
		and the script's name, never the question. For a question from the general public it sends
		neither.
	</p>
</PageSection>
