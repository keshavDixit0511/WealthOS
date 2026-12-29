"""Test the user-initiated update check with synthetic GitHub responses."""
import json
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4325'
out = Path(sys.argv[2]) if len(sys.argv) > 2 else None
code = json.loads(Path('app.json').read_text())['expo']['android']['versionCode']
feed = 'https://raw.githubusercontent.com/keshavDixit0511/WealthOS/android-downloads/latest.json'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme, width in [('light',390),('dark',320)]:
        page = browser.new_page(viewport={'width':width,'height':780},is_mobile=True,has_touch=True,color_scheme=theme)
        page.set_default_timeout(10000)
        errors, calls = [], []
        page.on('pageerror',lambda e:errors.append(str(e)))

        def respond(route):
            calls.append(route.request.url)
            if len(calls) == 1:
                return route.abort()
            route.fulfill(json=dict(version='9.0.0',versionCode=code+len(calls)-2,bytes=58000000,sha256='a'*64),
                          headers={'access-control-allow-origin':'*'})

        def click(name):
            page.get_by_role('button', name=name, exact=True).last.click()

        page.route(feed, respond)
        page.goto(base)
        click('More')
        expect(page.get_by_text('Check for updates', exact=True)).to_be_visible()
        assert not calls
        click('Check for updates')
        expect(page.get_by_text('Unable to check', exact=False)).to_be_visible()
        click('Check again')
        expect(page.get_by_text('You’re up to date')).to_be_visible()
        if out:
            page.wait_for_timeout(350)
            page.screenshot(path=out/(theme+'-current.png'))
        click('Check again')
        expect(page.get_by_text('WealthOS 9.0.0 is available')).to_be_visible()
        expect(page.get_by_text('Download Android APK', exact=False)).to_be_visible()
        assert len(calls) == 3 and not errors, errors
        page.close()
        print(theme, 'passed')
    browser.close()
