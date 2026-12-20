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
    page.locator('#project').evaluate('(button)=>button.click()')
    page.locator('form select').first.select_option('natural')
    page.locator('form button[type=submit]').click()
    page.wait_for_function('cells.length === 16002')
    session = page.context.new_cdp_session(page)

    def pinch(start, end, y=410):
        for event, d in [('touchStart', start), ('touchMove', end), ('touchEnd', 0)]:
            points = [dict(x=195+sign*d, y=y, id=i)
                      for i, sign in enumerate([-1, 1])] if d else []
            session.send('Input.dispatchTouchEvent', dict(type=event, touchPoints=points))

    pinch(45, 135, 310)
    page.wait_for_selector('#regional[open]')
    page.locator('#regionGrid').tap()
    assert page.locator('#regionGrid').get_attribute('aria-pressed') == 'false'
    page.locator('#regionGrid').tap()
    start = page.locator('#regional output').text_content()
    if os.getenv('ATLAS_SHOT'):
        page.screenshot(path=os.environ['ATLAS_SHOT'])
    pinch(27, 150)
    page.wait_for_selector('#survey[open]:not(.flying)')
    pinch(140, 45)
    page.wait_for_selector('#regional[open]')
    assert page.locator('#regional output').text_content() == start
    pinch(140, 40)
    page.wait_for_selector('#regional', state='hidden')
    assert page.evaluate('mag===1 && !document.querySelector("#survey").open')
    assert not errors, errors
    print('Standard world round trip passed', start, flush=True)
    page.set_viewport_size(dict(width=1240,height=800))
    page.wait_for_timeout(450)
    rect=page.locator('#overlay').bounding_box()
    page.mouse.move(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
    for i in range(6):
        page.mouse.wheel(0,-100)
    page.wait_for_selector('#regional[open]')
    page.mouse.move(620,400)
    page.mouse.down()
    page.mouse.move(960,410,steps=8)
    page.mouse.up()
    page.mouse.dblclick(620,400)
    page.wait_for_selector('#survey[open]:not(.flying)')
    page.mouse.dblclick(620,400)
    page.wait_for_selector('#survey',state='hidden')
    assert not page.locator('#regional').is_visible()
    assert not errors, errors
    print('Wheel, drag and double click passed')
    browser.close()
