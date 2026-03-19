import * as cheerio from "cheerio";
import type { Subject, Conducteur } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const FR_MONTHS: Record<string, string> = {
  janvier: "01",
  février: "02",
  mars: "03",
  avril: "04",
  mai: "05",
  juin: "06",
  juillet: "07",
  août: "08",
  septembre: "09",
  octobre: "10",
  novembre: "11",
  décembre: "12",
};

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function getJtUrls(html: string): string[] {
  const $ = cheerio.load(html);
  const urls: string[] = [];
  $("a.card-article-m__link").each((_, el) => {
    const href = $(el).attr("href");
    if (href) {
      urls.push(
        href.startsWith("http") ? href : "https://www.francetvinfo.fr" + href
      );
    }
  });
  return urls;
}

/** Extract ISO date from a JT URL like:
 *  .../jt-de-20h-du-lundi-02-mars-2026_... → 2026-03-02 */
function parseDateFromJtUrl(url: string): string | null {
  // Try numeric format first: dd-mm-yyyy
  const numMatch = url.match(/(\d{2})-(\d{2})-(\d{4})/);
  if (numMatch) {
    const [, dd, mm, yyyy] = numMatch;
    return `${yyyy}-${mm}-${dd}`;
  }
  // Try word format: dd-month-yyyy (French month names)
  const wordMatch = url.match(/-(\d{1,2})-([a-zéû]+)-(\d{4})[-_]/);
  if (wordMatch) {
    const [, day, month, year] = wordMatch;
    const mm = FR_MONTHS[month];
    if (mm) return `${year}-${mm}-${day.padStart(2, "0")}`;
  }
  return null;
}

function extractSubjects(html: string, fallbackDate: string): Subject[] {
  const $ = cheerio.load(html);
  const subjects: Subject[] = [];

  $("li.related-video-excerpts__item").each((_, el) => {
    // Try both old and new link/title selectors
    const linkEl =
      $(el).find("a.related-video-excerpts__link").first() ||
      $(el).find("a.card-article-list-s__link").first();

    const href =
      $(el).find("a.related-video-excerpts__link").attr("href") ??
      $(el).find("a.card-article-list-s__link").attr("href");

    const titre =
      $(el).find("p.related-video-excerpts__title-program").text().trim() ||
      $(el).find("p.card-article-list-s__title").text().trim();

    // Date: try dedicated element first, else fallback to JT page date
    const dateText =
      $(el).find("span.related-video-excerpts__diffusion").text().trim() ||
      fallbackDate;

    if (!titre || !href) return;

    const url = href.startsWith("http")
      ? href
      : "https://www.francetvinfo.fr" + href;

    subjects.push({ titre, url, date: dateText });
  });

  return subjects;
}

function parseFR2Date(dateStr: string): string | null {
  // "Diffusé le 01/07/2025"
  const match = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (match) {
    const [, day, month, year] = match;
    return `${year}-${month}-${day}`;
  }
  return null;
}

export async function scrapeFR2(pages: number): Promise<Conducteur> {
  // Step 1: collect JT listing URLs
  const listingUrls = Array.from({ length: pages }, (_, i) =>
    i === 0
      ? "https://www.francetvinfo.fr/replay-jt/france-2/20-heures/"
      : `https://www.francetvinfo.fr/replay-jt/france-2/20-heures/${i + 1}.html`
  );

  const allJtUrls: string[] = [];
  for (const url of listingUrls) {
    const html = await fetchHtml(url);
    allJtUrls.push(...getJtUrls(html));
  }

  // Step 2: fetch each JT and extract subjects (parallel batches of 5)
  const allSubjects: Subject[] = [];
  const batchSize = 5;
  for (let i = 0; i < allJtUrls.length; i += batchSize) {
    const batch = allJtUrls.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (jtUrl) => {
        const isoDate = parseDateFromJtUrl(jtUrl) ?? "";
        const html = await fetchHtml(jtUrl);
        return extractSubjects(html, isoDate);
      })
    );
    for (const subjects of results) allSubjects.push(...subjects);
  }

  // Group by date (prefer iso from URL, fallback to parsing the date text)
  const byDate: Record<string, Subject[]> = {};
  for (const subject of allSubjects) {
    const isoDate =
      parseFR2Date(subject.date) ??
      (subject.date.match(/^\d{4}-\d{2}-\d{2}$/) ? subject.date : null);
    if (!isoDate) continue;
    if (!byDate[isoDate]) byDate[isoDate] = [];
    byDate[isoDate].push(subject);
  }

  const dates = Object.keys(byDate).sort();
  return { dates, subjectsByDate: byDate };
}
