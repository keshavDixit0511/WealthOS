"""Run the example from the v2.2 booklets and quick entry on an isolated web export."""
from datetime import datetime
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4322'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None


def run(browser, theme, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True,
                            has_touch=True, color_scheme=theme, timezone_id='UTC')
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(datetime.fromisoformat('2027-05-12T08:00:00+00:00'))

    def click(name, role='button'):
        page.get_by_role(role, name=name, exact=True).filter(visible=True).last.click()

    def fill(name, value):
        page.get_by_label(name, exact=True).last.fill(value)

    def see(text):
        expect(page.get_by_text(text, exact=True).filter(visible=True).first).to_be_visible(timeout=12000)

    def shot(name):
        if out:
            page.wait_for_timeout(350)
            page.screenshot(path=out / (name+'.png'))

    try:
        page.goto(base)
        see('Make a plan')
        assert page.get_by_role('tab').count() == 3
        if theme == 'light':
            shot('today')
            click('Make a plan')
            shot('step1')
            fill('Action', 'Walk after breakfast')
            click('Next')
            click('Choose days')
            for name in ['Monday', 'Wednesday', 'Friday']:
                click(name, 'checkbox')
            shot('step2')
            click('Plan dates')
            fill('Start', '2027-05-01')
            click('Duration')
            click('End date')
            expect(page.get_by_label('Last day', exact=True)).to_have_value('2027-05-30')
            click('Use these dates')
            click('Review')
            fill('Plan name', 'My 30 days')
            click('Add another action')
            fill('Action', 'Drink water')
            click('Count')
            fill('Target (optional)', '8')
            fill('Unit', 'glasses')
            click('Next')
            click('Review')
            click('Add another action')
            fill('Action', 'Read')
            click('Time')
            click('Next')
            click('Days per week')
            click('Review')
            shot('review')
            click('Start plan')
            see('Day 12 of 30')
            click('Edit Walk after breakfast')
            click('Move today only')
            click('Confirm move')
            see('Moved to 13 May')
            click('Undo')
            click('Walk after breakfast', 'checkbox')
            click('+ 1 glass')
            click('+ 5 min')
            see('5 of 10 min')
            page.reload()
            see('5 of 10 min')
            see('1 of 8 glasses')
            shot('saved')
            click('Add')
            click('Activity')
            fill('What did you do?', 'Read')
            fill('Minutes (optional)', '5')
            click('Link to a plan')
            click('Read')
            click('Log activity')
            see('10 of 10 min')
            click('History', 'tab')
            shot('week')
            click('Month')
            see('12 planned · Ends 30 May 2027')
            shot('month')
            click('Plans', 'tab')
            shot('plans')
            click('Examples')
            click('Read more')
            click('Close dialog')
            click('My plans')
            click('More')
            shot('more')
            click('Find a tool or entry')
            fill('Search WealthOS', 'after breakfast')
            see('1 matches')
            click('My 30 days')
            see('Edit plan')
        else:
            click('Add')
            fill('What’s on your mind?', 'Gym tomorrow at 6 pm')
            shot('suggest')
            click('Add task')
            see('Task added · 13 May 2027')
            click('Add')
            click('Habit')
            fill('What do you want to repeat?', 'Stretch')
            click('Add habit')
            see('Stretch')
            click('Skip')
            see('Skipped today')
            click('Undo')
            click('Stretch', 'checkbox')
            see('Done today')
            click('Add')
            click('Expense')
            fill('How much did you spend?', '120')
            shot('first')
            click('Save expense')
            see('Spending')
            click('Add')
            click('Activity')
            fill('What did you do?', 'Cycling')
            fill('Minutes (optional)', '20')
            click('Log activity')
            see('Cycling')
            click('More')
            click('Personalise Today')
            click('Focus')
            click('Expense')
            click('Save layout')
            click('Today','tab')
            see('Expense')
            shot('dark')
            click('Plans', 'tab')
            click('Manage')
            click('Pause plan')
            click('Confirm pause')
            click('Paused and finished')
            click('Stretch')
            click('Resume plan')
            click('Edit plan')
            fill('Plan name', 'Flex')
            click('Save plan')
            see('Flex')
            click('History', 'tab')
            click('13 May 2027 · Upcoming')
            see('Gym')
        assert not errors, errors
        print(theme, width, 'passed')
    except Exception:
        shot('error-'+theme)
        print(errors, page.locator('body').inner_text()[-500:])
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for args in [('light', 390, 844), ('dark', 320, 690)]:
        run(browser, *args)
    browser.close()
