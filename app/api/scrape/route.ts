import { NextRequest, NextResponse } from "next/server";
import { scrapeTF1 } from "@/lib/scraper-tf1";
import { scrapeFR2 } from "@/lib/scraper-fr2";

export const maxDuration = 60; // seconds (requires Vercel Pro for >10s)

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const channel = searchParams.get("channel");
  const pages = Math.min(10, Math.max(1, parseInt(searchParams.get("pages") ?? "3", 10)));

  if (channel !== "tf1" && channel !== "fr2") {
    return NextResponse.json({ error: "channel must be tf1 or fr2" }, { status: 400 });
  }

  try {
    const conducteur = channel === "tf1" ? await scrapeTF1(pages) : await scrapeFR2(pages);
    return NextResponse.json(conducteur);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
