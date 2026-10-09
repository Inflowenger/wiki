const { chromium } = require('playwright');
const OUT = process.env.OUT;
const BASE = 'http://localhost:5173/';
const FLOW = process.env.FLOW || "flow_mt9hwrs33b4z5r2a";  // any flow with ~14 nodes

const PAGES = [
  ['ep2-01-workflows',     '#/workflows'],
  ['ep2-02-extensions',    '#/extensions'],
  ['ep2-03-node-settings', '#/node-settings'],
  ['ep2-04-memory',        '#/memory'],
  ['ep2-05-contexts',      '#/contexts'],
  ['ep2-06-prompts',       '#/prompts'],
  ['ep2-07-human-task',    '#/human-tasks'],
  ['ep2-08-processes',     '#/processes'],
  ['ep2-09-connect',       '#/connect'],
  ['ep2-10-settings',      '#/settings'],
  ['ep2-11-node-registry', '#/settings/node-registry'],
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('flomorphic:theme', '"dark"');
      localStorage.setItem('flomorphic:sidebarCollapsed', 'false');
    } catch (e) {}
  });
  const page = await ctx.newPage();
  const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log('  ✓', n); };

  for (const [name, hash] of PAGES) {
    await page.goto(BASE + hash, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(1400);
    await shot(name);
  }

  // Settings scrolls: capture the lower sections too
  await page.goto(BASE + '#/settings', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const sc = page.locator('main [class*=overflow-y-auto]').first();
  if (await sc.count()) {
    await sc.evaluate(el => el.scrollTop = el.scrollHeight);
    await page.waitForTimeout(800);
    await shot('ep2-10b-settings-scrolled');
  }

  // The editor
  await page.goto(BASE + `#/workflows/${FLOW}`, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(3500);
  await shot('ep2-12-editor');

  // Fit the graph, then shoot again
  const fit = page.getByTitle('Fit the whole graph in view');
  if (await fit.count()) { await fit.first().click(); await page.waitForTimeout(1500); await shot('ep2-13-editor-fit'); }

  // AI build dialog (read-only — nothing is applied)
  const aib = page.getByTitle(/Build with AI — design nodes/);
  if (await aib.count()) {
    await aib.first().click();
    await page.waitForTimeout(1500);
    await shot('ep2-14-ai-build-dialog');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
  } else { console.log('  ! AI build button not found'); }

  // AI connect dialog (pure help)
  const aic = page.getByText('Use FloMorphic with an AI');
  const aicBtn = page.getByTitle(/AI connect|Use FloMorphic with an AI|Connect an AI/i);
  if (await aicBtn.count()) {
    await aicBtn.first().click();
    await page.waitForTimeout(1500);
    await shot('ep2-15-ai-connect-dialog');
    await page.keyboard.press('Escape');
  } else { console.log('  ! AI connect button not found — listing toolbar titles:');
    const titles = await page.locator('button[title]').evaluateAll(els => els.map(e => e.getAttribute('title')).slice(0,30));
    console.log('   ', JSON.stringify(titles));
  }

  // Collapsed sidebar variant
  await page.goto(BASE + '#/workflows', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.getByTitle('Toggle sidebar').first().click();
  await page.waitForTimeout(900);
  await shot('ep2-16-sidebar-collapsed');

  await browser.close();
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
