"""Check business setup, earnings, correction, switching and history in isolated mobile previews."""
from datetime import datetime
import json
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4332'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None
fixture = subprocess.check_output(['node', '--experimental-strip-types', '--input-type=module', '-e', """
import {freshWorkspace} from './src/seed.ts';
import {profileFor,saveProfile,makeEntry} from './src/business/model.ts';
let s=freshWorkspace('2026-06-30','UTC');
function add(title,about,months,rows) {
 const b=profileFor(s.businesses??[],s.active,title,about,true);
 s=saveProfile(s,b);
 function entry(value,day,note) {
   s.records.push(makeEntry(b,value>0?'Revenue':'Expense',String(Math.abs(value)),day,note,s.currency));
 }
 months.forEach((v,i)=>entry(v,'2026-0'+(i+1)+'-12','Payment'));
 for(const [v,d,note] of rows)entry(v,'2026-06-'+d,note);
}
add('Mira Bakes','I bake custom cakes for local families.',[10000,15000,12000,18000,20000],
 [[1500,'30','Birthday cake'],[-400,'29','Ingredients'],[5000,'26','Wedding cake'],[-7600,'14','Oven rental'],[18500,'08','Catering order']]);
add('Frame Studio','I take product photos for small shops.',[3000,3500,5000,4500,5000],
 [[4500,'28','Menu shoot'],[-1500,'18','Studio rental'],[3000,'12','Product photos']]);
console.log(JSON.stringify(s));
"""], cwd=Path(__file__).resolve().parents[1])


def run(browser, theme, width):
    page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=True,
                            has_touch=True, color_scheme=theme, timezone_id='UTC')
    page.clock.set_fixed_time(datetime.fromisoformat('2026-06-30T09:41:00+00:00'))
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def click(name, role='button'):
        page.get_by_role(role, name=name, exact=True).filter(visible=True).last.click()

    def fill(name, value):
        field = page.get_by_label(name, exact=True).last
        field.click()
        field.press('Control+a')
        field.press_sequentially(value)
        field.blur()

    def see(text):
        expect(page.get_by_text(text, exact=True).filter(visible=True).first).to_be_visible(timeout=10000)

    def shot(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if out and width == 390:
            page.wait_for_timeout(350)
            page.screenshot(path=out / (theme + '-' + name + '.png'))

    try:
        page.goto(base + '/track?pillar=business')
        see('What’s your business?')
        shot('09-welcome')
        click('Add my first business')
        fill('Business name', 'Mira Bakes')
        fill('What do you do? · Optional', 'I bake custom cakes for local families.')
        shot('10-new')
        click('Save business')
        see('Ready for your first sale')
        shot('11-start')
        click('Add another business')
        fill('Business name', 'Frame Studio')
        fill('What do you do? · Optional', 'I take product photos for small shops.')
        click('Already earning', 'radio')
        shot('12-add')
        click('Save and add income')
        for k in '7500':
            click(k)
        click('Save ₹7,500 income')
        see('₹7,500')
        click('Switch business')
        click('Mira Bakes')
        see('No transactions yet')
        click('Expense')
        click('Today')
        fill('Date (YYYY-MM-DD)', '2026-06-29')
        click('Apply date')
        fill('Amount spent', '400')
        fill('Note · Optional', 'Ingredients')
        click('Save ₹400 expense')
        see('Ingredients')
        page.reload()
        see('₹7,100')
        click('Mira Bakes')
        click('Ingredients')
        fill('Amount spent', '300')
        click('Save changes')
        see('₹300')
        click('Undo')
        see('₹400')
        click('Ingredients')
        click('Delete transaction')
        click('Confirm delete')
        see('No transactions yet')
        click('Undo')
        see('Ingredients')
        page.goto(base + "/metadata.json")
        page.evaluate("""() => new Promise((resolve, reject) => {
            const req = indexedDB.deleteDatabase("wealth-os");
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        })""")
        page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))", json.loads(fixture))
        page.goto(base + "/track?pillar=business")
        see('₹23,000')
        shot('02-overview')
        click('Mira Bakes')
        see('₹17,000')
        shot('01-dashboard')
        click('Income')
        for k in '1500':
            click(k)
        fill('Note · Optional', 'Birthday cake')
        shot('03-income')
        click('Close dialog')
        click('Expense')
        click('Today')
        fill('Date (YYYY-MM-DD)', '2026-06-29')
        click('Apply date')
        see('Yesterday')
        for k in '400':
            click(k)
        fill('Note · Optional', 'Ingredients')
        shot('04-expense')
        click('Close dialog')
        click('Monthly income')
        see('View June transactions')
        shot('05-chart')
        click('May 2026 · ₹20,000')
        see('Payment')
        click('Next month')
        see('Catering order')
        shot('06-history')
        click('Expenses')
        see('Ingredients')
        expect(page.get_by_text('Birthday cake', exact=True)).not_to_be_visible()
        click('Back to business')
        click('Edit business')
        fill('What do you do? · Optional', 'I bake eggless birthday cakes for families in Pune.')
        shot('13-edit')
        fill('Business name', 'Mira Bakery')
        click('Save changes')
        see('Mira Bakery')
        click('Edit business')
        fill('Business name', 'Mira Bakes')
        fill('What do you do? · Optional', 'I bake custom cakes for local families.')
        click('Save changes')
        see('Mira Bakes')
        click('Switch business')
        shot('07-switch')
        click('Frame Studio')
        see('₹6,000')
        shot('08-second')
        click('All businesses')
        click('Choose month')
        fill('Month (YYYY-MM)', '2026-05')
        click('Apply month')
        see('₹25,000')
        assert not errors, errors
        print('Passed', theme, width)
    except Exception:
        print(errors, page.locator('body').inner_text()[-700:])
        if out:
            page.screenshot(path=out / 'failed.png')
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme, width in [('light', 390), ('dark', 390), ('dark', 320)]:
        run(browser, theme, width)
    browser.close()
