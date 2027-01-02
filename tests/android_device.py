"""Verify WealthOS on a USB Android phone. Pass --upgrade APK only on a backed-up v2.8.0 test installation."""
import argparse
from pathlib import Path
import re
import shutil
import subprocess
import time

package = "app.wealthos.tracker.preview"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--upgrade", type=Path, help="Install the supplied signed preview over v2.8.0")
args = parser.parse_args()
if not shutil.which("adb"):
    raise SystemExit("Android platform-tools must be on PATH.")

def adb(*args):
    result = subprocess.run(["adb", "-d", *args], capture_output=True, text=True, timeout=180)
    if result.returncode:
        raise SystemExit(result.stderr.strip() or result.stdout.strip() or "ADB command failed")
    return result.stdout

def check(ok, message):
    if not ok:
        raise SystemExit("Incomplete verification — " + message)
    print("Passed — " + message)

def installed(version):
    info = adb("shell", "dumpsys", "package", package)
    check("versionName=" + version in info, "Installed version " + version)
    return re.search(r"firstInstallTime=(.+)", info)

def confirm(prompt):
    if input(prompt + " [y/N] ").strip().lower() != "y":
        raise SystemExit("Device check stopped.")

check(adb("get-state").strip() == "device" and adb("shell", "getprop", "ro.kernel.qemu").strip() != "1",
      "One authorized USB phone")
if args.upgrade:
    original = installed("2.8.0")
    confirm("Have you backed up v2.8.0 and noted an existing task, balance and receipt to compare?")
    check("Success" in adb("install", "-r", str(args.upgrade.resolve(strict=True))), "In-place APK installation")
updated = installed("2.9.0")
if args.upgrade:
    check(original and updated and original[1] == updated[1], "Original installation timestamp retained")
launch = adb("shell", "am", "start", "-W", "-n", package + "/app.wealthos.tracker.MainActivity")
check("Status: ok" in launch, "Activity launched")
if args.upgrade:
    confirm("After unlocking, are the task, balance and receipt intact?")
confirm("Can you pin shortcuts, check progress and open Calendar and the bell in light and dark modes?")
confirm("With TalkBack and larger text, can you complete, undo, edit and move a task through its options?")
confirm("Does More → Check for updates show the installed version and a result when online?")
confirm("In More → Study, create a subject with a daily plan and a topic. Attach a PDF and an image in separate notes. Can you reopen both after restart?")
confirm("Run a one-minute Study countdown with the screen locked. On return, do Focus, Study, the linked plan and Career each show one minute?")
confirm("Set a Study reminder outside quiet hours. Does the notification arrive and open Study when tapped?")
confirm("In Finance, add an expense using the numeric keyboard and choose its date. Is the amount correct after reopening?")
confirm("Add a destination account while entering a transfer. Are both account balances correct?")
confirm("In Add → Date, type a date and apply it. Reopen Date and press Back. Did the form retain the typed date?")
confirm("Pick a date and an exact start time. Save the task. Did it appear on the chosen day at the correct time?")
confirm("In Plans, create an action for today, choose a repeat pattern, then use Back. Were the choices retained?")
confirm("Start a 30-day plan. Check the action, undo, pause and resume. Is the original history intact?")
confirm("Enable the Today widget under More → Reminders → Reminder preferences and add it to the launcher. Are the counts correct?")
check("TodayWidget" in adb("shell", f"dumpsys appwidget | grep -F {package} || true"), "Widget provider registered")
confirm("With an open task on the widget, tap Done. Was only the named task completed, and did the widget refresh?")
confirm("Tap the widget, turn on amount privacy and return to the launcher. Are the counts hidden?")
confirm("Turn privacy back off. Enable reminders outside quiet hours and dismiss old test alerts. Ready?")
print("Tap Send test notification now and leave the alert in the notification shade.")
for _ in range(30):
    if "snooze:device-test" in adb("shell", f"cmd notification list | grep -F {package} || true"):
        break
    time.sleep(2)
else:
    raise SystemExit("Test notification not observed within 60 seconds. Check permission and channel settings.")
confirm("Did tapping the notification open Today?")
confirm("Schedule a timed task in five minutes. Check Upcoming reminders, restart the phone and unlock it. Did the reminder arrive without opening WealthOS?")
confirm("Use Snooze then complete the task in Today. After the snooze time, is the notification absent?")
confirm("Dismiss a habit reminder. Does Reminder history show Dismissed? Reopen it and skip today. Are later alerts cancelled?")
confirm("Turn on app lock. Does a new alert hide the name and require unlock before Done works?")
confirm("Deny exact alarm access. After reopening, does Reminders explain the possible delay?")
print("Device checks passed" + (" including the upgrade." if args.upgrade else ". Upgrade was not exercised."))
