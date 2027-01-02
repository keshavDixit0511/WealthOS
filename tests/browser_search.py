"""Exercise immediate and warmed searches in an isolated mobile workspace."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4333'
fixture = json.loads(subprocess.check_output([
    'node', '--experimental-strip-types', '--input-type=module', '-e',
    "import {sample} from './tests/db-fixture.mjs'; console.log(JSON.stringify(sample(2500)))"
], cwd=Path(__file__).resolve().parents[1]))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme in ('light', 'dark'):
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, color_scheme=theme)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.set_default_timeout(18000)
        page.goto(base + '/metadata.json')
        page.evaluate("s=>localStorage.setItem('wealth-os.workspace.v1',JSON.stringify(s))", fixture)
        page.goto(base + '/more')

        def click(label):
            page.get_by_role('button', name=label, exact=True).filter(visible=True).last.click()

        for attempt in range(2):
            click('Find a tool or entry')
            field = page.get_by_role('textbox', name='Search WealthOS', exact=True)
            field.fill('fFeE 2499')
            expect(page.get_by_text('Coffee 2499', exact=True)).to_be_visible(timeout=12000)
            field.fill('Coffee 2499!')
            expect(page.get_by_text('0 matches', exact=True)).to_be_visible()
            field.fill('Coffee 249')
            expect(page.get_by_text('11 matches', exact=True)).to_be_visible()
            click('Close dialog')
        page.reload()
        click('Find a tool or entry')
        click('Close dialog')
        assert not errors, errors
        print(theme, 'search passed')
        page.close()
    browser.close()
