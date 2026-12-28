<!-- The Privacy policy's part on messages outside games: who reads them, what is kept and how it goes. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { HISTORY_FROM } from '#lib/core/protocol/messages/messages-protocol.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';

	const historyFrom = new Date(HISTORY_FROM).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
</script>

<PageSection title="Messages">
	<p>
		With an account you can write to a friend, to several friends together, and in the chat of a
		group you are in. This is apart from room chat. Our server keeps:
	</p>
	<ul>
		<li>
			Each message: who wrote it, its words, when, what it said before each edit, who reacted to it,
			and whether it is pinned. We don't keep who pinned it. Messages are deleted a year after they
			were sent. Deleting your own message deletes it for everyone at once, and from Cloudflare's
			own history of our storage within 30 days.
		</li>
		<li>
			Who is in each chat, who asked them, the name people gave it, and when you last opened it, to
			count what is new to you. Nobody else is shown when you read something.
		</li>
		<li>
			When people were asked, joined or left, and who last named the chat, shown as lines in the
			chat. These go after a year. Deleting your account takes you out of them at once.
		</li>
		<li>
			The channels in a group's chat, the headings they sit under, their names, and which ones you
			mute. Nobody else is shown what you mute.
		</li>
		<li>
			What you send with the + button: a script, a Workshop item, or an invite to your live game.
			The message keeps the item's name and its link or the room's code, and people in the chat open
			it from there. An invite stops working when the game closes or after 12 hours.
		</li>
		<li>
			If you turn on "Notify me of new messages" in a chat's details, that choice, until you turn it
			off or leave the chat. Your account also keeps that device's push address (up to 5 devices,
			apart from game invites and groups) until you turn off the last chat's notifications there.
			Signing out on that device stops its address working. The push service of your browser or our
			app (Google, Apple, Mozilla or Microsoft) carries the notification, encrypted so it can't read
			it. Our app for computers gets it straight from our server. It says who wrote and in which
			chat, never what they wrote.
		</li>
	</ul>
	<p>
		Only the people in a chat can read it. You join a chat with several people, or a group's chat,
		only if you say yes, and you can leave it. Whoever adds a friend to a chat with several people
		decides if they see its earlier messages, as far back as they can see themselves. A line in the
		chat tells everyone before the friend can join. Messages sent before {historyFrom} stay hidden from
		people added later. A chat of two never opens to anyone else. Someone in a chat with you can also
		ask you into a new chat with the same people. Someone who joins a group's chat sees its earlier messages.
		Everyone in a group's chat sees when someone joins or leaves it. A group's chat can have several channels:
		saying yes to the chat covers all of them, and any added later, and leaving it leaves them all. A
		message in a channel can have a thread of replies, which everyone in the chat can read. The replies
		stay if that message is deleted, and go with the channel. A group's owner can delete any message in
		its chat, add, rename and delete channels, and turn the chat off. Deleting a channel deletes its messages
		the same way as deleting your own, and a message someone reported stays with the report. You can block
		whoever wrote a message, and then you don't see what they write. While you write, the people who would
		get your message see that you are typing, not what. We don't keep that.
	</p>
	<p>
		The app gives nobody who runs it a way to open a chat. Admins and moderators read a message only
		when someone reports it, and can delete that message. If someone reports a chat's or a channel's
		name, they can read that name and remove it. Messages are encrypted on their way to and from our
		server and in its storage, but not end to end.
	</p>
	<p>
		"Download my data" on the <a href={resolve('/account')}>Account</a> page holds what you wrote, and
		when you were asked, joined or left. Deleting your account deletes everything you wrote, in every
		chat, and your chats with one friend.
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
