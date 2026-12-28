"""Check v2 shortcuts, indexed lookup, individual recovery and snapshot preview."""
from datetime import datetime
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4320"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page.clock.set_fixed_time(datetime.fromisoformat("2027-01-06T07:00:00+00:00"))
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def click(name, role="button"):
        page.get_by_role(role, name=name, exact=True).click()
    def fill(name, text):
        page.get_by_label(name, exact=True).last.fill(text)
    def see(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()
    try:
        page.goto(base)
        click("Quick Study")
        fill("Title", "Storage verification")
        fill("Minutes", "19")
        click("Save")
        click("Complete Wake up on time")
        click("Undo Wake up on time")
        click("Search WealthOS")
        fill("Search WealthOS", "AGE VERIF")
        click("Storage verification")
        click("Delete record")
        click("Confirm deletion")
        click("More", "tab")
        page.reload()
        click("Backups & deleted items")
        click("Deleted items · 1")
        click("Restore Storage verification · 2027-01-06")
        see("Item restored")
        click("Close dialog")
        click("Backups & deleted items")
        see("Deleted items · 0")
        click("Preview snapshot · 2027-01-06")
        see("Validation passed")
        click("Close dialog")
        click("Insights", "tab")
        see("This week · 19 min logged")
        click("2027-01-06 Unreported")
        see("Daily performance")
        click("Close dialog")
        click("Open Career")
        see("CAREER READINESS")
        assert not errors, errors
        print("Shortcuts, habit toggle, search, recovery after restart, snapshot and dashboard passed")
    except Exception:
        print(errors, page.locator("body").inner_text()[-900:])
        raise
    finally:
        browser.close()
