<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	// Describes only what the app does today: update it in the same PR as any feature that sends
	// or stores something new. What GDPR Article 13 asks a privacy
	// notice to say is in RightsSection (Trevor, 2026-12-22).
	import { resolve } from '$app/paths';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageDate from '#lib/ui/layout/PageDate.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { lastUpdated } from '#lib/features/account/policy-dates.ts';
	import PicturesSection from './PicturesSection.svelte';
	import ReportsSection from './ReportsSection.svelte';
	import SupportEmail from '#lib/features/about/SupportEmail.svelte';
	import AccountsSection from './AccountsSection.svelte';
	import ForumSection from './ForumSection.svelte';
	import MessagesSection from './MessagesSection.svelte';
	import OtherSitesSection from './OtherSitesSection.svelte';
	import ProfileItems from './ProfileItems.svelte';
	import PublicGamesSection from './PublicGamesSection.svelte';
	import RightsSection from './RightsSection.svelte';
	import RoomNotifications from './RoomNotifications.svelte';
	import RulingsSection from './RulingsSection.svelte';
	import SlowGamesSection from './SlowGamesSection.svelte';
</script>

<!-- One column across the page width, not a narrow reading strip (Trevor, 2026-10-16). -->
<Page legal>
	<PageSection title="Summary">
		<p>
			{APP_NAME} has no advertising and no tracking cookies, and follows no one across the web. Your games
			and settings stay on your device unless you sign in. Our server stores a custom script only when
			you share it, a live room's public table only while it is open (and the whole grimoire only while
			its view-only link is on, an admin watches, someone else may have to run the game, or other Storytellers
			run the game too), a short record of each game played in a live room with no names in it (below),
			a report only when you send one, and your account only if you sign in, with the messages you write
			to friends and groups, the questions you ask about rulings and what you write in the forum. Voice
			and video in online play are passed on, and not stored, unless you agree to be recorded (below).
			Room chat is passed on too, and only what is written to everyone in Town is kept, until the game
			ends, for people who lost their connection (below). A slow game, played by text over days, keeps
			its chat until a week after the game (below). Your voice or camera goes on a live stream of a game
			only if you turn that on yourself (below). If you turn on Caption my voice, the devices of people
			who hear you can write what you say as text, and neither the sound nor the text goes to our server
			for it (below). If you turn on Record my voice or Record my camera in a game, what is recorded of
			you is kept for 30 days (below). The app also counts games, errors and how often a survey was shown,
			without saying who or which device they came from (below).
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
			<li>
				Nomination clocks you add or make, with their pictures and sounds (IndexedDB). They also go
				to your account if you sign in, and the one your board shows goes to a live room you share,
				below.
			</li>
			<li>Your 20 most recently loaded scripts (IndexedDB).</li>
			<li>
				Which folder you chose for Tabletop Simulator, if your browser can remember it, until you
				press Forget (IndexedDB).
			</li>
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
				are building; your custom info tokens; the player names you have used; feedback you started and
				haven't sent, with any contact you typed; forum posts and replies you started and haven't sent;
				the last 300 forum posts you opened and how many replies each had; and setup in progress (localStorage).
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
				Up to 200 finished games you joined as a player: who won, your character and team, the other
				players' names and, once the grimoire is shared, their teams, and what achievements ask
				about, which also go to your account if you sign in (localStorage), and the game's history,
				and its grimoire if the Storyteller shared it, which stay on this device (IndexedDB). You
				can delete each one in <a href={resolve('/history')}>History</a>.
			</li>
			<li>
				For a live room, its code, your device's key for it, the name you joined with, and what's
				needed to move between our app and your browser (localStorage).
			</li>
			<li>
				The last room where you agreed to a call on someone's computer, and whose it was
				(localStorage).
			</li>
			<li>
				If you offered your computer for a call, the room and a key for the program there
				(localStorage).
			</li>
			<li>
				For a recorded game you were in, a key for playing back what you heard, for 30 days
				(localStorage).
			</li>
			<li>
				For a game recap you shared, or a game result your room shared, its link and the key to
				delete it (localStorage).
			</li>
			<li>
				For our short surveys: which ones you saw and what you answered, when you last opened the
				app, and when you last did each of nine things and how often, such as finishing a game,
				leaving one early or publishing an item. Your device uses it to work out which survey to
				show (localStorage).
			</li>
			<li>Copies of script lists you have browsed.</li>
			<li>A copy of the app itself, so it works offline, plus images from homebrew scripts.</li>
		</ul>
		<p>
			None of this is sent to us, apart from the counts of games and errors (below), a script you
			share, a game recap you share, a live room's public table (and the grimoire, while its
			view-only link is on, while someone else may have to run the game, or while other Storytellers
			run the game too), a report you send, what you answer in a survey (below), and your scripts,
			characters, games, history, notes and Profile if you sign in (below). When the app opens it
			asks your browser to keep this data rather than clear it to free up space; Settings, Data
			shows the answer. Clearing this site's data in your browser deletes it all. Settings, Data
			lets you clear parts of it, and Reset settings resets your settings.
		</p>
	</PageSection>
	<PageSection title="Shared scripts">
		<p>
			When you choose Share or QR code for a custom script, the app uploads that script to our
			server and stores it under a random six-digit code, such as 482 913. Nothing is uploaded just
			by opening a page. Official editions and BotC Scripts scripts are never uploaded: their link
			only names the edition or the script's public number.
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
			When a game has ended and the Storyteller chooses Share in Export game, the app uploads a
			recap of that game to our server and stores it under a long random code in its link. Nothing
			else about the game is uploaded unless the Storyteller shares it, apart from the game result
			below.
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
				Storyteller chooses Stop sharing.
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
			view-only grimoire link, someone else may have to run the game, other Storytellers run the
			game too, or one of the site's admins watches (below).
		</p>
		<p>
			The room also holds the board's background, so every device and table display shows the same
			one. When that background is a picture the Storyteller added, their device uploads a copy of
			it to the room. The room keeps at most eight pictures, which anyone with the room code and the
			picture's long name can load, and deletes them with the room.
		</p>
		<p>
			When the Storyteller shows a character art pack, their device uploads a copy of it to the
			room, so each device there can choose to show it. The room keeps one pack, which anyone with
			the room code and the pack's long name can load, and deletes it with the room.
		</p>
		<p>
			When the Storyteller's game uses sound packs, their device uploads a copy of each to the room,
			so devices and table displays there can play them. The room keeps at most four, which anyone
			with the room code and a pack's long name can load, and deletes them with the room.
		</p>
		<p>
			When the Storyteller's board shows a nomination clock of theirs, their device uploads a copy
			of it to the room, so every device and table display shows the same one. The room keeps one,
			which anyone with the room code and the clock's long name can load, and deletes it with the
			room.
		</p>
		<p>
			When a table is out in the room, our server keeps its pieces, what people wrote on them, the
			cards in each person's hand and the last 40 things people did, with their names, so everyone
			sees the same table and can undo. Other people see how many cards you hold, not which ones,
			unless a card lay face up when you took it. If the host switches on an imported table's own
			scripts, the host's device is sent every hidden card, the ones in your hand, in a deck and
			face down on the table, until they are switched off or the table is put away. They can't start
			while someone who holds cards is away. The host could look at them there with a browser's
			tools. Everyone at the table is told, and the top of the table says so for as long as they
			run. All of it is deleted when the table is put away, and with the room.
		</p>
		<p>
			A player's device, and the Storyteller's, also sends the room what they wrote about themselves
			in their Profile, if anything: their pronouns, tag-line, details and the achievements they
			show. Everyone in the room can open it from their seat, and it is deleted with the room. A
			colour they picked for their name goes to the room too, so others see the name in it.
		</p>
		<p>
			A player who chooses their own picture for their seat uploads a copy, shrunk to 256 pixels, to
			each room they join, one per device; choosing another replaces it. Anyone with the room code
			and its long name can load it, and the room deletes it with the room. Other players can report
			it to the Storyteller: the room keeps who reported which picture until the next game, and
			never tells the Storyteller or anyone else who it was. If the Storyteller removes it, the room
			deletes the copy at once.
		</p>
		<p>
			A spectator can guess who is evil. The room keeps their guesses with their name, and shows
			them to nobody else, the Storyteller included, until the game is over. Then everyone in the
			room can see them, and the Storyteller's device keeps a copy with the finished game. The room
			deletes them when the next game starts, or with the room.
		</p>
		<p>
			While a game is played online, with voice, video or chat on, the room keeps a copy of the
			grimoire in case the Storyteller disappears: names, characters, reminders and what has
			happened so far, but not the Storyteller's notes on the game or its players. It is sent to
			nobody unless the Storyteller has been away for 3 minutes, someone in the room offers to run
			the game and more than half of the other players agree. That person then gets it, but no
			private messages. The copy is replaced as the game goes on, and deleted when the game ends,
			when voice, video and chat are all off, or with the room. The Storyteller can turn this off in
			Game settings, or for every game in Settings, Hosting.
		</p>
		<p>
			A Storyteller can ask up to three people to run the game with them. All of them then see and
			change the whole grimoire, each other's notes included, and all read what players write to the
			Storyteller from when they joined. A line in each player's chat says who joined. While there
			are two or more, the room keeps the game's whole history, with who made each change, so that
			all of them have the same one. It is sent to nobody else, and deleted when the game ends, when
			only one of them is left, or with the room. The room keeps each Storyteller's name and avatar
			until they leave or the room is deleted. When the game ends, each of them keeps it with all
			its notes, like any game they ran. If one leaves or is taken off before that, the others'
			notes go from their device.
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
			started and finished, the script's name, how many seats the table had, the most devices in the
			room at once, and, if the Storyteller ended the game, which team won and how. It holds no
			names, characters, notes, accounts or anything else from the grimoire, and stays for two
			years, after the room itself is deleted. Only the site's admins can read it.
		</p>
		<RoomNotifications />
		<ul>
			<li>
				Devices join with a name, and only the Storyteller sees it until they seat that device.
			</li>
			<li>
				The room keeps the country it was opened from, which Cloudflare estimates from the
				Storyteller's IP address. Nobody sees it unless the game is listed in Public games (below).
			</li>
			<li>Each device proves who it is with a random key, which the room keeps only as a hash.</li>
			<li>
				If you go on with a game in our app or your browser, your notes and your key for the room
				pass through our server locked, so it can't read them. The room keeps a random number for
				which of the two you are in.
			</li>
			<li>
				A room is deleted when the Storyteller closes it, or 24 hours after it was last used (14
				days for a slow game). If its game had begun and isn't finished, the room keeps only that
				game, for 30 days after it was last used, so your group can go on with it: names and seats,
				the table with the cards people hold, the hidden parts of a game with no Storyteller, and
				the script with its art and sounds. Chat, profiles, pictures of players and any copy of the
				grimoire are deleted first. Only devices that were in the game can open it. Leaving the room
				takes your name out, and deleting your account doesn't, because by then the room no longer
				knows whose it was.
			</li>
			<li>The room code appears in our request logs; the room's contents don't.</li>
			<li>
				Our server limits how many rooms one IP address can open or join each minute, using
				Cloudflare's rate limiter. We do not store the address.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Voice, video and room chat (online play)">
		<p>
			In a game, online play is off until the Storyteller turns it on for their live room. Then you
			choose whether to join the call with your microphone, with your camera too, or to listen only.
			You can turn your microphone or camera off at any time. Strong noise removal, if you pick it,
			runs on your device; no sound is sent anywhere for it.
		</p>
		<p>
			Your microphone and camera go from your device to Cloudflare's Realtime service, which passes
			them on, encrypted on the way, to the devices the room allows: the people in the same room as
			you, or in the Storyteller's call. The game or the Storyteller can also let everyone else
			there see the cameras of people in a separate room or a private talk, without sound. The
			people in it are told while that is on. The room decides this, not the other devices. We do
			not record voice or video, store it, or ask Cloudflare to, unless you turn on recording of
			yourself (below). If whoever runs the room allows it, you can also share your screen, a window
			or a tab. It goes the same way, to everyone who can see or hear you at that moment, and we
			don't record or store it. The room holds only who is sharing, until they stop. Cloudflare sees
			each device's IP address to connect the call (<a
				href="https://www.cloudflare.com/privacypolicy/"
				target="_blank"
				rel="noreferrer">Cloudflare's privacy policy</a
			>). When a network blocks a direct connection, the call goes through Cloudflare's relay (TURN)
			instead, using a password the room makes for your device that stops working after six hours.
		</p>
		<p>
			The call can go through a program on someone's own computer instead of Cloudflare's call
			service. Anyone in the room who is {AGES['call-host']} or over can offer theirs, whoever runs the
			room picks one, and its owner has to agree each time. Your device asks you before it connects to
			each person's computer, and you can say no and still play. Your voice, camera and shared screen
			are locked before they leave your device, and our server gives the keys only to the devices allowed
			to hear or see you, and to the page of a stream you said yes to. The program never gets them, so
			it can't hear or see the call.
		</p>
		<p>
			That computer does see your IP address, which shows roughly where you are, and you can see its
			address, also in public games, where you may not know the others. An address it has already
			seen can't be taken back. We can't control what someone else's computer does with it. When the
			call goes through Cloudflare, nobody else in it sees your address. The program is also told
			the join code and the game's name, to show in its window, and on the computer of whoever runs
			the room, the names of the people in the call. It has to know whose voice and camera go to
			whom, so its owner could work out who is in a private talk and who said yes to a stream, but
			not what is said. It records and stores nothing. When it stops, the call goes back to
			Cloudflare.
		</p>
		<p>
			If you offer your computer, everyone in the room sees your name and how many people it can
			carry, worked out from your upload speed. Only you see the speed. The room forgets your offer
			when you take it back or leave.
		</p>
		<p>
			Room chat goes through the room to the same people who would hear you speak at that moment,
			and, in Town, to a spectator who follows one of them (below). Our server passes each message
			on. Of these it keeps only the last 200 written to everyone in Town, with who wrote each,
			when, its reactions and who it was for, so people who lose their connection or close the app
			get the ones they missed. They are deleted when the game ends or a new one starts, when the
			Storyteller turns Chat off or closes the room, and after a day with nobody in it, and leave
			Cloudflare's own history of our storage within 30 days. Except in a slow game (below), our
			server keeps no other room chat, and your device keeps the messages only while you stay where
			they were said, and forgets them when you move to another room, join or leave the
			Storyteller's call, or close the app. While you write, the people who would get your message
			see that you are typing, not what. We don't keep that. The same goes for a quick emoji you
			send in a call: it shows for a few seconds and we don't keep it.
		</p>
		<p>
			If the Storyteller allows it, a player can let spectators follow them for one game. A follower
			is sent that player's character, what the Storyteller shows them, their votes and, from when
			the follow starts, what is said to them in Town. The player also chooses whether followers
			read the private messages they send and get from when the follow starts, see the notes and
			guesses they make in this game, and come along into their private talks and Rooms. Notes,
			talks and Rooms are off unless the player turns them on. So if you write to a followed player,
			a follower may read it, and the player's notes may repeat what you told them. An eye by the
			player's name, and a line where you write, tell you before you send, and you see who is
			watching a private talk or a Room before you join it. Where the Storyteller hides who is in
			the Rooms, you see that followers may be there, and who they are once you are in. Notes go
			through the room to the followers, and our server doesn't keep them. Hidden notes and notes
			from earlier games are never sent. Followers can't write as the player, and don't get what is
			typed in the Storyteller's call, or in a private talk or Room they didn't come along into. The
			player can change each choice at any time, but what was already read or heard can't be taken
			back. The room keeps what the player chose and who follows whom, with the time, until the next
			game or until the room is deleted.
		</p>
		<ul>
			<li>
				While online play is on, the room holds who is in which room, who the Storyteller is talking
				with, whose hands are up to speak, the rooms' names and settings, and a list of who went
				where by day, which only the Storyteller sees. Turning online play off deletes all of it,
				and so does closing the room.
			</li>
			<li>
				It also holds whom the Storyteller muted, whose camera they turned off and who they took out
				of the call, and any camera reports: whose camera, and which members reported it, so each
				counts once. The Storyteller sees only how many reported a camera, never who. Turning online
				play off deletes these too.
			</li>
			<li>
				If the room's call is on Discord instead, the room holds the Discord link and gives it to
				everyone in the room. The app connects to Discord only when you open the link, and what
				happens there is up to Discord. Bringing the call back to the app, or closing the room,
				deletes the link.
			</li>
			<li>
				Our server limits how fast one person can send chat messages; it keeps the recent times in
				memory only.
			</li>
		</ul>
		<p>
			Captions turn what people say in a call into text. Other people can read what you say only if
			you turn on Caption my voice yourself, and you can turn it off at any time. The text is made
			on the device of each person who hears you and has Show captions or Transcript on, from the
			sound of the call that already reaches them. They download the software for it once, from our
			site. So captions send your voice nowhere else: no company or AI service gets it, and the text
			never leaves the device that made it. While you read captions, your device also writes your
			own words, for you alone, whether or not Caption my voice is on. The game's room is told who
			turned on Caption my voice, but not who reads captions. That device keeps the lines, in the
			captions or the Transcript tab, until its owner leaves the game, a new game starts or the app
			closes. Anyone using it can read them there.
		</p>
		<p>
			Recording. A Storyteller can turn on recording when someone at the table has Pro. Everyone in
			the call sees a Recording mark. You are recorded only if you turn on Record my voice or Record
			my camera yourself, for that game. Both start off, and you must be 18 or over. A recording can
			also pick up anyone near a person who is recorded, such as another player in the same room,
			even if they said no. If that was you, use Report this recording or write to us, and we delete
			it.
		</p>
		<p>
			While Record my voice is on, your microphone reaches our server, which stores what you say as
			sound files. While Record my camera is on, your own device records your camera and sends it to
			us. Both are kept in Cloudflare R2 storage, with the times, who heard you live, and the game's
			timeline: who sat where, by name, the characters, and what happened when. It leaves out the
			Storyteller's notes. We keep what each person agreed to, when, and to which wording, with the
			recording.
		</p>
		<p>
			During and after the game, everyone in the call can play back, on the device they used, what
			they heard live, and the camera clips, which are only filmed in Town by day. After the game,
			the Pro member whose plan was used can play and download everything recorded, including
			private and night talks they didn't hear. They may keep or share their copy, and what they do
			with it is their responsibility. The Storyteller can also open the game's timeline, and so can
			the Pro member after the game.
		</p>
		<p>
			You can turn recording off at any time, and delete what was recorded of you until we delete
			the whole recording, 30 days after the game. If you are signed in, we also note which
			recordings you are in, so that you can find and delete them on any device. That note goes
			after 30 days too, and nobody else in the game sees it. We can't delete a copy the Pro member
			already downloaded; ask them, or write to us if it was posted somewhere and you need help.
			When a public game says it may be recorded or streamed, you agree to that before you join.
			Your device remembers that you agreed for that room and tells the room when you join. This is
			not your consent to the app recording or streaming you, which it asks for separately.
		</p>
	</PageSection>
	<SlowGamesSection />
	<PageSection title="Live streams">
		<p>
			Whoever runs a room can allow streaming. Someone in the game can then stream it to a site such
			as Twitch or YouTube, through a page made for that. Everyone in the call sees a Live stream
			mark. The join screen, and the game's page in Public games, say so before you join, with the
			name in the game of whoever streams it.
		</p>
		<p>
			Your voice or camera goes on that page only if you turn on Stream my voice or Stream my camera
			yourself, for that game. Both start off, and you must be {AGES.streaming} or over. Your name and
			picture in the game show with either one. With both off, the page shows only your seat number and
			what the table can see of it, such as whether you are dead or how you voted.
		</p>
		<p>
			Nothing goes out at night, from a private talk or from the waiting room. We don't store the
			picture or sound. We keep a note of each yes for 30 days, with the time, the game and your
			account if you're signed in.
		</p>
		<p>
			You can turn the switches off at any time, but what already went out can't be taken back. The
			person streaming is responsible for their stream, and the site they use has its own rules.
			Others may still say your name, and their microphones may pick you up.
		</p>
	</PageSection>
	<PageSection title="The app reads the night">
		<p>
			When the app is the Host, it reads the night in a voice our own server makes. Your device
			sends the server the words it will read (the characters' names and abilities, which someone
			may have written themselves), without any player's name. The voice is made by software we run
			on Cloudflare, and no other company gets the words. We keep each recording for 90 days, under
			a code made from its words, so the next game that needs it gets the same one. We don't keep
			the words, or who asked. Your device keeps the recordings it plays, so the night works
			offline.
		</p>
	</PageSection>
	<AccountsSection />
	<PageSection title="Age">
		<p>
			Accounts and calls are for people {AGES.account} or over. Public games, live or scheduled, are played
			with people you may not know, so listing or joining one is for people {AGES['public-games']} or
			over. So are reading and writing in the forum, and showing your Storyteller rating. We take your
			word for it and ask for no proof. Without an account, what you say about your age stays on your
			device. If we learn that a child under {AGES.account}
			made an account, we delete it; if you know of one, tell us through Submit feedback.
			<a href={resolve('/age-requirements')}>Age requirements</a> lists every age, and what to do if you
			are younger.
		</p>
	</PageSection>
	<PublicGamesSection />
	<PageSection title="Friends">
		<ul>
			<li>
				If you add friends, your account keeps a list of your friends, the friend requests you sent
				and received, and the accounts you blocked. A request that is not answered is removed after
				30 days, and one you decline is remembered for 30 days so that it stays declined.
			</li>
			<li>
				Someone who is your friend, or who you have a friend request with, can let an app read their
				friends and requests with an API key. The app gets your username, never your email address,
				when you were last on or which room you're in. We can't delete what an app has already
				copied.
			</li>
			<li>
				Other people see only your username and profile icon, the scripts you chose to show on your
				profile and how many games you've played; never your email address. Your friends also see
				the picture, laurel, tag-line and details in your Profile.
			</li>
			<ProfileItems />
			<li>
				Someone can find you only by typing your exact username, and you can turn that off on the
				<a href={resolve('/friends')}>Friends</a> page. There is no list or search of accounts.
			</li>
			<li>
				While you are signed in, a live room you open or join remembers which account is on your
				device, so others in that room can ask you as a friend from your profile. Only the room
				keeps it, and it is deleted with the room; other devices never see your account, only
				whether they can ask. Turning off finding you by username turns this off too.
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
				A group keeps its name, its join code, who owns it, who is in it and who asked to join,
				until its owner deletes it or its last member leaves. An owner who leaves, or deletes their
				account, hands it to a member they chose or the one in it longest. Only the owner sees the
				members' and askers' usernames; others see how many members there are. Anyone with the
				group's join code can see its name, its rules, how many members it has and its owner's
				username before asking to join. Asking to join waits for the owner, who approves or declines
				it; cancelling or leaving removes it. When a Storyteller shows their live game in a group,
				the group keeps the room's code, the script's name and the Storyteller's username for up to
				12 hours, and its members can see them and join the game.
			</li>
			<li>
				A group can have voice channels: calls its members can join outside a game. Everyone who
				joined the group's chat sees who is in one right now, even if you turned off "Let friends
				see when I'm on". We keep only the channels' names, not who was in one or when. Your voice,
				camera and shared screen travel as in a game's call (above), and can't be recorded or
				streamed there. You must be {AGES['channel-camera']} or over to turn on your camera or share your
				screen. If you blocked someone, or they blocked you, neither of you hears, sees or is shown the
				other there. The group's owner can mute you, turn off your camera or take you out of the call.
				When someone starts a game from a voice channel, everyone in the group's chat sees who started
				it and how many people are in its room, and can join it. The channel keeps that and the room's
				code until the room is empty, 12 hours at most. If you blocked whoever started it, or they blocked
				you, you see none of it. The people who work on a Workshop item together can open a call the same
				way, seen and joined only by them. The item's author can do there what a group's owner can.
			</li>
			<li>
				A group can have Pro licenses to give its members. The group keeps who holds one, and its
				owner and our admins see that. It forgets when the license ends. Your account keeps the
				license you hold like other Pro an admin gave you.
			</li>
			<li>
				A group's polls: the question, its answers, who posted it, when it ends, and which answers
				you picked. Other members see how many picked each answer, not who. In a small group, the
				counts can still show who picked what. Who posted a poll, or the group's owner, can delete
				it at any time, and it is deleted 7 days after it ends. Leaving the group or deleting your
				account deletes your polls in it and what you picked. A poll someone reported stays with the
				report.
			</li>
			<li>
				A group keeps the rules its owner writes, and a listed public game keeps its host's rules
				with the listing, until they are changed or taken off. Anyone joining reads and accepts them
				first; the server checks that what they accepted is the current version and keeps no record
				of who accepted.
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
				tell you when a game is shown or scheduled in the group, or needs players, until you turn it
				off or leave. Only members who turned it on are sent anything.
			</li>
			<li>
				Blocking someone is not shown to them. So that deleting an account also clears blocks of it,
				we keep a hidden list with each account of who blocked it. It is used for nothing else, and
				Download my data leaves it out to protect the person who blocked. Requests are limited per
				account using Cloudflare's rate limiter.
			</li>
			<li>
				Deleting your account removes it from everyone's friends, requests, blocks and recent
				players, and the scripts you sent stop showing.
			</li>
		</ul>
	</PageSection>
	<MessagesSection />
	<RulingsSection />
	<ForumSection />
	<PicturesSection />
	<ReportsSection />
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
			<li>
				Only the site's admins see the numbers. Which error it was and which version of the app it
				happened in is deleted after 90 days. How many games were started, devices joined, errors
				met and sign-in codes refused each day is kept for good, with nothing about who.
			</li>
		</ul>
	</PageSection>
	<PageSection title="Surveys">
		<p>
			Now and then the app may ask you a short question about itself, never during a game. Your
			device works out whether a survey is for you, and doesn't tell us what you did.
		</p>
		<ul>
			<li>
				Each answer is sent as you choose it, even if you don't finish. We keep your answers, the
				day, whether you finished, whether you got its gift, whether you used a computer, tablet or
				phone, and the app's version.
			</li>
			<li>
				Your account isn't kept with your answers unless you turn on "You can write back to me".
				Then admins see your username with all your answers to that survey.
			</li>
			<li>Please don't write names or anything private in your answers.</li>
			<li>
				If a survey has a gift, you sign in to get it. We keep that your account got it, the day and
				what it was, apart from your answers. A scrambled form of your email address and account
				stays until the survey is deleted, so each person gets one gift.
			</li>
			<li>Only the site's admins see the answers. They can download them without usernames.</li>
			<li>
				Answers, and which account got a gift, are deleted after a year. Deleting your account
				deletes its gift records and the answers that have your username.
			</li>
			<li>
				We count how often each survey was shown, with nothing about who. You can turn that off with
				the other counts in Settings, Data.
			</li>
			<li>
				We use your IP address only to limit how many answers it can send each minute, and don't
				store it with them.
			</li>
			<li>
				You can turn surveys off in Settings, Data. Your device then stops noting what you do for
				them.
			</li>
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
				An account's copy holds its email address, username, icon, accepted policy version, any
				suspension, any Pro we gave it and synced data, but not its pictures and sounds. It never
				holds passwords, sign-in sessions, API keys, friends, groups, messages or rulings.
			</li>
			<li>
				The copies hold nothing you wrote in the forum, and no unpublished drafts except reported
				ones.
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
			and fix errors. Beside them we log when an account signs in or out, fails to, or changes its
			email, password, API keys or, for an admin, 2-Factor Authentication, with the account's ID but
			never its email address, so that we can look into a break-in. Requests say which of your
			accounts they are for, so its ID can appear in these logs, also beside a room's code.
			Cloudflare deletes all of these after 7 days, and we use them to look up a person only for
			that. See
			<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener"
				>Cloudflare's privacy policy</a
			>.
		</p>
	</PageSection>
	<OtherSitesSection />
	<RightsSection />
	<PageSection title="Changes">
		<p>
			We will update this page before the app starts sending or storing anything new. Send questions
			to <SupportEmail /> or through Submit feedback.
		</p>
	</PageSection>
	<PageDate>Last updated {lastUpdated('privacy')}</PageDate>
</Page>
