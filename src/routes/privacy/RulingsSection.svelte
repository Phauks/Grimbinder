<!-- The Privacy policy's part on asking friends and groups for a ruling (plan M159). -->
<script lang="ts">
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<PageSection title="Rulings">
	<p>
		Someone running a game can ask other people how they would rule. You get no questions until you
		turn them on, for your friends and for each group on its own, and you can turn them off at any
		time. While they are on, your friends or that group's members who run a game see your name in
		the list of people they can ask. The Storyteller picks who gets each question, and nobody in the
		game's room gets it. Our server keeps:
	</p>
	<ul>
		<li>Whether you take questions from your friends, and from which groups.</li>
		<li>
			Each question: who asked it, its words, the script's name, how many players there are, the
			night or day, who it went to, how the Storyteller ruled, and which live room it was asked
			from, which nobody is shown.
		</li>
		<li>
			The board, only if the Storyteller turns on Show the grim: the script, the characters and the
			reminders. It never holds the players' names or the Storyteller's notes.
		</li>
		<li>
			Each answer: who gave it, what they picked and why. Only the person who asked sees who
			answered and what they said.
		</li>
	</ul>
	<p>
		A question is deleted seven days after it was asked, with its board and answers. You can report
		or block whoever wrote a question or an answer. A report goes with its words and who wrote them,
		and an admin can delete them. A question or answer someone reported stays with the report. If
		you turn on Notify me on this device, our server keeps your browser's push address, as for game
		invites, and sends it who asked and the script's name, never the question.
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
