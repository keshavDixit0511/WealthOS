"""Exercise v1.6 offline finance flows on a mobile viewport against a local export."""
from datetime import datetime
import json
from pathlib import Path
import shutil
import subprocess
import sys

from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
output = Path(sys.argv[2]) if len(sys.argv) > 2 else None
state = json.loads(subprocess.check_output([
    "node", "--experimental-strip-types", "--input-type=module", "-e",
    "import {sample} from './tests/db-fixture.mjs'; console.log(JSON.stringify(sample(0)))"
], cwd=Path(__file__).resolve().parents[1]))
for a in state["accounts"]:
    a["opening"] = {"bank": 9850000, "card": -250000, "loan": -1800000, "fund": 550000}.get(a["id"], 0)
    a["provisional"] = False
state["profile"].update(theme="Light", design=2)
state["budgets"] = [dict(id="rent", category="Rent", amount=1200000, month="2027-01")]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(datetime.fromisoformat("2027-01-25T07:00:00+00:00"))
    page.goto(base+"/metadata.json")
    page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))",state)
    page.goto(base+"/track")

    def click(name, role="button"):
        page.get_by_role(role, name=name, exact=True).first.click()

    def fill(name, value):
        page.get_by_role("textbox", name=name, exact=True).fill(value)

    def shot(name):
        if output:
            page.wait_for_timeout(350)
            page.screenshot(path=output/(name+".png"))

    expect(page.get_by_role("button", name="Cash plan", exact=True)).to_be_visible()
    page.context.set_offline(True)
    click("Cash plan")
    click("New schedule")
    fill("Schedule name", "Payroll")
    click("Salary")
    fill("Amount (INR)", "65000")
    fill("Next due date", "2027-02-01")
    click("Save")
    click("New schedule")
    fill("Schedule name", "January rent")
    click("More details")
    fill("Category (optional)", "Rent")
    fill("Amount (INR)", "10000")
    click("Save")
    click("January rent")
    click("Confirm occurrence")
    expect(page.get_by_text("Expense · Monthly · 2027-02-25")).to_be_visible()
    click("90 days")
    shot("cash")
    click("Overview")
    expect(page.get_by_text("Through payday", exact=False)).to_be_visible()
    click("Cards")
    click("Add statement")
    fill("Statement closing date", "2027-01-20")
    fill("Payment due date", "2027-01-30")
    fill("Minimum due", "125")
    fill("Credit limit", "25000")
    click("Save")
    expect(page.get_by_text("10.0% of", exact=False)).to_be_visible()
    click("Overview")
    click("Investments")
    click("Opening cost")
    fill("Original purchase date", "2026-01-25")
    fill("Cost of opening holding", "5000")
    click("Save")
    expect(page.get_by_text("10.00%", exact=True)).to_be_visible()
    click("Update value")
    fill("Market value today", "6000")
    click("Save")
    expect(page.get_by_text("20.00%", exact=True)).to_be_visible()
    click("Overview")
    click("Payoff")
    for name, rate in [("Loan account", "10"), ("Credit card", "30")]:
        click(name)
        fill("Annual rate (%)", rate)
        fill("Monthly minimum", "500")
        click("Save")
    fill("Total monthly payments", "3500")
    expect(page.get_by_text("Avalanche", exact=True)).to_be_visible()
    expect(page.get_by_text("Snowball", exact=True)).to_be_visible()
    click("Overview")
    click("View budget warnings")
    expect(page.get_by_text("warning at 80%", exact=False)).to_be_visible()
    page.context.set_offline(False)
    page.reload()
    click("Overview")
    expect(page.get_by_text("Through payday", exact=False)).to_be_visible()
    shot("overview")
    page.goto(base+"/more")
    click("Settings")
    click("My programme")
    click("Dark")
    click("Save profile")
    page.goto(base+"/track")
    shot("dark")
    click("Cash plan")
    expect(page.get_by_role("button", name="Payroll").first).to_be_visible()
    shot("dark-plan")
    assert not errors, errors
    browser.close()
print("Offline schedules, budget warning, investments, statement, payoff, reload and themes passed.")
