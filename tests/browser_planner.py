"""Check time dragging, task details, custom recurrence and cancellation on a dark mobile viewport."""
from datetime import datetime
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4317'
output = Path(sys.argv[2]) if len(sys.argv)>2 else None
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(15000)
    expect.set_options(timeout=12000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.clock.install(time=datetime.fromisoformat('2027-01-06T07:00:00+00:00'))
    page.goto(base)
    def click(name,role='button'):
        page.get_by_role(role,name=name,exact=True).first.click()
    def fill(name,v):
        page.get_by_role('textbox',name=name,exact=True).fill(v)
    def see(text):
        expect(page.get_by_text(text,exact=True).first).to_be_visible()
    def shot(name):
        if output:
            page.wait_for_timeout(500)
            page.screenshot(path=output/(name+'.png'))
    click('More','tab')
    click('Settings')
    click('My programme')
    click('Dark')
    click('Save profile')
    click('Plan','tab')
    click('Add task')
    fill('Task title','Build a portfolio')
    fill('Start time (optional)','14:00')
    fill('Planned minutes (optional)','45')
    click('More options')
    click('Custom')
    fill('Weekdays · 0 Sun to 6 Sat, comma separated','3,5')
    fill('Subtasks · one per line','Gather notes\nPublish')
    click('Save')
    click('Build a portfolio')
    click('Gather notes')
    click('Close dialog')
    click('Hourly')
    handle=page.get_by_text('↕',exact=True).first
    handle.evaluate("el=>el.scrollIntoView({block:'center'})")
    page.wait_for_timeout(400)
    box=handle.bounding_box()
    shot('hours')
    x,y=box['x']+4,box['y']+5
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x,y+60,steps=8)
    page.mouse.up()
    click('Approve 1 move')
    see('Schedule updated')
    click('Hide hours')
    see('15:00')
    shot('plan-dark')
    click('Track','tab')
    click('Cash plan')
    click('New schedule')
    fill('Schedule name','Music')
    click('Subscription')
    fill('Amount (INR)','300')
    click('Save')
    click('Music')
    click('Track cancellation')
    click('Confirm cancellation')
    see('Cancelled · 2027-01-06')
    click('Overview')
    click('Cards')
    click('Add statement')
    fill('Statement closing date','2026-12-04')
    fill('Payment due date','2026-12-23')
    fill('Statement balance','1200')
    fill('Minimum due','120')
    fill('Credit limit','9000')
    click('Save')
    click('Update statement')
    fill('Statement closing date','2027-01-04')
    fill('Payment due date','2027-01-23')
    click('Save')
    see('Closed · 2026-12-04')
    assert not errors,errors
    browser.close()
    print('Dark mode, custom recurrence, checklist, drag, subscription cancellation and card history passed.')
