import { constants } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { resolveBrowserExecutable } from '../../scripts/resolve-browser.mjs';

const studioPage = z.enum(['overview', 'i2c', 'gpio', 'serial', 'usb', 'power', 'magnetic', 'firmware']);
const target = z.string().min(1).describe('Element ref such as e10 from the latest snapshot, or a CSS selector');
const path = z.string().min(1).describe('Local path on the machine running Studio; prefer an absolute path');
const coordinates = { x: z.number().min(0), y: z.number().min(0) };
const point = z.object(coordinates);

const actionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('click'), target, confirm: z.boolean().optional().describe('Accept a native confirmation dialog triggered by this click') }),
  z.object({ kind: z.literal('fill'), target, value: z.string() }),
  z.object({ kind: z.literal('select'), target, value: z.string().describe('Value of an option in a native select') }),
  z.object({ kind: z.literal('check'), target, checked: z.boolean() }),
  z.object({ kind: z.literal('press'), target, key: z.string().min(1).describe('Playwright key such as Enter, Escape or Control+V') }),
  z.object({ kind: z.literal('hover'), target }),
  z.object({ kind: z.literal('upload'), target, path }),
  z.object({ kind: z.literal('download'), target, path }),
  z.object({ kind: z.literal('move_at'), ...coordinates }),
  z.object({ kind: z.literal('click_at'), ...coordinates }),
  z.object({ kind: z.literal('drag'), from: point, to: point }),
  z.object({ kind: z.literal('wheel'), ...coordinates, deltaY: z.number(), deltaX: z.number().default(0) })
]);

const locator = (page, target) => page.locator(/^e\d+$/.test(target) ? `aria-ref=${target}` : `css=${target}`);

export class StudioBrowser {
  #studio;
  #session;

  constructor(studio) {
    this.#studio = studio;
  }

  async #launch() {
    const url = new URL(await this.#studio.browserUrl());
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({
      executablePath: resolveBrowserExecutable(),
      headless: process.env.HALOHUB_BROWSER_HEADED !== '1',
      timeout: 15_000
    });
    try {
      const context = await browser.newContext({ acceptDownloads: true });
      context.setDefaultTimeout(10_000);
      await context.route(/^https?:/, route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.origin });
      const page = await context.newPage();
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await page.locator('#main h1').waitFor();
      return { browser, page };
    } catch (error) {
      await browser.close();
      throw new Error(error.message.replaceAll(url.hash, ''));
    }
  }

  async open(requestedPage) {
    if ((await this.#session)?.page.isClosed()) await this.close();
    this.#session ??= this.#launch().catch(error => {
      this.#session = undefined;
      throw error;
    });
    const { page } = await this.#session;
    if (requestedPage && new URL(page.url()).hash !== `#${requestedPage}`) {
      const navigation = requestedPage === 'firmware' ? '#firmware-nav' : `#navigation [data-page="${requestedPage}"]`;
      await page.locator(navigation).click();
      await page.waitForURL(url => url.hash === `#${requestedPage}`);
    }
    return { page: new URL(page.url()).hash.slice(1) || 'overview', title: await page.title() };
  }

  async #page() {
    const session = await this.#session;
    if (!session || session.page.isClosed()) throw new Error('Use studio_browser_open to open Studio first.');
    return session.page;
  }

  async snapshot(target, boxes) {
    const page = await this.#page();
    const root = target ? locator(page, target) : page;
    return { snapshot: await root.ariaSnapshot({ mode: 'ai', boxes }) };
  }

  async screenshot() {
    const page = await this.#page();
    const bytes = await page.screenshot({ scale: 'css' });
    return { image: { type: 'image', mimeType: 'image/png', data: bytes.toString('base64') } };
  }

  async act(action) {
    const page = await this.#page();
    const element = 'target' in action ? locator(page, action.target) : undefined;
    switch (action.kind) {
      case 'click': {
        const accept = dialog => dialog.accept();
        if (action.confirm) page.once('dialog', accept);
        try {
          await element.click();
        } finally {
          page.off('dialog', accept);
        }
        break;
      }
      case 'fill':
        await element.fill(action.value);
        break;
      case 'select':
        await element.selectOption({ value: action.value });
        break;
      case 'check':
        await element.setChecked(action.checked);
        break;
      case 'press':
        await element.press(action.key);
        break;
      case 'hover':
        await element.hover();
        break;
      case 'upload':
        await element.setInputFiles(resolve(action.path));
        break;
      case 'download': {
        const [download] = await Promise.all([page.waitForEvent('download'), element.click()]);
        const destination = resolve(action.path);
        await copyFile(await download.path(), destination, constants.COPYFILE_EXCL);
        return { ok: true, path: destination, filename: download.suggestedFilename() };
      }
      case 'move_at':
        await page.mouse.move(action.x, action.y);
        break;
      case 'click_at':
        await page.mouse.click(action.x, action.y);
        break;
      case 'drag':
        await page.mouse.move(action.from.x, action.from.y);
        await page.mouse.down();
        try {
          await page.mouse.move(action.to.x, action.to.y, { steps: 12 });
        } finally {
          await page.mouse.up();
        }
        break;
      case 'wheel':
        await page.mouse.move(action.x, action.y);
        await page.mouse.wheel(action.deltaX, action.deltaY);
        break;
    }
    return { ok: true };
  }

  async close() {
    const session = this.#session;
    this.#session = undefined;
    if (session) await (await session).browser.close();
    return { ok: true };
  }
}

export function registerBrowserTools(tool, browser) {
  tool('studio_browser_open', 'Open the local Studio UI in a dedicated browser session, optionally on a specific Studio page.', {
    page: studioPage.optional()
  }, ({ page }) => browser.open(page));

  tool('studio_browser_snapshot', 'Read the Studio accessibility tree. Element refs are valid for the current UI; boxes optionally show viewport coordinates.', {
    target: target.optional(), boxes: z.boolean().default(false)
  }, ({ target, boxes }) => browser.snapshot(target, boxes), true);

  tool('studio_browser_action', 'Operate the open Studio page using a current element ref, CSS selector, or coordinates in the viewport screenshot.', {
    action: actionSchema
  }, ({ action }) => browser.act(action));

  tool('studio_browser_screenshot', 'Capture a PNG of the current Studio browser viewport in CSS pixels.', {},
    () => browser.screenshot(), true);

  tool('studio_browser_close', 'Close the Studio browser for this session and release its page-local state.', {},
    () => browser.close());
}
