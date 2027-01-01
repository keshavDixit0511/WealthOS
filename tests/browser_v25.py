"""Exercise navigation and Today on fresh, isolated mobile web workspaces."""
from datetime import datetime
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4328'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None


def run(browser, theme, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True,
                            has_touch=True, color_scheme=theme, timezone_id='Asia/Kolkata')
    page.clock.install(time=datetime.fromisoformat('2027-01-25T07:00:00+00:00'))
    page.set_default_timeout(11000)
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
        page.goto(base)
        see('Start with one task')
        shot('welcome')
        click('Choose what to track')
        click('Focus')
        click('Study now')
        click('Save shortcuts')
        see('Study now')
        click('Add')
        fill('What’s on your mind?', 'Read a chapter')
        page.get_by_label('What’s on your mind?', exact=True).last.press('Enter')
        see('Read a chapter')
        click('Add')
        fill('What’s on your mind?', 'Walk in the park today at 3 pm')
        page.get_by_label('Remind me', exact=True).last.click()
        shot('add')
        click('Add task')
        see('Walk in the park')
        click('Add')
        click('Habit')
        fill('What do you want to repeat?', 'Drink water')
        click('Add habit')
        click('Read a chapter')
        see('1 of 3 complete')
        click('Undo')
        see('0 of 3 complete')
        page.get_by_role('checkbox',name='Drink water').click()
        see('1 of 3 complete')
        page.reload()
        see('Study now')
        shot('today')
        click('Daily progress')
        see('Done')
        click('Close dialog')
        click('Notification centre')
        see('Start · Walk in the park')
        click('Snoozed')
        see('Nothing snoozed.')
        click('Missed')
        click('Close dialog')
        click('Calendar')
        see('January 2027')
        shot('calendar')
        expect(page.get_by_text('Start · Walk in the park', exact=True)).to_have_count(0)
        click('Show')
        click('Reminders')
        see('Start · Walk in the park')
        click('Show')
        click('Tasks')
        see('Read a chapter')
        click('Day')
        click('Add')
        click('Study')
        fill('Minutes','15')
        click('Save session')
        expect(page.get_by_text('Study sessions · 15 min', exact=False).first).to_be_visible()
        shot('history')
        click('More')
        shot('more')
        click('Fitness')
        click('Workout')
        click('Custom')
        fill('Workout','Evening run')
        click('Custom duration')
        fill('Minutes','25')
        click('Save workout')
        see('25 min trained')
        shot('fitness')
        click('More')
        click('Personalise Today')
        page.get_by_label('Larger text',exact=True).last.click()
        page.get_by_label('Reduce motion',exact=True).last.click()
        click('Save layout')
        page.get_by_role('tab',name='Today').click()
        click('Study now')
        click('Pause')
        click('Discard session')
        click('Confirm discard')
        see('Study now')
        shot('large')
        page.get_by_role('tab', name='Plans').click()
        click('Make a plan')
        fill('Action', 'Practise guitar')
        click('Next')
        click('Review')
        page.get_by_label('Remind me', exact=True).last.click()
        fill('Reminder time', '19:15')
        click('Start plan')
        see('1 of 4 complete')
        see('Practise guitar')
        click('Notification centre')
        see('Practise guitar')
        first = page.get_by_role('button', name='Practise guitar', exact=True).first
        expect(first).to_contain_text('7:15 PM')
        assert page.get_by_text('Today', exact=True).last.bounding_box()['y'] < first.bounding_box()['y'] < page.get_by_text('Tomorrow', exact=True).last.bounding_box()['y']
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
