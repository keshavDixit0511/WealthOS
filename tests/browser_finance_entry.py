"""Exercise finance entry on fresh, isolated mobile web workspaces."""
from datetime import datetime
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4324'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None


def run(browser, theme, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True,
                            has_touch=True, color_scheme=theme, timezone_id='Asia/Kolkata')
    page.clock.set_fixed_time(datetime.fromisoformat('2027-01-25T07:00:00+00:00'))
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def click(name):
        page.get_by_role('button', name=name, exact=True).filter(visible=True).last.click()

    def fill(name, value):
        page.get_by_label(name, exact=True).last.fill(value)

    def see(text):
        expect(page.get_by_text(text, exact=True).filter(visible=True).first).to_be_visible()

    def shot(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if out:
            page.wait_for_timeout(370)
            page.screenshot(path=out / (theme + '-' + name + '.png'))

    try:
        page.goto(base+'/track')
        click('Expense')
        click('INR')
        click('JPY')
        fill('Amount (JPY)', '120.50')
        see('Enter whole yen, for example 1200.')
        click('JPY')
        click('INR')
        fill('Amount (INR)', '1250.501')
        see('Use up to two decimal places, for example 1250.50.')
        fill('Amount (INR)', '1250.50')
        fill('Merchant or description', 'Groceries')
        click('Food')
        shot('expense')
        click('Save expense')
        see('Groceries')
        see('−₹1,250.50')
        click('Income')
        fill('Amount (INR)', '65000')
        click('Salary')
        click('Save income')
        see('Salary')
        click('Transfer')
        fill('Amount (INR)', '10000')
        click('Add destination account')
        fill('Account name', 'My bank')
        click('Save account')
        see('My bank')
        click('Save transfer')
        see('Transfer saved')
        click('Accounts')
        see('₹53,749.50')
        see('₹10,000')
        click('Overview')
        click('Add bill')
        fill('Bill name', 'Electricity')
        fill('Bill amount', '1800')
        fill('Due date', '2027-01-30')
        shot('bill')
        click('Save')
        see('Electricity')
        click('Budget')
        click('Add category')
        click('Food')
        fill('Monthly limit', '12000')
        click('Save')
        see('Food')
        click('Overview')
        click('Groceries')
        click('Split expense')
        fill('Amount 1', '1000')
        click('Category')
        fill('Search or type your own', 'Household')
        click('Use “Household”')
        click('Use remaining ₹250.50')
        see('Full amount allocated')
        shot('split')
        click('Save split')
        see('Groceries')
        see('25 Jan · Food, Household')
        click('Goals')
        click('Add goal')
        fill('Goal title', 'Holiday')
        fill('Target amount', '45000')
        fill('Target date', '2027-09-01')
        click('Save')
        see('Holiday')
        expect(page.get_by_text('₹45,000', exact=False).first).to_be_visible()
        click('Overview')
        click('Targets')
        click('Edit targets')
        see('100% allocated')
        fill('House (%)', '101')
        expect(page.get_by_text('over the limit', exact=False).last).to_be_visible()
        click('Close dialog')
        page.reload()
        see('Groceries')
        see('₹63,749.50')
        see('₹1,800')
        shot('finance')
        click('Hide amounts')
        see('Financial amounts are hidden.')
        expect(page.get_by_text('₹63,749.50', exact=True)).to_have_count(0)
        click('Show amounts')
        see('₹63,749.50')
        click('Accounts')
        click('New account')
        click('Account type')
        click('Loan')
        fill('Account name', 'Personal loan')
        fill('Amount owed', '5500')
        click('Save account')
        see('Personal loan')
        click('Overview')
        see('₹58,249.50')
        assert not errors, errors
        print(theme, width, 'passed', flush=True)
    except Exception:
        print(errors, page.locator('body').inner_text()[-1100:])
        shot('error')
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for args in [('light', 390, 844), ('dark', 320, 710)]:
        run(browser, *args)
    browser.close()
