import * as cheerio from "cheerio";
import type { Subject, Conducteur } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const FRENCH_MONTHS: Record<string, string> = {
  "janv.": "01",
  "févr.": "02",
  mars: "03",
  "avr.": "04",
  mai: "05",
  juin: "06",
  "juil.": "07",
  août: "08",
  "sept.": "09",
  "oct.": "10",
  "nov.": "11",
  "déc.": "12",
};

function parseFrenchDate(dateStr: string): string | null {
  // Format: "18 mars 2026 à 19:57"
  const match = dateStr.match(/(\d+)\s+(\S+\.?)\s+(\d{4})/);
  if (!match) return null;
  const [, day, monthFr, year] = match;
  const month = FRENCH_MONTHS[monthFr];
  if (!month) return null;
  return `${year}-${month}-${day.padStart(2, "0")}`;
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function extractSubjects(html: string): Subject[] {
  const $ = cheerio.load(html);
  const subjects: Subject[] = [];

  $("article").each((_, el) => {
    // Link: first <a> with an href pointing to a video page
    const linkEl = $(el).find("a[href*='/jt-20h/videos/']").first();
    const href = linkEl.attr("href");

    // Title: span.headline-6 inside the article
    const titre = $(el).find("span.headline-6").first().text().trim();

    // Date: span with class text-secondary
    const dateText = $(el).find("span.text-secondary").first().text().trim();

    // Duration: div[aria-label] containing duration, prefer the lg:hidden one
    const durationEl = $(el)
      .find("div[aria-label]")
      .filter((_, d) => /\d+m\d+|\d+ minute/.test($(d).attr("aria-label") ?? ""))
      .first();
    const duree = durationEl.text().trim() || undefined;

    if (!titre || !href) return;

    subjects.push({
      titre,
      url: "https://www.tf1.fr" + href,
      date: dateText,
      duree,
    });
  });

  return subjects;
}

export async function scrapeTF1(pages: number): Promise<Conducteur> {
  const urls = Array.from({ length: pages }, (_, i) =>
    i === 0
      ? "https://www.tf1.fr/tf1/jt-20h/videos/extract"
      : `https://www.tf1.fr/tf1/jt-20h/videos/extract/${i + 1}`
  );

  const allSubjects: Subject[] = [];
  for (const url of urls) {
    const html = await fetchHtml(url);
    allSubjects.push(...extractSubjects(html));
  }

  // Deduplicate by URL, group by date
  const seen = new Set<string>();
  const byDate: Record<string, Subject[]> = {};
  for (const subject of allSubjects) {
    if (seen.has(subject.url)) continue;
    seen.add(subject.url);

    const isoDate = parseFrenchDate(subject.date);
    if (!isoDate) continue;
    if (!byDate[isoDate]) byDate[isoDate] = [];
    byDate[isoDate].push(subject);
  }

  const dates = Object.keys(byDate).sort();
  return { dates, subjectsByDate: byDate };
}
