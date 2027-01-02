"""Check full date, time, weekday and finance month selection alongside manual editing."""
from datetime import datetime
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4321"
output = Path(sys.argv[2]) if len(sys.argv)>2 else None
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Asia/Kolkata")
    page.set_default_timeout(10000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.clock.set_fixed_time(datetime.fromisoformat("2027-01-06T07:00:00+00:00"))
    def click(name,role="button"):
        page.get_by_role(role,name=name,exact=True).filter(visible=True).last.click()
    def fill(name,text):
        page.get_by_label(name,exact=True).last.fill(text)
    def see(text):
        expect(page.get_by_text(text,exact=True).filter(visible=True).first).to_be_visible(timeout=12000)
    def shot(name):
        if output:
            page.wait_for_timeout(350)
            page.screenshot(path=output/(name+".png"))
    try:
        def check(label, text):
            expect(page.get_by_role("textbox", name=label, exact=True).last).to_have_value(text)

        page.goto(base)
        page.goto(base + "/plan")
        click("Add task")
        date = "Date (YYYY-MM-DD)"
        start = "Start time (optional)"
        fill("Task title", "Picker check")
        shot("task")
        click("Choose date · " + date)
        click("January 2027")
        click("Next year")
        click("Feb")
        shot("calendar")
        click("29 Feb")
        check(date, "2028-02-29")
        fill(date, "2027-0")
        click("Choose date · " + date)
        click("Close dialog")
        check(date, "2027-0")
        fill(date, "2027-01-06")
        click("Choose date · " + date)
        click("Previous month")
        click("Close dialog")
        check(date, "2027-01-06")
        click("Choose time · " + start)
        shot("hours")
        click("Hour 00")
        shot("minutes")
        click("Minute 07")
        check(start, "00:07")
        fill(start, "13:42")
        click("Choose time · " + start)
        click("Hour 23")
        click("Close dialog")
        check(start, "13:42")
        fill("Planned minutes (optional)", "15")
        click("More options")
        click("Custom")
        days = "Weekdays · 0 Sun to 6 Sat, comma separated"
        click("Choose weekdays · " + days)
        click("Fri")
        click("Wed")
        click("Use weekdays")
        check(days, "3,5")
        click("Save")
        see("Picker check")
        click("Goals & routines")
        click("Choose date · Jump to date")
        click("Tomorrow")
        check("Jump to date", "2027-01-07")
        page.goto(base + "/track")
        click("Choose month · Month (YYYY-MM)")
        click("Next year")
        click("Mar")
        click("Breakdown")
        check("Month (YYYY-MM)", "2028-03")
        click("Budget")
        check("Budget month (YYYY-MM)", "2028-03")
        page.goto(base + "/more")
        click("Settings")
        click("Notifications and quiet hours")
        click("New reminder")
        weekday = "Weekly day (0 Sun through 6 Sat)"
        click("Choose weekday · " + weekday)
        click("Sat")
        check(weekday, "6")
        click("Choose time · Time (HH:mm)")
        click("Now")
        check("Time (HH:mm)", "12:30")
        click("Choose time · Time (HH:mm)")
        click("Hour 23")
        click("Minute 59")
        check("Time (HH:mm)", "23:59")
        click("Close dialog")
        click("Settings")
        click("My programme")
        click("Dark")
        click("Save profile")
        page.goto(base + "/track?pillar=career")
        click("Career goals & learning")
        click("Career view")
        click("DSA")
        click("Add problem")
        click("Choose date · Revision date")
        shot("dark")
        click("Tomorrow")
        check("Revision date", "2027-01-07")
        page.set_viewport_size({"width": 320, "height": 640})
        for pillar, tracker, label in [
            ("business", "Leads & CRM", "Next follow-up"),
            ("business", "Business ledger", "Invoice due"),
        ]:
            page.goto(base + "/track?pillar=" + pillar)
            click("Choose pillar")
            click("Business tools")
            click(tracker)
            click("Add record")
            if tracker == "Leads & CRM":
                click("More details")
            click("Choose date · " + label)
            click("Today")
            check(label, "2027-01-06")
        page.goto(base + "/track?pillar=fitness")
        click("Supplements")
        click("Add entry")
        click("Expiry date")
        click("Today")
        click("Expiry date")
        check("Date (YYYY-MM-DD)", "2027-01-06")
        page.goto(base + "/track?pillar=discipline")
        click("Sleep log")
        click("Add record")
        click("Choose time · Bedtime")
        click("Hour 22")
        click("Minute 55")
        check("Bedtime", "22:55")
        check("Wake time", "")
        assert not errors, errors
        print("Calendar, time, cancellation, typing, weekdays, finance months and revision dates passed")
    except Exception:
        print(errors, page.locator("body").inner_text()[-1300:])
        shot("failure")
        raise
    finally:
        browser.close()
