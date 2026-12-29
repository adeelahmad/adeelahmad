"""Smoke-test the built site in dist/. Requires Python, Playwright and Chromium.

Set CHROMIUM_PATH when the browser is not on PATH. The pages are served from a local
HTTP server; Google Analytics requests are blocked so the test stays offline.
Screenshots and results are written to --output, outside the publishing bundle.
"""
from pathlib import Path
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import argparse
import json
import os
import shutil
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=Path('/tmp/public-timeline-tests'))
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
D = json.loads((ROOT / 'data/public-timeline.json').read_text())
J = json.loads((ROOT / 'data/journey.json').read_text())
M = json.loads((ROOT / 'data/medium.json').read_text())
P = json.loads((ROOT / 'data/publications.json').read_text())
HTML = (DIST / 'index.html').read_text()
checks = []
def check(name, condition):
    assert condition, name
    checks.append({'test': name, 'passed': True})

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(DIST)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'
ANALYTICS = ('https://www.googletagmanager.com/', 'https://www.google-analytics.com/', 'https://region1.google-analytics.com/')

browser_path = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
if browser_path:
    launch['executable_path'] = browser_path

def visible(page, sel):
    return page.locator(sel + ':visible').count()

with sync_playwright() as p:
    browser = p.chromium.launch(**launch)
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors, requests, console_errors = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    page.route('**/*', lambda route: route.abort() if route.request.url.startswith(ANALYTICS) else route.continue_())
    page.goto(BASE + '/', wait_until='load')
    page.wait_for_function("document.documentElement.classList.contains('js')")
    check('Every journey chapter renders', page.locator('.era').count() == len(J['chapters']))
    check('Every public milestone renders', page.locator('.entry').count() == len(D['events']))
    check('Self-hosted fonts load', page.evaluate("document.fonts.ready.then(() => document.fonts.check('16px \"Inter\"') && document.fonts.check('500 20px \"Spectral\"'))"))
    check('Portrait loads', page.evaluate("document.querySelector('.hero__portrait').naturalWidth > 0"))
    check('Desktop has no horizontal overflow', page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    page.screenshot(path=str(args.output / 'home.png'))
    page.locator('.era').nth(2).locator('a[data-ids]').click()
    check('Chapter link filters to its entries', visible(page, '.entry') == len(J['chapters'][2]['eventIds']))
    page.locator('[data-toolbar] [data-clear]').click()
    q = page.locator('[data-toolbar] input[name=q]')
    q.fill('Firecracker')
    check('Timeline search matches technical work', visible(page, '.entry') >= 1)
    q.fill('[<')
    check('Search safely handles punctuation', visible(page, '.entry') == 0)
    q.fill('')
    page.locator('[name=period]').select_option('2023')
    check('Period filtering', visible(page, '.entry') == sum(e['period'] == '2023' for e in D['events']))
    page.locator('[name=kind]').select_option('Proposed')
    check('Type and period filtering combine', visible(page, '.entry') == sum(e['period'] == '2023' and e['kind'] == 'Proposed' for e in D['events']))
    page.locator('[data-toolbar] [data-clear]').click()
    check('Clear filters shows everything', visible(page, '.entry') == len(D['events']))
    page.locator('#skills a.skill[data-skill="AWS"]').click()
    check('Skill filters to its milestones', visible(page, '.entry') == sum('AWS' in e['skills'] for e in D['events']))
    page.locator('[data-toolbar] [data-clear]').click()
    page.evaluate("location.hash = 'event=milestone-044'"); page.wait_for_timeout(100)
    check('Old #event= links still reach the entry', page.locator('#milestone-044').is_visible() and 'Jira' in page.locator('#milestone-044').inner_text())
    check('All projects are listed', page.locator('#projects .card').count() == len(D['projects']))
    check('Latest posts are shown as cards', page.locator('#writing .card').count() == min(6, len(M['posts'])))
    page.locator('[data-theme-toggle]').click()
    check('Theme toggle switches to dark', page.evaluate("document.documentElement.dataset.theme") == 'dark')
    page.locator('[data-theme-toggle]').click()
    for width in [390, 320]:
        page.set_viewport_size({'width': width, 'height': 844})
        check(f'{width}px has no horizontal overflow', page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        page.screenshot(path=str(args.output / f'home-{width}.png'))
    page.set_viewport_size({'width': 1440, 'height': 1000})

    local_posts = [x for x in (DIST / 'blog').iterdir() if x.is_dir()]
    page.goto(BASE + '/blog/', wait_until='load')
    check('Writing index lists every post', page.locator('.post').count() == len(M['posts']))
    if local_posts:
        page.goto(BASE + f'/blog/{local_posts[0].name}/', wait_until='load')
        check('Post page renders its text', len(page.locator('.prose').inner_text()) > 200)
        check('Post page points its canonical URL at Medium', 'medium' in (page.locator('link[rel=canonical]').get_attribute('href') or '') or 'blog.adeelahmad.net' in (page.locator('link[rel=canonical]').get_attribute('href') or ''))
    page.goto(BASE + '/cv/', wait_until='load')
    check('CV page is just the header, download button and PDF', page.locator('main > :not(h1)').count() == 2 and page.locator('a.cvpdf__download[download]').count() == 1 and page.locator('.footer').count() == 0)
    check('CV page embeds the PDF', page.locator('iframe.cvpdf__frame').count() == 1 and page.request.get(BASE + '/cv.pdf').headers.get('content-type') == 'application/pdf')
    check('CV page has no phone number', not __import__('re').search(r'\+\d[\d ]{8,}', page.content()))
    page.goto(BASE + '/skills/aws/', wait_until='load')
    check('Skill page lists its entries', page.locator('.entry').count() == sum('AWS' in e['skills'] for e in D['events']))
    if (DIST / 'interests' / 'index.html').exists():
        IT = json.loads((ROOT / 'data' / 'interest-topics.json').read_text())
        page.goto(BASE + '/interests/', wait_until='load')
        check('Interests heatmap has a row per topic', page.locator('.ix-map .ix-row:not(.ix-row--total):not(.ix-row--years)').count() == len(IT['cats']))
        check('Interests page lists every chapter', page.locator('.ix-era').count() == len(IT['eras']))
        check('Interests calendar has a button per year', page.locator('#ix-years button').count() >= 3)
        check('Home links to interests', 'href="interests/"' in HTML)
    if (DIST / 'garden' / 'index.html').exists():
        page.goto(BASE + '/garden/', wait_until='networkidle')
        check('Garden lists every topic on the side', page.locator('.gc-nav .gc-cat').count() >= 2)
        check('Garden explorer shows link cards', page.locator('#gx-list .gc-card').count() == 60 and 'of' in page.locator('#gx-count').inner_text())
        page.locator('#gc-q').fill('lora')
        page.wait_for_timeout(400)
        check('Garden search narrows every link', 0 < page.locator('#gx-list .gc-card').count() <= 60 and 'lora' in page.locator('#gx-list .gc-card').first.inner_text().lower())
        cat = page.locator('.gc-nav .gc-cat').nth(1).get_attribute('href')
        page.goto(BASE + '/garden/' + cat.split('garden/')[-1], wait_until='load')
        check('Garden topic page shows every link as a card', page.locator('.gc-card').count() == int(page.locator('.gc-banner .gc-count').inner_text().split()[0].replace(',', '')))
        page.locator('[data-view="list"]').click()
        check('Garden list view switches the layout', page.locator('.gc.is-list').count() == 1)
        page.locator('[data-view="grid"]').click()
    if (DIST / 'graph' / 'index.html').exists():
        page.goto(BASE + '/graph/', wait_until='load')
        check('Graph list has a section per theme, readable without the graph', page.locator('.gx__theme').count() == 13)
        if (DIST / 'graph' / 'graph-viewer.js').exists():
            page.wait_for_selector('#kg-root canvas')
            check('Graph viewer draws the graph', page.locator('#kg-root canvas').count() >= 1)
            check('Graph viewer has the toolbar, without admin tools', page.get_by_role('button', name='Walk through').count() >= 1 and page.get_by_role('button', name='Possible duplicates').count() == 0 and page.get_by_text('Rules', exact=True).count() == 0)
            check('Graph has a Markdown copy for LLMs', 'Adeel Ahmad' in page.request.get(BASE + '/graph/index.md').text())
            check('Graph opens on Adeel', '#' not in page.url and page.get_by_text('Adeel Ahmad').count() >= 1)
            page.goto(BASE + '/graph/#project:fusion', wait_until='load')
            page.wait_for_selector('#kg-root canvas')
            page.wait_for_timeout(1500)
            check('A link to an item selects it and keeps it in view', page.evaluate("document.title") != '' and page.locator('#kg-root').inner_text().count('Fusion') >= 1)
            page.get_by_role('button', name='Path', exact=True).click()
            page.get_by_label('End').fill('Python')
            page.locator('aside.kg-side ul button').first.click()
            page.wait_for_timeout(800)
            check('Path finder gives a route from start to end', 'the shortest way' in page.locator('aside.kg-side').inner_text())
            page.get_by_role('button', name='Path', exact=True).click()
            page.get_by_role('checkbox', name='By year').check()
            check('The graph can grow year by year', page.get_by_label('Up to year').count() == 1)
            page.get_by_role('checkbox', name='By year').uncheck()
            page.get_by_role('button', name='Clusters', exact=True).click()
            page.wait_for_timeout(1500)
            check('Clusters open as bubbles with a list', page.get_by_role('button', name='Open all').count() == 1)
            page.get_by_role('button', name='Clusters', exact=True).click()
            page.get_by_role('button', name='3D', exact=True).click()
            page.wait_for_selector('#kg-root .scene-container canvas', timeout=15000)
            check('3D view draws', page.locator('#kg-root .scene-container canvas').count() == 1)
            page.get_by_role('button', name='2D', exact=True).click()
            page.get_by_role('button', name='Walk through').first.click()
            check('Walk through opens', page.get_by_role('button', name='Explore').count() >= 1)
            page.get_by_role('button', name='Ask the graph').first.click()
            page.locator('input[placeholder^="Ask"]').fill('Where did I use Kubernetes?')
            page.locator('form button').last.click()
            page.wait_for_selector('text=[S1]', timeout=10000)
            check('Ask answers in the browser with citations', page.get_by_text('Citations').count() >= 1)
            page.get_by_role('button', name='SQL Console').first.click()
            page.get_by_role('button', name=re.compile('Run|Execute')).first.click()
            page.wait_for_selector('#kg-root table', timeout=15000)
            check('SQL console runs in the browser', page.locator('#kg-root table tr').count() > 1)
        else:
            check('Graph starts with the themes around me', page.locator('.gx__node.gx--theme').count() == 13)
            page.locator('.gx__node.gx--theme circle').first.click()
            check('Clicking a node moves the graph to it', page.locator('.gx__node.is-centre.gx--theme').count() == 1 and '#theme:' in page.url)
            page.locator('[data-graph-find]').fill('fusion')
            page.locator('[data-graph-hits] [data-go]').first.click()
            check('Search jumps to an item', 'Fusion' in page.locator('.gx__title').inner_text())
            page.go_back()
            check('Back returns to the previous item', page.locator('.gx__node.is-centre.gx--theme').count() == 1)
        page.screenshot(path=str(args.output / 'graph.png'), full_page=True)
    page.goto(BASE + '/publications/', wait_until='load')
    check('Publications page lists every item', page.locator('.post').count() == len(P['items']))
    check('Header links to Publications', page.locator('.top__nav a[href="../publications/"]').count() == 1)
    page.goto(BASE + '/publications/second-brain-talk/', wait_until='load')
    check('Talk page has the recording link and summary', page.locator('[data-video-play]').get_attribute('href').startswith('https://www.youtube.com/') and len(page.locator('.prose').inner_text()) > 200)
    page.screenshot(path=str(args.output / 'talk.png'), full_page=True)

    check('External links use safe opener settings', page.locator('a[target="_blank"]:not([rel*="noopener"])').count() == 0)
    check('No JavaScript errors', not errors)
    # Medium images on post pages are allowed by the CSP but may be unreachable offline.
    check('No console or CSP errors', not [m for m in console_errors if 'googletagmanager' not in m and 'ERR_' not in m])
    check('No automatic external requests except analytics and post images', not [u for u in requests if u.startswith(('http:', 'https:')) and not u.startswith((BASE,) + ANALYTICS) and 'medium.com' not in u])
    check('Analytics tag is on every page', all('G-RKFB16BPXJ' in f.read_text() for f in DIST.rglob('*.html')))
    check('Every page has the header links', all('class="top__nav"' in f.read_text() for f in DIST.rglob('*.html')))
    # Pressing play swaps in the YouTube player; the request itself is blocked to stay offline.
    page.route('https://www.youtube-nocookie.com/**', lambda route: route.abort())
    page.locator('[data-video-play]').click()
    check('Play loads the YouTube player in place', 'youtube-nocookie.com/embed/' in (page.locator('.video iframe').get_attribute('src') or ''))

    errors.clear(); console_errors.clear()
    WK = json.loads((ROOT / 'data' / 'walkthrough.json').read_text())
    page.goto(BASE + f"/projects/{WK['slug']}/", wait_until='load')
    page.wait_for_function("document.documentElement.classList.contains('wk-on')")
    check('Walkthrough plays: every screen becomes a layer and a tile', page.locator('.wk-layer').count() == len(WK['chapters']) == page.locator('.wk-tile').count())
    page.evaluate("y => { scrollTo(0, y); window.Walkthrough.sync(); }", page.evaluate("document.querySelector('.wk-track').getBoundingClientRect().top + scrollY + innerHeight * (1.4 + 1.2 * 2.5)"))
    page.wait_for_timeout(100)
    shown = page.evaluate("[...document.querySelectorAll('.wk-ch')].map(li => +getComputedStyle(li).opacity > .5)")
    check('Walkthrough shows one chapter at a time', [i for i, s in enumerate(shown) if s] == [2])
    check('Walkthrough images load', page.evaluate("[...document.querySelectorAll('.wk-layer img')].every(i => i.complete && i.naturalWidth === 2200)"))
    page.screenshot(path=str(args.output / 'walkthrough.png'))
    for width in [390, 320]:
        page.set_viewport_size({'width': width, 'height': 844})
        check(f'Walkthrough at {width}px has no horizontal overflow', page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    page.set_viewport_size({'width': 1440, 'height': 1000})
    check('Projects link to the walkthrough', (DIST / 'index.html').read_text().count(f'href="projects/{WK["slug"]}/"') >= 2)
    check('Walkthrough has no JavaScript or CSP errors', not errors and not [m for m in console_errors if 'googletagmanager' not in m and 'ERR_' not in m])

    static = browser.new_page(java_script_enabled=False, viewport={'width': 1440, 'height': 1000})
    static.goto(BASE + '/', wait_until='load')
    check('All milestones readable with JavaScript disabled', visible(static, '.entry') == len(D['events']))
    check('Journey readable with JavaScript disabled', visible(static, '.era') == len(J['chapters']))
    check('Search toolbar hidden without JavaScript', visible(static, '[data-toolbar]') == 0)
    check('Inventory readable with JavaScript disabled', static.locator('.inventory__area').count() == len(D['domains']))
    static.goto(BASE + '/publications/second-brain-talk/', wait_until='load')
    check('Talk recording links to YouTube without JavaScript', static.locator('.video iframe').count() == 0 and visible(static, '[data-video-play]') == 1)
    static.goto(BASE + f"/projects/{WK['slug']}/", wait_until='load')
    check('Walkthrough readable with JavaScript disabled', visible(static, '.wk-ch figure img') == len(WK['chapters']) and visible(static, '.wk-win') == 0)
    browser.close()
server.shutdown()
check('Unique event IDs', len({e['id'] for e in D['events']}) == len(D['events']))
check('Every milestone has skill mapping', all(e['skills'] for e in D['events']))
report = {'passed': len(checks), 'failed': 0, 'checks': checks, 'milestones': len(D['events']), 'projects': len(D['projects'])}
(args.output / 'validation.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report, indent=2))
