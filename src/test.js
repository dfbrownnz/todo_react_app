import puppeteer from 'puppeteer';
import fs from 'node:fs/promises';
import path from 'node:path';

const CANDIDATE_HOME_URL =
  'https://dukeenergy.wd1.myworkdayjobs.com/en-US/search/userHome';
const OUTPUT_FILE = path.resolve(process.cwd(), 'workday-statuses.json');

async function scrapeWorkdayStatuses() {
  // Launch a visible browser window so you can log in or complete MFA if prompted
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
  });

  try {
    const page = await browser.newPage();
    console.log( '|page' , page)

    // Optional: set a realistic desktop user agent
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );

    await page.goto(CANDIDATE_HOME_URL, { waitUntil: 'networkidle2' });

    // Wait up to 2 minutes in case you need to sign in manually first
    await page.waitForSelector('table tbody tr', { timeout: 120_000 });

    // Extract rows inside the browser context
    const payload = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr'));

      const applications = rows
        .map((row) => {

            console.log('Row innerText:', row.innerText); // Log the entire row text for debugging
          const cells = Array.from(row.querySelectorAll('td, [role="cell"]'))
            .map((el) => el.innerText.trim().replace(/\s+/g, ' '))
            .filter(Boolean);

          if (cells.length < 3) return null;

          // Match Job Req format such as R42622 or R42474
          const reqMatch = cells.find((c) => /^R\d+$/i.test(c));
          const reqIndex = reqMatch ? cells.indexOf(reqMatch) : 1;

          return {
            jobTitle: cells[0] || null,
            jobReq: reqMatch || cells[1] || null,
            status: cells[reqIndex + 1] || null,
            dateSubmitted: cells[reqIndex + 2] || null,
            rawCells: cells,
          };
        })
        .filter(Boolean);

      return {
        sourceUrl: window.location.href,
        scrapedAt: new Date().toISOString(),
        count: applications.length,
        applications,
      };
    });

    await fs.writeFile(OUTPUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`Saved ${payload.count} applications to ${OUTPUT_FILE}`);
  } finally {
    await browser.close();
  }
}

scrapeWorkdayStatuses().catch((err) => {
  console.error('Failed to scrape Workday statuses:', err);
  process.exitCode = 1;
});