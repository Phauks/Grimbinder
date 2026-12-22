<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	// Describes only what the app does today: update it in the same PR as any feature that sends
	// or stores something new. The sections on reasons, rights and where data goes are what GDPR
	// Article 13 asks a privacy notice to say (Trevor, 2026-12-22).
	import { resolve } from '$app/paths';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { PRIVACY_VERSION } from '#lib/features/account/account-protocol.ts';

	const updated = new Date(`${PRIVACY_VERSION}T00:00:00Z`).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
</script>

<svelte:head>
	<title>Privacy policy · {APP_NAME}</title>
</svelte:head>

<!-- One column across the page width, not a narrow reading strip (Trevor, 2026-10-16). -->
<Page title="Privacy policy">
	<!-- The date is the policy's version: changing it asks every account to accept again. -->
	{#snippet subtitle()}Last updated {updated}{/snippet}
	<PageSection title="Summary">
		<p>
			{APP_NAME} has no advertising and no tracking cookies, and follows no one across the web. Your games
			and settings stay on your device unless you sign in. Our server stores a custom script only when
			you share it, a live room's public table only while it is open (and the whole grimoire only while
			its view-only link is on or an admin watches), a short record of each game played in a live room
			with no names in it (below), a report only when you send one, and your account only if you sign
			in. Voice, video and room chat in online play are passed on, never recorded or stored. On test copies
			of the app, if you turn on transcription for your own voice, it is turned into text that only the
			people who heard you receive (below), and if you agree to be recorded, what you say is kept for
			30 days for the people who heard you (below). The app also counts games and errors without saying
			who or which device they came from (below).
		</p>
	</PageSection>
	<PageSection title="What stays on your device">
		<ul>
			<li>
				Your saved and ended games, player notes, scratch-pad drawings and grimoire backgrounds,
				including pictures you add (IndexedDB). A background picture also goes to a live room you
				share, below; all but the drawings also go to your account if you sign in.
			</li>
			<li>
				Your own picture for your seat, if you choose one, and the whole picture it was cut from so
				you can move it later (browser storage). A copy goes to each live room you join, below, and
				to your account if you sign in.
			</li>
			<li>
				Character art packs you add, with their pictures, and a picture you choose for the middle of
				QR codes. They also go to your account if you sign in, and the art pack you show goes to a
				live room you share, below.
			</li>
			<li>
				Sound packs you add or make, with their recordings (IndexedDB). They also go to your account
				if you sign in, and the ones your game uses go to a live room you share, below.
			</li>
			<li>Your 20 most recently loaded scripts (IndexedDB).</li>
			<li>
				While you are signed in, a copy of your account's scripts, Library folders, tags and names,
				character collections, characters, info tokens, saved games, game history, player notes,
				Profile and settings, and any changes still waiting to reach it, so they work offline
				(IndexedDB).
			</li>
			<li>
				Your settings and screen choices, such as theme, fonts, text size, language, column widths
				and how you last viewed the <a href={resolve('/character-analyzer')}>Character Analyzer</a> page;
				your Library tags and folders; a script you are building; the characters you make and one you
				are building; your custom info tokens; the player names you have used; and setup in progress (localStorage).
			</li>
			<li>
				A log of up to 20 recent problems the app ran into: the error, where in the app and on which
				page it happened, and when. It never contains your games. You can view or clear it from
				Diagnostics, Problems (localStorage).
			</li>
			<li>
				For each script you shared with a code, a random key kept for deleting it (localStorage).
			</li>
			<li>
				For a live room, its code, your device's key for it and the name you joined with
				(localStorage).
			</li>
			<li>
				For a game recap you shared, or a game result your room shared, its link and the key to
				delete it (localStorage).
			</li>
			<li>Copies of script lists you have browsed.</li>
			<li>A copy of the app itself, so it works offline, plus images from homebrew scripts.</li>
		</ul>
		<p>
			None of this is sent to us, apart from the counts of games and errors (below), a script you
			share, a game recap you share, a live room's public table (and the grimoire, while its
			view-only link is on), a report you send, and your scripts, characters, games, history, notes
			and Profile if you sign in (below). When the app opens it asks your browser to keep this data
			rather than clear it to free up space; Settings, Data shows the answer. Clearing this site's
			data in your browser deletes it all. Settings, Data lets you clear parts of it, and Reset
			settings resets your settings.
		</p>
	</PageSection>
	<PageSection title="Shared scripts">
		<p>
			When you tap Share or QR code for a custom script, the app uploads that script to our server
			and stores it under a random six-digit code, such as 482 913. Nothing is uploaded just by
			opening a page. Official editions and BotC Scripts scripts are never uploaded: their link only
			names the edition or the script's public number.
		</p>
		<ul>
			<li>No name, account or IP address is stored with the script.</li>
			<li>
				Anyone who has or guesses the code can open the script, so don't treat a shared script as
				private.
			</li>
			<li>It is deleted automatically 30 days after it was last opened.</li>
			<li>
				To stop people guessing codes, our server limits how many codes one IP address can look up
				or create each minute, using Cloudflare's rate limiter. We do not store the address.
			</li>
			<li>
				The code appears in our request logs as part of the address the app asks our server for; the
				script itself never does.
			</li>
			<li>
				If a code can't be made, for example while you are offline, the app shares a longer link
				that carries the whole script in the part of the address browsers never send to a server.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Shared game recaps">
		<p>
			When a game has ended and the Storyteller taps Share in Export game, the app uploads a recap
			of that game to our server and stores it under a long random code in its link. Nothing else
			about the game is uploaded unless the Storyteller shares it, apart from the game result below.
		</p>
		<p>
			When a game played in a live room ends, the Storyteller's app also uploads its game result the
			same way, so players can share it from Game over: the script's name, who won and each seat's
			characters and whether they died. It holds no names at all, not the players' and not the
			Storyteller's. It is kept and deleted like a recap.
		</p>
		<ul>
			<li>
				The recap holds the script's name, the result, each seat's player name, characters and
				whether they died, and, as the Storyteller chooses, the history log, a picture of the
				grimoire and the Storyteller's notes. Notes are left out unless the Storyteller turns them
				on.
			</li>
			<li>No account or IP address is stored with the recap.</li>
			<li>
				Anyone who has the link or scans its QR code can open the recap, so don't share one you want
				kept private.
			</li>
			<li>
				It is deleted automatically 30 days after it was last opened, or straight away when the
				Storyteller taps Stop sharing.
			</li>
			<li>
				Our server limits how many recaps one IP address can open or share each minute, using
				Cloudflare's rate limiter. We do not store the address.
			</li>
			<li>
				The code appears in our request logs as part of the address the app asks our server for; the
				recap itself never does.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Live rooms (Share)">
		<p>
			When the Storyteller opens Share, the app opens a room on our server under a six-digit code.
			The room holds what everyone at the table can already see: each seat's number and player name,
			who looks dead, today's nominations and executions, and the script. It never holds characters,
			reminders, notes or anything else in the grimoire, unless the Storyteller turns on its
			view-only grimoire link or one of the site's admins watches (below).
		</p>
		<p>
			The room also holds the board's background, so every phone and table display shows the same
			one. When that background is a picture the Storyteller added, their device uploads a copy of
			it to the room. The room keeps at most eight pictures, which anyone with the room code and the
			picture's long name can load, and deletes them with the room.
		</p>
		<p>
			When the Storyteller shows a character art pack, their device uploads a copy of it to the
			room, so each phone there can choose to show it. The room keeps one pack, which anyone with
			the room code and the pack's long name can load, and deletes it with the room.
		</p>
		<p>
			When the Storyteller's game uses sound packs, their device uploads a copy of each to the room,
			so phones and table displays there can play them. The room keeps at most four, which anyone
			with the room code and a pack's long name can load, and deletes them with the room.
		</p>
		<p>
			A player who chooses their own picture for their seat uploads a copy, shrunk to 256 pixels, to
			each room they join, one per phone; choosing another replaces it. Anyone with the room code
			and its long name can load it, and the room deletes it with the room. Other players can report
			it to the Storyteller: the room keeps who reported which picture until the next game, and
			never tells the Storyteller or anyone else who it was. If the Storyteller removes it, the room
			deletes the copy at once.
		</p>
		<p>
			The view-only link lets spectators watch the whole grimoire live: the game and its history,
			and where the Storyteller's device draws the seats and reminders. While it is on, the room
			holds a copy of all of it. Turning the link off deletes that copy and stops the link, and so
			does closing the room. The link's key is in the part of the address after #, which browsers
			never send to our server.
		</p>
		<p>
			The site's admins can watch any open room, view-only, to look after the service. They see what
			the room holds, and while they do, everyone's board says that an admin is watching. While an
			admin watches, the Storyteller's device sends the room the whole grimoire, and it is deleted
			when they stop.
		</p>
		<p>
			So the site's admins can see how the app is used, each live room adds a short record to a game
			history when it opens and when each of its games finishes: the room's code, when the game
			started and finished, the script's name, how many seats the table had, the most phones in the
			room at once, and, if the Storyteller ended the game, which team won and how. It holds no
			names, characters, notes, accounts or anything else from the grimoire, and stays for two
			years, after the room itself is deleted. Only the site's admins can read it.
		</p>
		<p>
			A player who turns on Alert while locked or closed (Settings, Sound) gives each room they are
			in their phone's push address, which their browser makes: an address at Google, Apple, Mozilla
			or Microsoft, depending on the browser. When the Storyteller calls Back to town, the room
			sends that address a message, encrypted so only the phone can read it, and the phone shows it.
			The push service sees only that a message was sent. Turning the alert off stops the address
			working, and the room deletes it with the room.
		</p>
		<ul>
			<li>Phones join with a name, and only the Storyteller sees it until they seat that phone.</li>
			<li>
				The room keeps the country it was opened from, which Cloudflare estimates from the
				Storyteller's IP address. Nobody sees it unless the game is listed in Public games (below).
			</li>
			<li>Each device proves who it is with a random key, which the room keeps only as a hash.</li>
			<li>A room is deleted when the Storyteller closes it, or 24 hours after it was last used.</li>
			<li>The room code appears in our request logs; the room's contents don't.</li>
			<li>
				Our server limits how many rooms one IP address can open or join each minute, using
				Cloudflare's rate limiter. We do not store the address.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Voice, video and room chat (online play)">
		<p>
			Online play is off until the Storyteller turns it on for their live room. Then you choose
			whether to join the call with your microphone, with your camera too, or to listen only. You
			can turn your microphone or camera off at any time.
		</p>
		<p>
			Your microphone and camera go from your device to Cloudflare's Realtime service, which passes
			them on, encrypted on the way, to the devices the room allows: the people in the same room as
			you, or in the Storyteller's call. The room decides this, not the other phones. We do not
			record voice or video, store it, or ask Cloudflare to. Cloudflare sees each device's IP
			address to connect the call (<a
				href="https://www.cloudflare.com/privacypolicy/"
				target="_blank"
				rel="noreferrer">Cloudflare's privacy policy</a
			>). When a network blocks a direct connection, the call goes through Cloudflare's relay (TURN)
			instead, using a password the room makes for your device that stops working after six hours.
		</p>
		<p>
			Room chat goes through the room to the same people who would hear you speak at that moment.
			Our server passes each message on and keeps none of them. Your device keeps the messages only
			while you stay where they were said, and forgets them when you move to another room, join or
			leave the Storyteller's call, or close the app.
		</p>
		<ul>
			<li>
				While online play is on, the room holds who is in which room, who the Storyteller is talking
				with, the rooms' names and settings, and a list of who went where by day, which only the
				Storyteller sees. Turning online play off deletes all of it, and so does closing the room.
			</li>
			<li>
				It also holds whom the Storyteller muted, whose camera they turned off and who they took out
				of the call, and any camera reports: whose camera, and which members reported it, so each
				counts once. The Storyteller sees only how many reported a camera, never who. Turning online
				play off deletes these too.
			</li>
			<li>
				Our server limits how fast one person can send chat messages; it keeps the recent times in
				memory only.
			</li>
		</ul>
		<p>
			Transcription is a test, offered only on test copies of the app and not on this site. It is
			off until the Storyteller turns it on, and even then your voice is transcribed only if you
			turn on Transcribe my voice yourself. While it is on, Cloudflare's Realtime service also sends
			your microphone to our server, which leaves out the silence and sends each thing you say to
			Cloudflare Workers AI to be turned into text (OpenAI's Whisper and Deepgram's Nova-3, both run
			by Cloudflare). Workers AI keeps neither the audio nor the text once it answers, and does not
			train on them (<a
				href="https://developers.cloudflare.com/workers-ai/platform/data-usage/"
				target="_blank"
				rel="noreferrer">Workers AI data usage</a
			>). Each line of text goes only to you and the people who heard you say it, and only if they
			heard all of it. Our server keeps no audio and no text. Your device keeps the lines until you
			close the app, unless the Storyteller turns on Keep transcripts after the game: then each
			device keeps the lines it heard, in that browser only, for its 20 most recent games, until the
			Storyteller turns it off again or you clear the site's data. Everyone sees which it is before
			turning on Transcribe my voice.
		</p>
		<p>
			Recording is also offered only on test copies of the app. It is off until the Storyteller
			turns it on, everyone in the call sees that it is on, and your voice is recorded only if you
			turn on Record my voice yourself. While it is on, your microphone reaches our server the same
			way, and each thing you say is stored as a sound file in Cloudflare R2 storage, with who heard
			it live. You can play back only what you heard live, and only from the device you were in the
			call on, which keeps a key for it. You can delete everything you said from a recording at any
			time, and every recording is deleted 30 days after it was made. The Storyteller can add the
			game's timeline to their recording, which only they can read.
		</p>
	</PageSection>
	<PageSection title="Accounts (optional)">
		<p>
			Signing in is optional. Without an account you can still run games and join a room by its
			code; public games, friends, groups and publishing need one. When you sign in, we store, in
			Cloudflare Durable Object storage (pictures and sounds in Cloudflare R2, under your account):
		</p>
		<ul>
			<li>Your email address.</li>
			<li>
				Which version of this policy you accepted, and when. Accepting it also says you are 13 or
				over.
			</li>
			<li>
				When you said you are 18 or over, if you did. The app asks once, before your first public
				game.
			</li>
			<li>
				Your sign-in sessions: a random token, stored only as a hash, with a short device
				description such as "Chrome on Android", the rough place it was last used from (the city and
				country Cloudflare estimates from your IP address; the address itself is not kept), and when
				the session was created and last used. A session ends when you sign out, or after 180 days
				unused. "Keep me signed in" keeps you signed in on that device; without it, the session ends
				when the browser closes, or after 12 hours unused.
			</li>
			<li>
				Your password, only if you choose to set one (passwords are optional; a sign-in code always
				works). It is stored only as a salted PBKDF2-SHA256 hash, never as the password itself.
				After 10 wrong passwords for one address in an hour, that address has to wait or use a code.
			</li>
			<li>
				Your profile icon, if you choose one: only the id of an official character (such as "imp"),
				never an image.
			</li>
			<li>
				Your scripts: every script you add while signed in, and, if you choose to when you first
				sign in on a device, the scripts already in its Recent list. Every device you sign in on
				keeps them in step; you can remove them on the Account page, or stop a device syncing them
				in Settings, Data.
			</li>
			<li>
				Your Library's folders, tags and the names you give items there, and your character
				collections, including the first time you sign in on a device. Every device you sign in on
				keeps them in step; you can stop a device syncing either in Settings, Data.
			</li>
			<li>
				Players' feedback on games you told: when a player sends a rating, accolades or a comment
				after a game in a live room, the room keeps a copy on the account of each signed-in
				Storyteller of that game. It holds the player's name and seat only if they turned Anonymous
				off, never their account. Deleting the game on a device removes it from your account; you
				can stop a device syncing it in Settings, Data.
			</li>
			<li>
				The games you save on a device you sign in on, being played or ended: the whole game and its
				history, with the names you gave the players, your notes in it, how it ended, and the link
				and delete key of a recap or result you shared. Also your campaigns, and the records of
				games played without a board. Only you can open them. Every device you sign in on keeps them
				in step; the first time, you choose whether the games already there are added. Deleting a
				game removes it from your account; you can stop a device syncing them in Settings, Data.
			</li>
			<li>
				The rest of your Library: the characters, info tokens and rooms you make, the info token
				sets, achievements, backgrounds, laurels and connectors you add, and which of these came
				from the Workshop.
			</li>
			<li>
				Your pictures and sounds, up to 100 MB: the art packs and sound packs you add, the
				backgrounds you choose for a game or every game, your own picture for your seat with the
				whole picture it was cut from, and your QR code picture. Only you can open them, but for the
				copies a live room gets, as above.
			</li>
			<li>
				The notes you write as a player, one set for each script, with whatever you write in them,
				such as other players' names. Only you can open them.
			</li>
			<li>
				Your Profile and choices about you: your tag-line, details and what else you say about
				yourself there, your character token, laurel and the achievements you show, your print and
				sheet settings, language, starred games, and whether the Storyteller's sounds play on your
				devices.
			</li>
			<li>
				You can stop a device syncing any of these in Settings, Data, and deleting one on a device
				removes it from your account.
			</li>
			<li>
				Script ratings are public: when players rate a game told by a signed-in Storyteller, the
				ratings and accolade counts of players in a seat are added to that script's rating, which
				anyone can see in the script's details. Only the numbers are kept, under a code made from
				the script's name and author; never a comment, a name or an account.
			</li>
			<li>
				What you publish in the Workshop is public: the game, game mode, special rule, script or
				character, its name, description, tags and notes, each version you publish, its download and
				favourite counts, and your username as its author. Anyone can find it in Search and download
				it. Your favourites are kept on your account and only their count is shown. Taking an item
				down, or deleting your account, removes it and every version of it from the Workshop
				straight away, and its files within 30 days.
			</li>
			<li>
				Your settings: theme, fonts, icons, board, token, Storyteller and sound settings, from the
				first device you sign in on. Sizes, such as text and token sizes, stay on each device. You
				can stop a device syncing them in Settings, Data.
			</li>
			<li>
				API keys you make, which let another app use your account: each key's name, what it may do,
				any Workshop items and network addresses you limit it to, when it was made, starts and ends,
				and when it was last used. The key itself is stored only as a hash. Revoking a key deletes
				it.
			</li>
		</ul>
		<p>
			Your browser keeps the session in a cookie that is sent only to our server and read only when
			you sign in or use your account; it is not used for tracking. Sign-in codes are kept as hashes
			and expire after 10 minutes, and one email address can be sent at most 5 codes an hour.
			Sign-in requests are limited per network address using Cloudflare's rate limiter; we do not
			store the address. The <a href={resolve('/account')}>Account</a> page lets you download a copy of
			everything your account holds, or delete the account. Deleting it also removes your friends, group
			memberships, scheduled games, Workshop items and the reports you sent. All of it is gone from the
			app immediately and from our copies within 30 days (below). A report about a Workshop item or harmful
			content stays until we have dealt with it, with nothing left in it that says who sent it.
		</p>
		<p>
			An account nobody has used for two years is deleted, with everything in it. We email you 30
			days before, and signing in once keeps it. An account with items in the Workshop stays,
			because other people use them.
		</p>
		<p>
			To look after the service, the site's admins can see a list of every account. For each one
			they see its email address, username, whether it has a password, how many devices are signed
			in and when it was made and last used, never its scripts or games. They can sign it out of
			every device, remove a username that breaks the rules, or delete the account when you ask them
			to.
		</p>
		<p>
			When you sign in, we email a one-time sign-in code and link to the address you entered, sent
			from {BRAND.signInEmail} through Cloudflare Email Service. We also email you when your account's
			address changes, and before we delete an account nobody uses. Nothing else is emailed.
		</p>
	</PageSection>
	<PageSection title="Age">
		<p>
			Accounts are for people 13 or over. Public games, live or scheduled, are played with people
			you may not know, so listing or joining one is for people 18 or over. We take your word for
			both and ask for no proof. If we learn that a child under 13 made an account, we delete it; if
			you know of one, tell us through Submit feedback.
		</p>
	</PageSection>
	<PageSection title="Public and scheduled games">
		<ul>
			<li>
				A Storyteller can list their live room in Public games. Anyone can then see, without an
				account, what the Storyteller wrote (its name, description, tags, language and rules), their
				username, the script's name, how far the game is, each seat's player name, and the country
				the room was opened from, which Cloudflare estimates from the Storyteller's IP address. Only
				signed-in people who said they are 18 or over can join. Taking the game off the list, or
				closing the room, removes all of it.
			</li>
			<li>
				A scheduled game keeps what the person who posted it wrote (its name, description, place,
				date and time, seats and games), who posted it, who hosts it, who is going, and when each of
				them last had its page open. Anyone with its link can see the game and the usernames and
				profile icons of the people going, so don't write a home address in one you share widely. It
				also shows in the groups the poster picks, and to anyone if they make it public.
			</li>
			<li>
				The room's code goes only to the people going. A scheduled game is deleted six hours after
				it starts, or when its poster cancels it. One that repeats moves to its next date and
				forgets everyone going but its host.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Friends">
		<ul>
			<li>
				If you add friends, your account keeps a list of your friends, the friend requests you sent
				and received, and the accounts you blocked. A request that is not answered is removed after
				30 days.
			</li>
			<li>
				Other people see only your username and profile icon, the scripts you chose to show on your
				profile and how many games you've played; never your email address.
			</li>
			<li>
				Your profile page shows your username, profile icon, the scripts you chose to show on it and
				how many games you've finished in a live room with someone else signed in, to anyone with
				its link, even without an account, whether or not people can find you by username. A script
				you send a friend is kept on their account until they dismiss it; only the newest 50 are
				kept.
			</li>
			<li>
				Someone can find you only by typing your exact username, and you can turn that off on the
				<a href={resolve('/friends')}>Friends</a> page. There is no list or search of accounts.
			</li>
			<li>
				While you are signed in, a live room you open or join remembers which account is on your
				device, so others in that room can ask you as a friend from your profile. Only the room
				keeps it, and it is deleted with the room; other phones never see your account, only whether
				they can ask. Turning off finding you by username turns this off too.
			</li>
			<li>
				When a game in that room ends, your account remembers the other signed-in people who played
				it (their name in that game and how many games you played together), and theirs remember
				you, so you can ask each other from Recent players. Only the newest 50 are kept, and turning
				off finding you by username keeps you off other people's lists.
			</li>
			<li>
				A Storyteller can invite friends to their live room. The invite (who sent it, the room's
				code and the script's name) waits on the friend's account until they decline it or 12 hours
				pass. Each account can send a limited number of invites a day.
			</li>
			<li>
				If you turn on "Notify me of game invites" on Friends, your account keeps that device's push
				address (up to 5 devices) to send it your invites, until you turn it off. Signing out on
				that device stops its address working.
			</li>
			<li>
				Your friends see when you were last on (to the hour) and whether you're in a live game.
				While you're in one, the server notes the room for up to 12 hours, until you leave. If the
				Storyteller lets friends join without an invite, your friends also get a Join button for it.
				Turn off "Let friends see when I'm on" on Friends and they see none of this.
			</li>
			<li>
				A group keeps its name, its join code, who started it, who is in it and who asked to join,
				until its starter deletes it. Only the starter sees the members' and askers' usernames;
				others see how many members there are. Asking to join waits for the starter, who approves or
				declines it; cancelling or leaving removes it. When a Storyteller shows their live game in a
				group, the group keeps the room's code, the script's name and the Storyteller's username for
				up to 12 hours, and its members can see them and join the game.
			</li>
			<li>
				A group keeps the rules its starter writes, and a listed public game keeps its host's rules
				with the listing, until they are changed or taken off. Anyone joining reads and accepts them
				first; the server checks that what they accepted is the current version and keeps no record
				of who accepted.
			</li>
			<li>
				If you turn on "Notify me of new games" on a group's page, the group keeps that choice and
				your account keeps that device's push address (up to 5 devices, apart from game invites) to
				tell you when a game is shown in the group, until you turn it off or leave. Only members who
				turned it on are sent anything.
			</li>
			<li>
				Blocking someone is not shown to them. Requests are limited per account using Cloudflare's
				rate limiter.
			</li>
			<li>
				Deleting your account removes it from everyone's friends, requests, blocks and recent
				players, and the scripts you sent stop showing.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Reports">
		<p>
			"Submit feedback", "Report a problem" and the problem log open a report form in the app.
			Nothing is sent until you tap Send. A report holds:
		</p>
		<ul>
			<li>
				What you write: the kind of report, a title, a description and, if you add one, a way to
				contact you.
			</li>
			<li>
				The page you were on, the app version and your browser's description, listed under "Sent
				with it" before you send.
			</li>
			<li>
				A problem's details, or from the Diagnostics page its summary of this device and the app,
				only if you leave them in.
			</li>
			<li>
				When you send it from a script, the grimoire or the player view, that script, only if you
				leave it in.
			</li>
			<li>
				When you send it from a game you run, that game, only if you turn on "Include this game":
				its whole history, its players' names and characters, your notes, and where the board draws
				its seats and reminders, so the maintainer can open it and step through what happened. Only
				the maintainer can open it, and you too if you sent it signed in.
			</li>
			<li>
				When you report a chat message, its words and who sent it, and the room's code, only if you
				leave them in.
			</li>
			<li>
				Otherwise a report never holds player names, notes, games or room codes, and web addresses
				are shortened.
			</li>
		</ul>
		<p>
			Reports are stored on our server (Cloudflare Durable Object storage) for the app's maintainer
			to read. If you send one while signed in, other signed-in people can see its title and
			description with your username on the Reports page, so leave out anything private. Reports of
			harmful or private content and of Workshop items are the exception: only the admins and you
			can read them. Your IP address is used to limit how many reports can be sent each minute and
			is not stored with the report. A report is deleted a year after we close it, or sooner when
			storage fills.
		</p>
	</PageSection>
	<PageSection title="Counts of games and errors">
		<p>
			So we can tell when a new version of the app breaks, the app tells our server when it starts a
			game, when it joins a live room and when it runs into an error. Each one only adds to a number
			for that day.
		</p>
		<ul>
			<li>
				A count holds the app's version. An error's also holds its type (such as TypeError), the
				part of the app, the line of our code it came from and whether the app dealt with it.
			</li>
			<li>
				It never holds the error's message, anything you typed, the page you were on, anything about
				your games, your account, a cookie or anything that tells your device from another.
			</li>
			<li>
				We use your IP address only to limit how many counts it can send each minute, and do not
				store it with them.
			</li>
			<li>Nothing is counted while you are offline, and nothing is kept to send later.</li>
			<li>You can turn this off in Settings, Data.</li>
			<li>Only the site's admins see the numbers, and each day's are deleted after 90 days.</li>
		</ul>
	</PageSection>
	<PageSection title="Copies of our server's data">
		<p>
			So we can put things right after a fault or an accidental delete, our server copies its
			accounts, the Workshop, reports and the game history every night, and before anything is put
			back. The copies are kept in Cloudflare R2 storage and each is deleted within 30 days.
		</p>
		<ul>
			<li>
				An account's copy holds its email address, username, icon, accepted policy version and
				synced data, but not its pictures and sounds. It never holds passwords, sign-in sessions,
				API keys, friends or groups.
			</li>
			<li>
				When you delete something, or your whole account, or we delete it because its time is up, it
				leaves the app straight away and leaves the copies within 30 days. We put a deleted account
				back only if its owner asks us to, and a report put back after its sender's account was
				deleted comes back without their account or contact details.
			</li>
			<li>
				Only the site's admins can use the copies. They see email addresses, the names of Workshop
				items and the titles of reports in them, never your scripts or games.
			</li>
			<li>
				Cloudflare also keeps up to 30 days of history of the storage our server runs on, so that a
				fault can be undone.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Hosting">
		<p>
			The app is served by Cloudflare. Like any website, each request your browser makes reaches
			Cloudflare's servers with your IP address, browser details and the page address. We keep
			Cloudflare's request logs, including the full address of each request to our server, to find
			and fix errors. Cloudflare deletes them after 7 days, and we do not use them to identify or
			follow anyone. See
			<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener"
				>Cloudflare's privacy policy</a
			>.
		</p>
	</PageSection>
	<PageSection title="Other sites the app contacts">
		<ul>
			<li>
				<strong>BotC Scripts.</strong> When you search or browse botcscripts.com, or load a script from
				it, the app sends your search words and filters (such as characters, author or edition) or the
				script's public number to our server, which asks botcscripts.com and keeps the answer for a few
				minutes. These appear in our request logs, but never anything about your games. botcscripts.com
				sees our server, not you.
			</li>
			<li>
				<strong>Other script and character lists.</strong> For the Official custom scripts, the Carousel
				Script Collection, the BotC Homebrew Wiki and Bloodstar Clocktica, our server reads bloodontheclocktower.com,
				the collection's Google Doc and the files it links on Google Drive, botchomebrew.wiki and bloodstar.clocktica.com,
				and keeps the answers for up to a day. Bloodstar links you paste are read the same way. Those
				sites see our server, not you, and nothing about you is sent.
			</li>
			<li>
				<strong>A link you load a script from.</strong> "Load from a link" downloads the script straight
				from the site you name (without cookies), so that site sees your request like any page visit (BotC
				Scripts and Bloodstar links go through our server instead, as above). Pasted and uploaded scripts
				never leave your device unless you share them.
			</li>
			<li>
				<strong>Homebrew images and script logos.</strong> A homebrew script's character images, and a
				script's logo or background, load from the sites the script names (logos without telling that
				site which page asked), which see your request like any page visit. The three base editions' logos
				come with the app.
			</li>
			<li>
				<strong>GitHub.</strong> If the app fails to start, its error screen links to GitHub's list of
				issue forms on github.com instead of the report form. Nothing is sent until you submit a form
				there, under your GitHub account.
			</li>
			<li>
				<strong>GitHub's public API.</strong> When an update is ready, the update card may ask api.github.com
				which changes it brings, sending only the two version numbers (commit ids). It sends no game data,
				settings or account details.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Why we may use your data">
		<p>UK and EU law asks us to name a lawful reason for each use of personal data. Ours are:</p>
		<ul>
			<li>
				<strong>To give you what you asked for</strong> (a contract with you): your account and what it
				syncs, live rooms, calls and chat, friends, groups, scheduled and public games, and what you publish
				or share.
			</li>
			<li>
				<strong>Because you agreed</strong> (consent): your microphone and camera, notifications, transcription
				and recording. You can turn each off at any time, which doesn't change what was done before.
			</li>
			<li>
				<strong>To keep the app working and safe</strong> (our legitimate interests): request logs, limits
				on how often something can be done, the list of accounts, the game history, reports, the counts
				of games and errors, the copies of our server's data, and admins watching a room to look after
				the service.
			</li>
		</ul>
		<p>
			You don't have to give us any of it. Without an email address we can't make you an account,
			and without a microphone or camera you can still listen and chat. We never sell your data, use
			it for advertising, or let a computer alone make decisions about you that matter.
		</p>
	</PageSection>
	<PageSection title="Who else handles it, and where">
		<p>
			Cloudflare, a company in the United States, runs our servers, storage, email and calls, and
			handles the data for us under its
			<a href="https://www.cloudflare.com/cloudflare-customer-dpa/" target="_blank" rel="noopener"
				>data processing agreement</a
			>. It has data centres around the world, so your data may be kept or handled outside your
			country, including in the United States. For people in the EU and the UK, that agreement
			covers those moves with the EU-US Data Privacy Framework, its UK extension and the EU's
			standard contract terms. Apart from what you share or publish yourself, and the other services
			named on this page, we give your data to nobody else unless the law makes us.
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
			These rights are yours even if you never used the app, for example when a Storyteller typed
			your name for a seat. We can't search games people keep on their devices or accounts, so ask
			the Storyteller first; if that doesn't settle it, ask us.
		</p>
		<p>
			The Account page does much of this straight away. For the rest, or to complain about how we
			handled your data, use Submit feedback and leave a way to reach you. We answer within one
			month. If you aren't happy with the answer, you can complain to your country's data protection
			authority: in the UK, the <a
				href="https://ico.org.uk/make-a-complaint/"
				target="_blank"
				rel="noopener">Information Commissioner's Office</a
			>; in the EU,
			<a
				href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en"
				target="_blank"
				rel="noopener">the authority where you live</a
			>.
		</p>
	</PageSection>
	<PageSection title="Changes">
		<p>
			We will update this page before the app starts sending or storing anything new. Questions can
			be asked through Submit feedback.
		</p>
	</PageSection>
</Page>

<style>
	p,
	ul {
		margin: 0;
	}
	li + li {
		margin-top: var(--space-2);
	}
</style>
