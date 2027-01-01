<!-- The Privacy policy's part on friends and Profiles: what they see of each other, and how it goes. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ProfileItems from './ProfileItems.svelte';
</script>

<PageSection title="Friends">
	<ul>
		<li>
			If you add friends, your account keeps a list of your friends, the friend requests you sent
			and received, and the accounts you blocked. A request that is not answered is removed after 30
			days, and one you decline is remembered for 30 days so that it stays declined.
		</li>
		<li>
			Someone who is your friend, or who you have a friend request with, can let an app read their
			friends and requests with an API key. The app gets your username, never your email address,
			when you were last on or which room you're in. We can't delete what an app has already copied.
		</li>
		<li>
			Other people see only your username and profile icon, the scripts you chose to show on your
			profile and how many games you've played; never your email address. Your friends also see the
			picture, laurel, tag-line and details in your Profile.
		</li>
		<ProfileItems />
		<li>
			Someone can find you only by typing your exact username, and you can turn that off on the
			<a href={resolve('/friends')}>Friends</a> page. There is no list or search of accounts.
		</li>
		<li>
			While you are signed in, a live room you open or join remembers which account is on your
			device, so others in that room can ask you as a friend from your profile. Only the room keeps
			it, and it is deleted with the room; other devices never see your account, only whether they
			can ask. Turning off finding you by username turns this off too.
		</li>
		<li>
			When a game in that room ends, your account remembers the other signed-in people who played it
			(their name in that game and how many games you played together), and theirs remember you, so
			you can ask each other from Recent players. Only the newest 50 are kept, and turning off
			finding you by username keeps you off other people's lists.
		</li>
		<li>
			A Storyteller can invite friends to their live room. The invite (who sent it, the room's code
			and the script's name) waits on the friend's account until they decline it or 12 hours pass.
			Each account can send a limited number of invites a day.
		</li>
		<li>
			If you turn on "Notify me of game invites" on Friends, your account keeps that device's push
			address (up to 5 devices) to send it your invites, until you turn it off. Signing out on that
			device stops its address working.
		</li>
		<li>
			Your friends see when you were last on (to the hour) and whether you're in a live game. While
			you're in one, the server notes the room for up to 12 hours, until you leave. If the
			Storyteller lets friends join without an invite, your friends also get a Join button for it.
			Turn off "Let friends see when I'm on" on Friends and they see none of this.
		</li>
		<li>
			A group keeps its name, its join code, who owns it, who is in it and who asked to join, until
			its owner deletes it or its last member leaves. An owner who leaves, or deletes their account,
			hands it to a member they chose or the one in it longest. Only the owner sees the members' and
			askers' usernames; others see how many members there are. Anyone with the group's join code
			can see its name, its rules, how many members it has and its owner's username before asking to
			join. Asking to join waits for the owner, who approves or declines it; cancelling or leaving
			removes it. When a Storyteller shows their live game in a group, the group keeps the room's
			code, the script's name and the Storyteller's username for up to 12 hours, and its members can
			see them and join the game.
		</li>
		<li>
			A group can have voice channels: calls its members can join outside a game. Everyone who
			joined the group's chat sees who is in one right now, even if you turned off "Let friends see
			when I'm on". We keep only the channels' names, not who was in one or when. Your voice, camera
			and shared screen travel as in a game's call (above), and can't be recorded or streamed there.
			You must be {AGES['channel-camera']} or over to turn on your camera or share your screen. If you
			blocked someone, or they blocked you, neither of you hears, sees or is shown the other there. The
			group's owner can mute you, turn off your camera or take you out of the call. When someone starts
			a game from a voice channel, everyone in the group's chat sees who started it and how many people
			are in its room, and can join it. The channel keeps that and the room's code until the room is empty,
			12 hours at most. If you blocked whoever started it, or they blocked you, you see none of it. The
			people who work on a Workshop item together can open a call the same way, seen and joined only by
			them. The item's author can do there what a group's owner can.
		</li>
		<li>
			A group can have Pro licenses to give its members. The group keeps who holds one, and its
			owner and our admins see that. It forgets when the license ends. Your account keeps the
			license you hold like other Pro an admin gave you.
		</li>
		<li>
			A group's polls: the question, its answers, who posted it, when it ends, and which answers you
			picked. Other members see how many picked each answer, not who. In a small group, the counts
			can still show who picked what. Who posted a poll, or the group's owner, can delete it at any
			time, and it is deleted 7 days after it ends. Leaving the group or deleting your account
			deletes your polls in it and what you picked. A poll someone reported stays with the report.
		</li>
		<li>
			A group keeps the rules its owner writes, and a listed public game keeps its host's rules with
			the listing, until they are changed or taken off. Anyone joining reads and accepts them first;
			the server checks that what they accepted is the current version and keeps no record of who
			accepted.
		</li>
		<li>
			If you turn on "Tell me when a game opens" in Game alerts, your account keeps the games,
			languages, days and times you pick, your time zone, when you were last told of a game, and
			that device's push address (up to 5 devices), until you turn it off. Nobody else sees them,
			the hosts included.
		</li>
		<li>
			If you turn on "Notify me of new games" on a group's page, the group keeps that choice and
			your account keeps that device's push address (up to 5 devices, apart from game invites) to
			tell you when a game is shown in the group, until you turn it off or leave. Only members who
			turned it on are sent anything.
		</li>
		<li>
			Blocking someone is not shown to them. So that deleting an account also clears blocks of it,
			we keep a hidden list with each account of who blocked it. It is used for nothing else, and
			Download my data leaves it out to protect the person who blocked. Requests are limited per
			account using Cloudflare's rate limiter.
		</li>
		<li>
			Deleting your account removes it from everyone's friends, requests, blocks and recent players,
			and the scripts you sent stop showing.
		</li>
	</ul>
</PageSection>
