"""Run against a local web export using Python Playwright and Chromium."""

from datetime import datetime
import json
from pathlib import Path
import shutil
import sys

from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
screenshots = Path(sys.argv[2]) if len(sys.argv) > 2 else None

with sync_playwright() as pw:
    chrome = shutil.which("chromium")
    browser = pw.chromium.launch(
        executable_path=chrome, args=["--no-sandbox", "--disable-dev-shm-usage"]
    )
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        device_scale_factor=1,
        is_mobile=True,
        has_touch=True,
    )
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def press(label):
        page.get_by_role("button", name=label, exact=True).click()

    def value(label, text):
        page.get_by_role("textbox", name=label, exact=True).fill(text)

    def tab(label):
        page.get_by_role("tab", name=label, exact=True).click()

    page.clock.set_fixed_time(datetime.fromisoformat("2027-01-06T07:00:00+00:00"))
    page.goto(base)
    expect(page.get_by_text("Your day is open", exact=True)).to_be_visible()
    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)
        page.wait_for_timeout(500)
        page.screenshot(path=screenshots / "wealth-os-mobile.png")

    press("Add a task")
    value("Task title", "Offline verification task")
    value("Start time (optional)", "20:30")
    value("Planned minutes (optional)", "45")
    press("Save")
    expect(page.get_by_role("checkbox", name="Offline verification task")).to_be_visible()
    page.context.set_offline(True)
    press("Log time")
    value("Time spent (minutes)", "35")
    expect(page.get_by_text("Task status: Partially completed")).to_be_visible()
    press("Save progress")
    expect(page.get_by_text("35 min logged · Partially completed")).to_be_visible()
    page.context.set_offline(False)
    tab("Plan")
    press("Month")
    press("Week")
    press("Day")
    press("Offline verification task")
    press("Move task")
    press("Tomorrow")
    expect(page.get_by_text("Moved to tomorrow", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Offline verification task")).to_have_count(0)
    press("Undo")
    expect(page.get_by_role("button", name="Offline verification task")).to_be_visible()
    tab("Insights")
    expect(page.get_by_text("35 of 45 min for this task")).to_be_visible()
    for name in ("More", "Home", "Plan", "Track", "Insights"):
        tab(name)
        press("Log activity")
        expect(page.get_by_text("Log something", exact=True)).to_be_visible()
        press("Close dialog")
    page.context.set_offline(False)
    page.reload()
    expect(page.get_by_text("35 of 45 min for this task")).to_be_visible()

    page.context.set_offline(True)
    press("Log activity")
    press("Expense")
    value("Merchant or description", "Test supplies")
    value("Amount (INR)", "123.45")
    press("Save")
    expect(page.get_by_role("button", name="Log activity", exact=True)).to_be_visible()
    page.context.set_offline(False)

    tab("More")
    press("Finance")
    expect(page.get_by_role("button", name="Choose pillar")).to_be_visible()
    press("Choose pillar")
    press("Career")
    expect(page.get_by_text("Career goals", exact=True)).to_be_visible()
    press("Choose pillar")
    press("Finance")
    press("Safe to spend")
    expect(page.get_by_text("Verify account openings and unpaid bill amounts to see this estimate.")).to_be_visible()
    press("Close dialog")
    press("Activity")
    expect(page.get_by_role("button", name="Test supplies")).to_be_visible()
    press("Import statement CSV")
    value("Statement CSV", "date,title,type,amount,from,to,category,reference\n2027-01-08,Train fare,Expense,110.25,Bank account,,Travel,train-1")
    press("Import transactions")
    expect(page.get_by_text("1 imported · 0 duplicates skipped", exact=True)).to_be_visible()
    press("Import transactions")
    expect(page.get_by_text("0 imported · 1 duplicates skipped", exact=True)).to_be_visible()
    press("Close dialog")

    tab("Insights")
    press("Programme")
    expect(page.get_by_text("Performance and reporting", exact=True)).to_be_visible()
    press("Export")
    with page.expect_download() as report:
        press("Finance CSV")
    assert report.value.suggested_filename == "wealth-os-finance.csv"
    assert report.value.failure() is None
    press("Close dialog")

    tab("More")
    press("Settings")
    press("My programme")
    press("Light")
    press("Save profile")
    page.reload()
    press("Settings")
    expect(page.get_by_role("button", name="My programme", exact=True)).to_be_visible()
    press("Backup and restore")
    with page.expect_download() as backup:
        press("Export local backup")
    file = backup.value.path()
    state = json.loads(file.read_text())
    assert state["profile"]["theme"] == "Light"
    assert any(row["title"] == "Test supplies" for row in state["transactions"])
    assert sum(row["title"] == "Train fare" for row in state["transactions"]) == 1
    with page.expect_file_chooser() as picker:
        press("Choose backup file")
    picker.value.set_files({"name": "wealth-os-backup.json", "mimeType": "application/json", "buffer": file.read_bytes()})
    expect(page.get_by_text("Validation passed", exact=True)).to_be_visible()
    value("Type RESTORE to replace local data", "RESTORE")
    press("Restore backup")
    press("Settings")
    press("Backup and restore")
    press("Recover · Previous browser workspace")
    expect(page.get_by_text("Validation passed", exact=True)).to_be_visible()
    value("Type RESTORE to replace local data", "RESTORE")
    press("Restore backup")
    press("Settings")
    expect(page.get_by_role("button", name="Backup and restore", exact=True)).to_be_visible()

    press("Programmes")
    press("365-Day Transformation")
    programme_day = page.evaluate("new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date())")
    value("Start date (YYYY-MM-DD)", programme_day)
    current_end = page.get_by_role("textbox", name="End date (YYYY-MM-DD)").input_value()
    if programme_day > current_end:
        value("End date (YYYY-MM-DD)", programme_day)
    press("Save")
    tab("Plan")
    press("Goals & routines")
    press("Daily performance")
    page.get_by_role("button", name="Complete", exact=True).first.click()
    press("Business")
    page.get_by_role("button", name="Rest", exact=True).first.click()
    press("Save")
    tab("Insights")
    press("Programme")
    expect(page.get_by_text("16.7%", exact=True).first).to_be_visible()
    assert not errors, errors
    if screenshots:
        page = browser.new_page(viewport={"width": 1260, "height": 970}, device_scale_factor=1)
        page.goto(base)
        expect(page.get_by_role("tab", name="Home")).to_be_visible()
        page.wait_for_timeout(500)
        page.screenshot(path=screenshots / "wealth-os-desktop.png")
    print("Browser smoke passed: global Log, offline linked progress, move/undo, persistence, expenses, CSV deduplication, theme, backups and scores.")
    browser.close()
