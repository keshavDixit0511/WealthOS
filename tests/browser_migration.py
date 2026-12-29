"""Use an isolated Chromium profile and synthetic v1 data against a local web export."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
fixture = subprocess.check_output([
    "node", "--experimental-strip-types", "--input-type=module", "-e",
    "import {sample} from './tests/db-fixture.mjs'; console.log(JSON.stringify(sample(2000)))",
], cwd=Path(__file__).resolve().parents[1])
state = json.loads(fixture)
state["profile"]["name"] = "Migration test"
state["records"].extend(dict(id=f"study-{i}", kind="study", title=f"Lesson {i}",
                             fields={"Minutes": "10"}, programme=state["active"],
                             day="2027-01-01", updated="2027-01-01T00:00:00Z") for i in range(81))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    # A static asset establishes the origin without booting the application.
    page.goto(base + "/metadata.json")
    page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))", state)
    page.goto(base)

    def click(name, role="button"):
        if name == "Next":
            page.get_by_role(role, name=name, exact=True).scroll_into_view_if_needed()
            page.wait_for_timeout(500)
        page.get_by_role(role, name=name, exact=True).click()

    click("More")
    page.get_by_role("button", name="Finance", exact=True).last.click()
    assert page.evaluate("localStorage.getItem('wealth-os.workspace.v1')") is None
    click("Activity")
    expect(page.get_by_role("button", name="Coffee 27", exact=True)).to_be_visible()
    assert page.get_by_role("button", name="Coffee").count() <= 40
    click("Next")
    expect(page.get_by_role("button", name="Coffee 1147", exact=True)).to_be_visible()
    page.get_by_role("textbox", name="Search transactions").fill("Coffee 1999")
    expect(page.get_by_role("button", name="Coffee 1999", exact=True)).to_be_visible()
    click("Choose pillar")
    click("Career")
    click("Study sessions")
    expect(page.get_by_role("button", name="Lesson 0", exact=True)).to_be_visible()
    click("Next")
    expect(page.get_by_role("button", name="Lesson 40", exact=True)).to_be_visible()
    page.get_by_role("textbox", name="Search records").fill("Lesson 80")
    expect(page.get_by_role("button", name="Lesson 80", exact=True)).to_be_visible()
    page.reload()
    page.goto(base)
    click("More")
    click("Settings & privacy")
    expect(page.get_by_role("button", name="Migration test")).to_be_visible()
    click("Backup and restore")
    with page.expect_download() as download:
        click("Export local backup")
    restored = json.loads(download.value.path().read_text())
    state["transactions"][0].pop("attachment")
    assert restored == state
    assert not errors, errors
    browser.close()
    print("Migration, indexed pagination, search, restart and backup verified.")
