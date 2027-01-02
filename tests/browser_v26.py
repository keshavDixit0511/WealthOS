"""Check the redesign using an existing workspace, with optional mobile screenshots."""
from datetime import datetime
import json
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4329'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None
fixture = subprocess.check_output(['node', '--experimental-strip-types', '--input-type=module', '-e', """
import {freshWorkspace} from './src/seed.ts';
import {draft, statusChange} from './src/productivity.ts';
const day='2026-06-17';
let s=freshWorkspace(day,'UTC');
s.profile.name='Asha';
for (const [title,time,minutes] of [['Stretch','07:15',10],['Breakfast','08:00',10],['Read','09:00',15],
 ['Review flashcards','10:00',15],['Send project update','14:00',20],['Walk in the park','18:30',30]]) {
  const task={...draft(s,day,title),time,minutes,priority:time==='10:00'?'High':'Medium',alert:time==='14:00',repeat:time==='18:30'?'Daily':'Once'};
  s.tasks.push(task);
  if(time<'10:00')s=statusChange(s,{task,original:day,date:day},'Completed','');
}
console.log(JSON.stringify(s))
"""], cwd=Path(__file__).resolve().parents[1])


def run(browser, theme):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True,
                            has_touch=True, color_scheme=theme, timezone_id='UTC')
    page.clock.set_fixed_time(datetime.fromisoformat('2026-06-17T09:41:00+00:00'))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(15000)

    def button(name, role='button'):
        return page.get_by_role(role, name=name, exact=True).filter(visible=True).last

    def see(text):
        expect(page.get_by_text(text, exact=True).filter(visible=True).first).to_be_visible(timeout=15000)

    def shot(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if out:
            page.wait_for_timeout(500)
            page.screenshot(path=out / (theme + '-26-' + name + '.png'))

    try:
        page.goto(base + '/metadata.json')
        page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))", json.loads(fixture))
        page.goto(base)
        for title in ['Morning, Asha', 'Morning', 'Afternoon', 'Evening', '3 of 6 complete']:
            see(title)
        shot('today')
        button('Completed').click()
        see('Breakfast')
        button('Hide completed').click()
        button('Add').click()
        page.get_by_label('What’s on your mind?', exact=True).last.fill('Water plants')
        button('Date').click()
        button('Tomorrow').click()
        button('Time').click()
        button('Hour 07').click()
        button('Minute 15').click()
        button('Repeat').click()
        button('Weekly').click()
        button('Priority').click()
        button('High').click()
        shot('add')
        button('Add task').click()
        button('Thursday, 18 June').click()
        see('Water plants')
        button('18 Jun 2026').click()
        page.get_by_label('Date', exact=True).last.fill('2026-06-25')
        button('Show day').click()
        see('Upcoming · 25 Jun 2026')
        see('Water plants')
        button('More').click()
        button('Appearance').click()
        shot('appearance')
        for control in ['OLED', 'Blue', 'Compact', 'Save appearance']:
            button(control).click()
        expect(button('Save appearance')).to_have_count(0)
        page.reload()
        button('Appearance').click()
        for option in ['OLED', 'Blue', 'Compact']:
            expect(button(option)).to_have_attribute('aria-selected', 'true')
        button('Close dialog').click()
        button('Today', 'tab').click()
        see('3 of 6 complete')
        shot('oled')
        for tool, title in [('Business', 'Add my first business'), ('Career', 'Career goals & learning'),
                            ('Discipline', 'Build a routine'), ('Fitness', '0 min trained')]:
            button('More').click()
            button(tool).click()
            see(title)
            shot(tool)
        if theme == 'light':
            button('More').click()
            button('Business').click()
            button('Choose pillar').click()
            button('Business tools').click()
            button('Business ledger').click()
            button('Add record').click()
            page.get_by_label('Description', exact=True).last.fill('Design invoice')
            button('Invoice').click()
            page.get_by_label('Amount', exact=True).last.fill('1200')
            button('Save').click()
            button('Design invoice').click()
            button('Record payment').click()
            page.get_by_label('Description', exact=True).last.fill('Deposit')
            button('Verified').click()
            page.get_by_label('Amount', exact=True).last.fill('450')
            button('Save').click()
            see('₹750 due')
            button('Design invoice').click()
            see('₹450 paid of ₹1,200')
            button('Close dialog').click()
            button('Trackers').click()
            button('Back to businesses').click()
            button('Earlier records').click()
            see('Deposit')
            button('Edit business').click()
            page.get_by_label('Business name', exact=True).last.fill('Design studio')
            button('Save changes').click()
            see('Design studio')
            page.reload()
            button('Design studio').click()
            see('₹450')
            button('All businesses').click()
            button('Choose pillar').click()
            button('Business tools').click()
            button('Business ledger').click()
            button('Design invoice').click()
            see('₹450 paid of ₹1,200')
        assert not errors, errors
        print(theme, 'passed', flush=True)
    except Exception:
        shot('error')
        print(errors, page.locator('body').inner_text()[-500:])
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme in ['light', 'dark']:
        run(browser, theme)
    browser.close()
