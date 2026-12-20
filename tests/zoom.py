"""Browser smoke test. Run against a local static server with Playwright."""
import os
import shutil
from playwright.sync_api import sync_playwright

base = os.getenv('ATLAS_URL', 'http://127.0.0.1:8765/').rstrip('/') + '/'


def check(browser, mobile):
    page = browser.new_page(viewport={'width': 390 if mobile else 1024, 'height': 844},
                            has_touch=mobile, is_mobile=mobile)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_default_timeout(60000)
    page.goto(base + ('?tile=103' if mobile else ''))
    session = page.context.new_cdp_session(page)

    def pinch(start, end, y):
        for event, distance in [('touchStart', start), ('touchMove', end), ('touchEnd', 0)]:
            points = [{'x': 195 + sign * distance, 'y': y, 'id': i}
                      for i, sign in enumerate([-1, 1])] if distance else []
            session.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': points})

    def wheel(selector, delta):
        rect = page.locator(selector).bounding_box()
        page.mouse.move(rect['x'] + rect['width']/2, rect['y'] + rect['height']/2)
        for _ in range(6):
            page.mouse.wheel(0, delta)

    # No setting camera variables or jumping to the aerial view. Include
    # the default animation and repeat after navigation updates the URL.
    for cycle in range(2):
        assert page.evaluate('mag === 1 && !document.querySelector("#survey").open')
        if mobile:
            pinch(45, 135, 310 if cycle == 0 else 420)
        else:
            wheel('#overlay', -100)
        page.wait_for_selector('#survey[open]:not(.flying)')
        if mobile:
            pinch(140, 45, 410)
        else:
            wheel('#surveyStage', 100)
        page.wait_for_selector('#survey', state='hidden')
        assert page.evaluate('mag === 1 && !document.querySelector("#survey").open')
        assert not errors, errors
        print('touch' if mobile else 'wheel', cycle + 1, 'passed', flush=True)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
        check(browser, True)
        check(browser, False)
        browser.close()
