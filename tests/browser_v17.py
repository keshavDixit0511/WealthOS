"""Exercise a migrated workspace, live timer, previews and reconciliation in Chromium."""
from datetime import datetime
import json
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4317"
output=Path(sys.argv[2]) if len(sys.argv)>2 else None
state=json.loads(subprocess.check_output(["node","--experimental-strip-types","--input-type=module","-e","import {sample} from './tests/db-fixture.mjs'; console.log(JSON.stringify(sample(0)))"],cwd=Path(__file__).resolve().parents[1]))
for key in ("events","routines","sessions"):
    state.pop(key)
state['tasks'].append(dict(state['tasks'][2],id='today',title='Read chapter',time='15:30',minutes=45,day='2027-01-06'))
state['records'].append(dict(id='bill',programme=state['active'],kind='bills',title='Rent',day='2027-01-06',fields={'State':'Unpaid','Amount (minor units)':'120000'},updated=''))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    def clock(minute):
        page.clock.set_fixed_time(datetime.fromisoformat(f'2027-01-06T07:{minute:02d}:00+00:00'))
    def click(name,role='button'):
        page.get_by_role(role,name=name,exact=True).first.click()
    def shot(name):
        if output:
            page.wait_for_timeout(400)
            page.screenshot(path=output/(name+'.png'))
    def see(text):
        expect(page.get_by_text(text,exact=True).first).to_be_visible()
    clock(0)
    page.goto(base+'/metadata.json')
    page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))",state)
    page.goto(base)
    click('Start')
    click('Start focus')
    click('Active focus')
    click('Phone')
    see('Distractions · 1')
    clock(5)
    click('Pause')
    see('Resume')
    page.reload()
    click('Active focus')
    see('20:00')
    clock(10)
    click('Resume')
    click('Close dialog')
    clock(30)
    see('Break')
    click('Active focus')
    click('End break')
    see('25 min logged · Partially completed')
    shot('home')
    click('Plan','tab')
    see('Daily capacity')
    shot('plan')
    click('Recovery')
    shot('recovery')
    click('Approve 4 moves')
    click('Undo')
    see('Original date restored')
    click('Routines')
    click('Morning')
    click('Save')
    click('Routines')
    click('Morning')
    click('Add 2 routine tasks')
    expect(page.get_by_text('Already planned').first).to_be_visible()
    click('Close dialog')
    click('Insights','tab')
    click('Productivity')
    see('0.4 h focus')
    shot('review')
    click('Close dialog')
    click('Track','tab')
    click('Hide amounts')
    see('Financial amounts are hidden.')
    click('Show amounts')
    click('Activity')
    click('Import statement CSV')
    page.get_by_role('textbox',name='Statement CSV').fill('date,title,type,amount,from,to,category,reference\n2027-01-06,Rent,Expense,400,Bank account,,Rent,pmt-1')
    click('Import transactions')
    see('Review payments')
    page.get_by_role('button',name='Bill · Rent').first.click()
    shot('matching')
    click('Confirm import')
    see('1 imported · 0 duplicates skipped')
    click('Import transactions')
    see('0 imported · 1 duplicates skipped')
    click('Close dialog')
    page.reload()
    click('More','tab')
    click('Settings')
    click('Backup and restore')
    with page.expect_download() as download:
        click('Export local backup')
    saved=json.loads(download.value.path().read_text())
    assert len(saved['sessions'])==1 and saved['sessions'][0]['distractions']==['Phone']
    assert len(saved['transactions'])==1
    assert next(x for x in saved['records'] if x['id']=='bill')['fields']['Paid (minor units)']=='40000'
    assert len(saved['routines'])==1 and len(saved['tasks'])==7
    assert not errors,errors
    browser.close()
    print('Focus, resume, recovery, undo, routine preview, review, privacy and partial payment import passed.')
