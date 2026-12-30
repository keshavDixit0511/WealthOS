"""Test opt-in schedules on a mobile-sized web export. Delivery needs Android."""
from datetime import datetime
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 360, 'height': 790}, is_mobile=True, has_touch=True, timezone_id='UTC')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(datetime.fromisoformat('2027-05-12T08:00:00+00:00'))

    def click(name, role='button'):
        page.get_by_role(role, name=name, exact=True).filter(visible=True).last.click()

    def fill(name, value):
        page.get_by_label(name, exact=True).last.fill(value)

    def toggle(name):
        page.get_by_label(name, exact=True).last.click()

    def see(text):
        expect(page.get_by_text(text, exact=True).filter(visible=True).first).to_be_visible()

    def reminders():
        click('More')
        click('Reminders')

    try:
        page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:4323')
        click('Add')
        fill('What’s on your mind?', 'Private call today at 10 am')
        toggle('Remind me')
        click('Add task')
        see('Next · 10:00 AM · in 2 hr')
        click('Add')
        fill('What’s on your mind?', 'Second')
        click('Add task')
        click('Reorder')
        click('Move Second up')
        click('Finish sorting')
        page.reload()
        see('Second')
        assert page.get_by_role('button', name='Second', exact=True).bounding_box()['y'] < page.get_by_role('button', name='Private call', exact=True).bounding_box()['y']
        reminders()
        click('Reminder preferences')
        click('Strict')
        toggle('Evening check-in')
        click('Save preferences')
        reminders()
        click('Upcoming reminders')
        see('Upcoming · Private call')
        see('Still open · Private call')
        see('Evening check-in')
        click('Close dialog')
        click('Today','tab')
        click('Private call')
        reminders()
        click('Upcoming reminders')
        expect(page.get_by_text('Still open · Private call', exact=True)).to_have_count(0)
        click('Close dialog')
        click('Add')
        click('Habit')
        fill('What do you want to repeat?', 'Drink water')
        click('Add habit')
        click('Plans','tab')
        click('Manage')
        click('Drink water')
        toggle('Remind me')
        click('Interval')
        fill('Reminder time','09:00')
        fill('Stop at','13:00')
        click('Save reminder')
        reminders()
        click('Upcoming reminders')
        see('12 May 2027 · 11:00 AM')
        click('Close dialog')
        click('Plans','tab')
        click('Manage')
        click('Save as template')
        click('Examples')
        see('My templates')
        click('My plans')
        click('Manage')
        click('Plan rest days')
        click('Save break')
        reminders()
        click('Upcoming reminders')
        see('13 May 2027 · 9:00 AM')
        expect(page.get_by_text('12 May 2027 · 11:00 AM',exact=True)).to_have_count(0)
        assert not errors, errors
        print('Passed task ordering, alert settings, preview, completion, intervals, saved template and rest day')
    except Exception:
        print(errors,page.locator('body').inner_text()[-850:])
        raise
    finally:
        browser.close()
