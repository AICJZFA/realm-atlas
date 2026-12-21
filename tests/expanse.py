"""Browser smoke test against a local static server. Use a fresh profile."""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True,
                            is_mobile=True, reduced_motion='reduce')
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto(os.getenv('ATLAS_URL', 'http://127.0.0.1:8765/'))
    def project(mode):
        page.locator('#project').evaluate('(button)=>button.click()')
        page.locator('form select').first.select_option(mode)
        page.locator('form button[type=submit]').click()

    before = page.evaluate('snapshot()')
    project('expand')
    page.reload()
    assert page.evaluate('world.expanded && cells.length===1962 && travelWorld(true).scale>31')
    project('restore')
    assert page.evaluate('snapshot()') == before
    print('Original map restored', flush=True)
    project('natural')
    page.wait_for_function('cells.length === 16002')
    session = page.context.new_cdp_session(page)

    def pinch(start, end, y=410):
        for event, d in [('touchStart', start), ('touchMove', end), ('touchEnd', 0)]:
            points = [dict(x=195+sign*d, y=y, id=i)
                      for i, sign in enumerate([-1, 1])] if d else []
            session.send('Input.dispatchTouchEvent', dict(type=event, touchPoints=points))

    def shot(name):
        if os.getenv('SHOT_DIR'):
            page.screenshot(path=os.path.join(os.environ['SHOT_DIR'], name + '.png'))
        print(name, errors, flush=True)

    page.evaluate('focusPoint({tileId:world.sites[0].tileId})')
    overlay = page.locator('#overlay').bounding_box()
    pinch(45, 135, overlay['y'] + overlay['height']/2)
    page.wait_for_selector('#survey[open]:not(.flying)')
    page.wait_for_timeout(1500)
    shot('seat')
    page.locator('#surveyQuarter').tap()
    page.wait_for_selector('#survey.quarter')
    page.wait_for_timeout(1100)
    assert page.locator('#surveyView').text_content() == '地块全景'
    shot('street-mobile')
    page.locator('#surveyView').tap()
    page.wait_for_selector('.landmark:visible')
    page.wait_for_timeout(1800)
    shot('overview')
    print(page.locator('.landmark:visible').all_text_contents(), flush=True)
    stop = page.locator('.landmark:visible').first
    name = stop.text_content().split(' · ')[0]
    stop.tap()
    page.wait_for_selector('.landmark:visible', state='hidden')
    page.wait_for_timeout(1700)
    shot('outpost')
    assert page.locator('#surveyName').text_content() == name
    pinch(140, 45)
    page.wait_for_selector('#survey', state='hidden')
    assert page.evaluate('mag===1 && !document.querySelector("#regional")')
    assert not errors, errors
    print('Standard world round trip passed', flush=True)
    page.evaluate('survey.open(world.tiles.findIndex((t,i)=>t[0]===FOREST && !society().byId.has(i)))')
    page.wait_for_selector('#survey[open]:not(.flying)')
    page.wait_for_timeout(1200)
    shot('forestland')
    page.locator('#surveyBack').tap()
    page.wait_for_selector('#survey', state='hidden')
    assert not errors, errors
    browser.close()
