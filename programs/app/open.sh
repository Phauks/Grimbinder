#!/usr/bin/env bash
# Opens a build made with `--features probe` and fails unless it shows the site. Leaves a picture
# (window.png), the program's output (said.txt) and what probe.js found (probe.json) in <folder>.
#   open.sh <folder> [android | iphone]
set -euo pipefail
cd "$(dirname "$0")"
out=$1
on=${2:-computer}
id=$(node -p "require('./tauri.conf.json').identifier")
mkdir -p "$out"
said="$out/said.txt"
: > "$said"

case $on in
	android)
		adb install -r gen/android/app/build/outputs/apk/universal/debug/*.apk
		for each in CAMERA RECORD_AUDIO POST_NOTIFICATIONS; do
			adb shell pm grant "$id" "android.permission.$each"
		done
		adb logcat -c
		adb logcat -v raw RustStdoutStderr:V chromium:I AndroidRuntime:E '*:S' > "$said" &
		# A link to one of our pages opens the app, and the app goes to that page.
		wanted=downloads
		site=$(node -p "require('./tauri.conf.json').plugins['deep-link'].mobile[0].host")
		adb shell am start -W -n "$id/.MainActivity" -a android.intent.action.VIEW -d "https://$site/$wanted"
		picture() { adb exec-out screencap -p > "$out/new.png" && mv "$out/new.png" "$out/window.png"; }
		;;
	iphone)
		app=$(find gen/apple/build -name '*.app' -maxdepth 3 | head -1)
		phone=$(xcrun simctl list devices available -j |
			node -p 'Object.values(JSON.parse(fs.readFileSync(0)).devices).flat().find((d) => d.name.startsWith("iPhone")).udid')
		xcrun simctl bootstatus "$phone" -b
		xcrun simctl install "$phone" "$app"
		for each in camera microphone; do xcrun simctl privacy "$phone" grant "$each" "$id" || true; done
		# Added to the end, as what the app found is below.
		xcrun simctl launch --console-pty "$phone" "$id" >> "$said" 2>&1 &
		picture() {
			xcrun simctl io "$phone" screenshot "$out/window.png"
			xcrun simctl spawn "$phone" log show --last 5m --predicate 'process == "Midnight Saloon"' \
				--style compact > "$out/log.txt" 2>&1 || true
		}
		;;
	computer)
		# What a room's page in a browser opens to have its call carried here. There's no such room.
		call='games.grim.saloon://call/000000#probe'
		# In this kind of build, says yes to what the app asks about it (src/call_window.rs).
		press='games.grim.saloon://press'
		# Stands in for our site's end of notifications (news-probe.ts).
		node news-probe.ts 8899 &
		export PROBE_NEWS=http://127.0.0.1:8899
		send() { curl -sS -m 20 "$PROBE_NEWS/send" > "$out/news.txt" 2>&1; }
		case $(uname) in
			Linux)
				dbus-run-session xvfb-run -a -s '-screen 0 1280x900x24' bash -c '
					dunst > /dev/null 2>&1 &
					target/debug/saloon-app > "$1/said.txt" 2>&1 &
					for i in $(seq 90); do grep -q "^PROBE" "$1/said.txt" && break; sleep 1; done
					import -window root "$1/window.png"
					curl -sS -m 20 "$PROBE_NEWS/send" > "$1/news.txt" 2>&1
					sleep 1
					import -window root "$1/news.png"
					kill %2; sleep 1
					target/debug/saloon-app "$2" > "$1/call.txt" 2>&1 &
					sleep 15
					import -window root "$1/ask.png"
					target/debug/saloon-app "$3" >> "$1/call.txt" 2>&1
					sleep 12
					import -window root "$1/call.png"
					kill %1 %3' - "$out" "$call" "$press" || true
				picture() { true; }
				;;
			Darwin)
				# In the app the workflow has built, as a Mac shows notifications for an app only.
				app="$RUNNER_TEMP/$(basename "$(ls -d target/*/release/bundle/macos/*.app)")"
				ditto target/*/release/bundle/macos/*.app "$app"
				cp target/debug/saloon-app "$app/Contents/MacOS/saloon-app"
				codesign --force --deep --sign - "$app"
				"$app/Contents/MacOS/saloon-app" > "$said" 2>&1 &
				follow() { open -a "$app" --stdout "$out/call.txt" --stderr "$out/call.txt" "$1"; }
				picture() { screencapture -x "$out/${1:-window}.png"; }
				;;
			*)
				target/debug/saloon-app.exe > "$said" 2>&1 &
				follow() { target/debug/saloon-app.exe "$1" >> "$out/call.txt" 2>&1 & }
				picture() {
					powershell -Command "Add-Type -AssemblyName System.Windows.Forms, System.Drawing
						\$s = [Windows.Forms.Screen]::PrimaryScreen.Bounds
						\$b = New-Object Drawing.Bitmap \$s.Width, \$s.Height
						[Drawing.Graphics]::FromImage(\$b).CopyFromScreen(0, 0, 0, 0, \$b.Size)
						\$b.Save('$(cygpath -w "$out")\\${1:-window}.png')"
				}
				;;
		esac
		;;
esac

# The app asks Google for a push address for a few minutes (probe.js).
for i in $(seq 420); do
	# In case the emulator closes before it has said anything.
	[ "$on-$i" = android-15 ] && { picture || true; }
	[ "$on" = iphone ] &&
		cat "$(xcrun simctl get_app_container "$phone" "$id" data)/tmp/probe.txt" >> "$said" 2> /dev/null || true
	grep -q 'PROBE' "$said" && break
	sleep 1
done
picture || echo 'No picture could be taken'
[ "$on" = android ] && adb logcat -d > "$out/log.txt" || true
[ "$on" = android ] && adb shell dumpsys activity services "$id" | grep -A8 CallService || true

# The page has closed the window by now (probe.js), and the app should still show one.
if [ "$on" = computer ] && [ "$(uname)" != Linux ]; then
	sleep 25
	send || true
	sleep 2
	picture news
	jobs -r > "$out/running.txt"
	if [ "$(uname)" != Darwin ]; then
		powershell -Command "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]::History.GetHistory('$id') | ForEach-Object { \$_.Content.GetXml() }" > "$out/kept.txt" 2>&1 || true
	fi
fi
kill %1 %2 2> /dev/null || true

# Closed, the app opens again with only the small window for that call (src/call_window.rs), which
# asks before the engine starts.
if [ "$on" = computer ] && [ "$(uname)" != Linux ]; then
	sleep 3
	follow "$call"
	sleep 25
	picture ask
	follow "$press"
	sleep 12
	picture call
	if [ "$(uname)" = Darwin ]; then
		pkill -f saloon-app || true
	else
		taskkill //F //IM saloon-app.exe || true
	fi
fi

# The page goes in with no slash in front: Git's shell on Windows would make a folder of it.
node -e '
	const said = fs.readFileSync(process.argv[1], "utf8").match(/PROBE \/(\S+)/)?.[1];
	if (!said) throw new Error("The site did not open. It said:\n" + fs.readFileSync(process.argv[1], "utf8").slice(-4000));
	const probe = JSON.parse(decodeURIComponent(said));
	fs.writeFileSync(process.argv[2], JSON.stringify(probe, null, "\t"));
	console.log(probe);
	if (probe.carry && probe.carry !== "answered") throw new Error("The call engine did not run");
	const wanted = `/${process.argv[3]}`;
	if (probe.page !== wanted) throw new Error(`It opened ${probe.page}, not ${wanted}`);
	if (!probe.buttons) throw new Error("The site opened with nothing on it");
' "$said" "$out/probe.json" "${wanted:-}"

if [ "$on" = computer ]; then
	cat "$out"/{news,running,kept}.txt 2> /dev/null || true
	grep -q 'has shown it' "$out/news.txt"
	[ "$(uname)" = Linux ] || grep -q saloon-app "$out/running.txt"
	grep '^CALL' "$out/call.txt" || true
	grep -qF 'CALL unasked []' "$out/call.txt" || { echo 'The call engine ran before anyone said yes' && exit 1; }
	grep -q 'CALL agreed .*status' "$out/call.txt" || { echo 'The call engine did not run for a browser' && exit 1; }
fi

# A real notification, sent through Google the way the site's Worker sends one.
if [ -n "${PROBE_PUSH_KEYS:-}" ]; then
	node push-probe.ts send "$PROBE_PUSH_KEYS" "$out/probe.json"
	for _ in $(seq 30); do
		adb shell dumpsys notification --noredact | grep -A40 "pkg=$id" > "$out/news.txt" && break
		sleep 1
	done
	adb shell cmd statusbar expand-notifications
	sleep 2
	adb exec-out screencap -p > "$out/news.png"
	grep 'Fog night' "$out/news.txt" || { echo 'The notification did not show' && exit 1; }
fi
