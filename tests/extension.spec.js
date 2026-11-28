import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';

let context;
test.beforeAll(async () => {
  const extension = resolve('extension');
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route('https://www.youtube.com/**', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><title>Fixture</title><main>Regular content</main>',
  }));
});
test.afterAll(async () => { await context?.close(); });

test('hides masthead doodle and Ask controls without hiding neighboring actions', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-masthead><a href="/">YouTube</a><ytd-yoodle-renderer>Artwork</ytd-yoodle-renderer>
    <button aria-label="Ask YouTube">Ask YouTube</button><button>Search</button></ytd-masthead>
    <ytd-watch-metadata><div id="actions"><button>Share</button><button aria-label="Ask about this video">✦</button><button>Save</button></div></ytd-watch-metadata>
    <yt-player-quick-action-buttons><button-view-model><button aria-label="Share">Send</button></button-view-model><button-view-model id="fs-ask"><button aria-label="Ask">✧</button></button-view-model></yt-player-quick-action-buttons>`));
  await expect(page.locator('#fs-ask')).toBeHidden();
  await expect(page.getByText('Send', { exact: true })).toBeVisible();
  for (const selector of ['ytd-yoodle-renderer', '[aria-label="Ask YouTube"]', '[aria-label="Ask about this video"]'])
    await expect(page.locator(selector)).toBeHidden();
  for (const text of ['YouTube', 'Search', 'Share', 'Save'])
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.close();
});

test('hides the search box Ask slot by visual element type or label', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-masthead><yt-searchbox><div class="box"><input aria-label="Search">
      <div id="by-ve" client-ve-type="307188"><button-view-model><button aria-label="Preguntar a YouTube">✦</button></button-view-model></div>
      <div id="by-label"><button-view-model><button aria-label="Ask YouTube"><div>Ask YouTube</div></button></button-view-model></div>
      <button-view-model><button aria-label="Search">Go</button></button-view-model></div></yt-searchbox></ytd-masthead>
    <ytd-engagement-panel-section-list-renderer target-id="PAyouchat" id="panel">Chat</ytd-engagement-panel-section-list-renderer>
    <yt-video-description-youchat-section-view-model id="desc">Ask questions</yt-video-description-youchat-section-view-model>`));
  for (const id of ['#by-ve', '#by-label', '#panel', '#desc'])
    await expect(page.locator(id)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Search' })).toBeVisible();
  await expect(page.getByText('Go', { exact: true })).toBeVisible();
  await page.close();
});

test('hides Ask and Create by YouTube component data in any language', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  // Runs in the page's main world, like YouTube's own components.
  await page.evaluate(() => {
    const button = (id, label, data, wrap) => {
      const bvm = document.createElement('button-view-model');
      bvm.data = data;
      bvm.innerHTML = `<button>${label}</button>`;
      const outer = wrap ? document.createElement('yt-button-view-model') : bvm;
      if (wrap) outer.append(bvm);
      outer.id = id;
      return outer;
    };
    const actions = document.createElement('div');
    actions.append(
      button('action-ask', 'Preguntar', { iconName: 'SPARK' }, true),
      button('panel-ask', 'Fragen', { onTap: { innertubeCommand: { showEngagementPanelEndpoint: { panelIdentifier: 'PAyouchat' } } } }, true),
      button('share', 'Compartir', { iconName: 'SHARE' }, true));
    const masthead = document.createElement('ytd-masthead');
    const create = document.createElement('ytd-button-renderer');
    create.id = 'create';
    create.data = { icon: { iconType: 'ADD' } };
    create.textContent = 'Crear';
    masthead.append(create);
    const menuItem = document.createElement('ytd-menu-service-item-renderer');
    menuItem.id = 'menu-item';
    menuItem.data = { icon: { iconType: 'SPARK' } };
    menuItem.textContent = 'Preguntar';
    document.querySelector('main').append(actions, masthead, menuItem);
  });
  for (const id of ['#action-ask', '#panel-ask', '#create', '#menu-item'])
    await expect(page.locator(id)).toBeHidden();
  await expect(page.locator('#share')).toBeVisible();

  // YouTube recycles elements: new data and a re-render must unhide it.
  await page.evaluate(() => {
    const item = document.querySelector('#menu-item');
    item.data = { icon: { iconType: 'FLAG' } };
    item.textContent = 'Denunciar';
  });
  await expect(page.locator('#menu-item')).toBeVisible();
  await page.close();
});

test('hides the Premium wordmark but keeps the logo icon and standard wordmark', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-topbar-logo-renderer id="premium"><svg viewBox="0 0 101 20" width="101" height="20">
      <g id="icon"><rect width="29" height="20" fill="red"/></g>
      <g id="youtube-paths_yt9"><rect x="32" width="68" height="20"/></g></svg></ytd-topbar-logo-renderer>
    <ytd-topbar-logo-renderer id="standard"><svg viewBox="0 0 93 20" width="93" height="20">
      <g id="youtube-paths_yt5"><rect x="32" width="60" height="20"/></g></svg></ytd-topbar-logo-renderer>`));
  await expect(page.locator('#premium [id^="youtube-paths"]')).toBeHidden();
  await expect(page.locator('#premium #icon')).toBeVisible();
  await expect(page.locator('#standard [id^="youtube-paths"]')).toBeVisible();
  await page.close();
});

test('video cards have no hover background panel', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <style>.ytSpecTouchFeedbackShapeHoverEffect { transform: scale(0.9); }</style>
    <yt-lockup-view-model><div class="ytSpecTouchFeedbackShapeHoverEffect" id="card">x</div></yt-lockup-view-model>
    <div class="ytSpecTouchFeedbackShapeHoverEffect" id="other">y</div>`));
  await expect(page.locator('#card')).toBeHidden();
  await expect(page.locator('#other')).toBeVisible();
  await page.close();
});

test('hides the masthead Create, Notifications, and voice buttons but keeps the account menu', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-masthead><div id="buttons">
      <ytd-button-renderer id="create"><button aria-label="Create">Create</button></ytd-button-renderer>
      <ytd-notification-topbar-button-renderer id="bell"><button aria-label="Notifications">Bell</button></ytd-notification-topbar-button-renderer>
      <ytd-topbar-menu-button-renderer><button aria-label="Account menu">Avatar</button></ytd-topbar-menu-button-renderer>
    </div><div id="voice-search-button"><button aria-label="Search with your voice">Mic</button></div></ytd-masthead>`));
  for (const id of ['create', 'bell', 'voice-search-button']) await expect(page.locator('#' + id)).toBeHidden();
  await expect(page.getByText('Avatar', { exact: true })).toBeVisible();
  await page.close();
});

test('focused header search box keeps its unfocused look and drops the spyglass and scrim', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <style>.ytSearchboxComponentInputContainerIsFocused { height: 100px; border-radius: 24px; }</style>
    <ytd-masthead unified-searchbox-open><div id="center">
      <yt-searchbox class="ytSearchboxComponentHost ytSearchboxComponentHostIsFocused ytSearchboxComponentHostDark ytSearchboxComponentHostNoSuggestions">
        <div id="wrapper" class="ytSearchboxComponentInputWrapper" style="background: rgb(40, 40, 40)"><div id="pill" class="ytSearchboxComponentInputContainer ytSearchboxComponentInputContainerIsFocused">
          <div id="spyglass" class="ytSearchboxComponentInnerSearchIcon">Q</div>
          <div class="ytSearchboxComponentInputBox"><textarea></textarea></div>
        </div></div>
      </yt-searchbox></div></ytd-masthead>
    <div id="scrim" class="ytSearchboxComponentScrimContainer">dim</div>`));
  await expect(page.locator('#spyglass')).toBeHidden();
  await expect(page.locator('#pill')).toHaveCSS('height', '48px');
  await expect(page.locator('#pill')).toHaveCSS('border-radius', '40px');
  await expect(page.locator('#pill')).toHaveCSS('background-color', 'rgb(18, 18, 18)');
  await expect(page.locator('#wrapper')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('#scrim')).toBeHidden();
  await page.close();
});

test('watch page keeps only the Related chip and selects it', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-watch-flexy><div id="related"><ytd-watch-next-secondary-results-renderer>
      <yt-chip-cloud-chip-renderer id="all" selected><button>All</button></yt-chip-cloud-chip-renderer>
      <yt-chip-cloud-chip-renderer id="rel"><button onclick="document.getElementById('all').removeAttribute('selected'); this.parentElement.setAttribute('selected', '')">Related</button></yt-chip-cloud-chip-renderer>
      <yt-chip-cloud-chip-renderer id="watched"><button>Watched</button></yt-chip-cloud-chip-renderer>
      <p>Video</p>
    </ytd-watch-next-secondary-results-renderer></div></ytd-watch-flexy>`));
  for (const id of ['all', 'watched']) await expect(page.locator('#' + id)).toBeHidden();
  await expect(page.locator('#rel')).toBeVisible();
  await expect(page.locator('#rel')).toHaveAttribute('selected', '');
  // Two-column layout: no toggle, list stays visible.
  await expect(page.locator('.noshorts-related-toggle')).toBeHidden();
  await expect(page.getByText('Video', { exact: true })).toBeVisible();
  await page.close();
});

test('one-column watch page collapses related videos behind a toggle', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-watch-flexy is-single-column><div id="related"><ytd-watch-next-secondary-results-renderer>
      <p>Video</p>
    </ytd-watch-next-secondary-results-renderer></div></ytd-watch-flexy>`));
  const toggle = page.locator('.noshorts-related-toggle');
  await expect(toggle).toHaveText('Show related videos');
  await expect(page.getByText('Video', { exact: true })).toBeHidden();
  await toggle.click();
  await expect(page.getByText('Video', { exact: true })).toBeVisible();
  await expect(toggle).toHaveText('Hide related videos');
  await toggle.click();
  await expect(page.getByText('Video', { exact: true })).toBeHidden();
  await page.close();
});

test('Premium logo link shrinks to the play icon', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-topbar-logo-renderer><a id="logo" href="/" style="display:inline-flex">
      <span id="logo-icon" style="display:inline-flex;width:131px"><span class="yt-icon-shape" style="display:flex"><div>
        <svg viewBox="0 0 101 20" width="101" height="20"><rect width="29" height="20" fill="red"/></svg>
      </div></span></span></a></ytd-topbar-logo-renderer>`));
  const width = await page.locator('#logo').evaluate(a => a.getBoundingClientRect().width);
  expect(width).toBeLessThan(40);
  await page.close();
});

test('two-column watch sidebar scrolls on its own', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  await page.locator('main').evaluate(el => el.insertAdjacentHTML('beforeend', `
    <ytd-watch-flexy id="wide"><div id="columns" style="display:flex"><div id="primary"></div><div id="secondary"></div></div></ytd-watch-flexy>
    <ytd-watch-flexy is-single-column><div id="columns"><div id="secondary" class="narrow"></div></div></ytd-watch-flexy>`));
  const wide = page.locator('#wide #secondary');
  await expect(wide).toHaveCSS('position', 'sticky');
  await expect(wide).toHaveCSS('overflow-y', 'auto');
  await expect(page.locator('.narrow')).toHaveCSS('position', 'static');
  await page.close();
});

for (const [path, target] of [
  ['/?feature=home', '/feed/subscriptions'],
  ['/shorts', '/feed/subscriptions'],
  ['/shorts/abc_DEF-123?t=12#hello', '/watch?t=12&v=abc_DEF-123#hello'],
  ['/watch?v=regular', '/watch?v=regular'],
  ['/results?search_query=cats', '/results?search_query=cats'],
  ['/@someone/videos', '/@someone/videos'],
]) {
  test(`initial navigation ${path}`, async () => {
    const page = await context.newPage();
    await page.goto('https://www.youtube.com' + path).catch(error => {
      if (!String(error).includes('ERR_ABORTED')) throw error;
    });
    await expect(page).toHaveURL('https://www.youtube.com' + target);
    await page.close();
  });
}

test('SPA Home navigation, then Back, does not trap the user', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=regular');
  await page.evaluate(() => {
    history.pushState({}, '', '/');
    document.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await expect(page).toHaveURL('https://www.youtube.com/feed/subscriptions');
  await page.goBack();
  await expect(page).toHaveURL('https://www.youtube.com/watch?v=regular');
  await page.close();
});

test('SPA Shorts navigation uses the regular player', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.evaluate(() => {
    history.pushState({}, '', '/shorts/abc123');
    document.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await expect(page).toHaveURL('https://www.youtube.com/watch?v=abc123');
  await page.close();
});

test('hides shelves, cards, sidebar, channel tabs, and late content without hiding neighbors', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/feed/subscriptions');
  await page.evaluate(() => {
    document.querySelector('main').innerHTML = `
      <ytd-reel-shelf-renderer id="shelf">Shorts</ytd-reel-shelf-renderer>
      <ytd-rich-section-renderer id="section"><ytd-rich-shelf-renderer is-shorts>Shorts</ytd-rich-shelf-renderer></ytd-rich-section-renderer>
      <ytd-rich-item-renderer id="short"><a href="/shorts/abc">Short</a></ytd-rich-item-renderer>
      <ytd-rich-item-renderer id="regular"><a href="/watch?v=abc">Regular</a></ytd-rich-item-renderer>
      <ytd-video-renderer id="search"><a id="thumbnail" href="/shorts/abc">Short</a></ytd-video-renderer>
      <ytd-video-renderer id="mention"><a id="thumbnail" href="/watch?v=regular">Regular</a><p><a href="/shorts/abc">Mention in description</a></p></ytd-video-renderer>
      <ytd-guide-entry-renderer id="sidebar"><a href="/shorts">Shorts</a></ytd-guide-entry-renderer>
      <yt-tab-shape id="tab"><a href="/@creator/shorts">Shorts</a></yt-tab-shape>
      <yt-shorts-lockup-view-model id="modern">Short</yt-shorts-lockup-view-model>
      <grid-shelf-view-model id="new-shelf"><h2>Shorts</h2><ytm-shorts-lockup-view-model-v2><ytm-shorts-lockup-view-model>Short</ytm-shorts-lockup-view-model></ytm-shorts-lockup-view-model-v2></grid-shelf-view-model>
      <ytd-mini-guide-entry-renderer id="trailing-sidebar"><a href="/shorts/">Shorts</a></ytd-mini-guide-entry-renderer>`;
  });
  for (const id of ['shelf', 'section', 'short', 'search', 'sidebar', 'tab', 'modern', 'new-shelf', 'trailing-sidebar']) {
    await expect(page.locator('#' + id)).toBeHidden();
  }
  await expect(page.locator('#regular')).toBeVisible();
  await expect(page.locator('#mention')).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('main').insertAdjacentHTML('beforeend', '<ytd-rich-item-renderer id="late"><a href="/shorts/late">Late short</a></ytd-rich-item-renderer>');
  });
  await expect(page.locator('#late')).toBeHidden();
  // A recycled tile must become visible again when its href changes.
  await page.locator('#late a').evaluate(a => a.setAttribute('href', '/watch?v=regular'));
  await expect(page.locator('#late')).toBeVisible();
  await page.close();
});

test('does not inject on unrelated sites', async () => {
  await context.route('https://example.com/**', route => route.fulfill({contentType: 'text/html', body: '<ytd-reel-shelf-renderer>Visible</ytd-reel-shelf-renderer>'}));
  const page = await context.newPage();
  await page.goto('https://example.com/');
  await expect(page).toHaveURL('https://example.com/');
  await expect(page.locator('ytd-reel-shelf-renderer')).toBeVisible();
  await page.close();
});
