"""Exercise Study on fresh, isolated mobile web workspaces."""
from datetime import datetime
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4327'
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
        page.goto(base)
        click('More')
        click('Study')
        see('Ready to study?')
        shot('empty')
        click('Study settings')
        fill('Daily target in minutes','45')
        fill('Study reminder','10:00')
        fill('When reviews are due','11:00')
        click('Save')
        see('Goal · 45 min')
        click('Add a subject')
        fill('Subject, course or exam','Biology')
        click('More details')
        click('Add minutes to Plans on scheduled days')
        click('Create a daily plan')
        fill('Daily plan in minutes','45')
        click('Save')
        click('Subjects')
        click('Biology')
        click('Add topic')
        fill('Topic name','Cell structure')
        click('Save')
        click('Cell structure')
        click('Log study')
        fill('Minutes','0')
        click('Save session')
        see('Enter 1 to 1,440 whole minutes.')
        fill('Minutes','20')
        click('More details')
        fill('Where did you stop?', 'Chapter 2, page 18')
        fill('Start time (optional)','09:00')
        click('Save session')
        click('Note or link')
        fill('Title','Cell diagram')
        fill('Notes (optional)','Remember the mitochondria.')
        fill('Website, YouTube or bookmark (optional)','https://example.org/cell')
        click('Save')
        see('Cell diagram')
        click('Flashcard')
        fill('Question','What stores DNA?')
        fill('Answer','The nucleus')
        click('Save')
        click('Revision')
        click('What stores DNA?')
        click('Show answer')
        see('The nucleus')
        click('Good')
        see('All caught up')
        click('Subjects')
        click('Biology')
        click('Plan by deadline')
        fill('Exam date or deadline','2027-01-31')
        click('Plan my study')
        click('Biology schedule')
        see('Study schedule')
        click('Close dialog')
        page.get_by_role('button',name='Today', exact=True).first.click()
        see('20 min')
        shot('today')
        click('Progress')
        click('Add mock test')
        fill('Test name','Cell quiz')
        fill('Correct answers','8')
        fill('Questions attempted','10')
        fill('What to practise (optional)','Mitosis')
        click('Save')
        see('Biology · 80% accuracy')
        shot('progress')
        page.reload()
        see('20 min')
        click('Start now')
        click('Phone')
        click('Pause')
        page.reload()
        click('Open timer')
        see('Distractions · 1')
        click('Resume')
        page.clock.set_fixed_time(datetime.fromisoformat('2027-01-25T07:25:00+00:00'))
        click('Finish and log')
        see('45 min')
        click('Progress')
        see('1 of 7 days studied · 1 distraction')
        page.goto(base+'/study')
        click('Timer options')
        click('Countdown')
        fill('Minutes','2')
        click('Start timer')
        see('Open timer')
        page.clock.set_fixed_time(datetime.fromisoformat('2027-01-25T07:27:00+00:00'))
        see('47 min')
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
