import { NextRequest, NextResponse } from "next/server";
import { dbRecordVisit, type VisitSource } from "@/lib/db/analytics";
import { isBotUserAgent } from "@/lib/isBot";
import { isRateLimited, getClientIp } from "@/lib/rateLimit";

const VALID_SOURCES: VisitSource[] = ["direct", "search", "category", "map"];
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

/**
 * POST /api/analytics/visit
 *
 * Enregistre une visite de fiche professionnelle (table `visits`). Appelée
 * en tâche de fond depuis ProfessionalProfileView.tsx, dédupliquée côté
 * client (sessionStorage, une fois par heure et par fiche) avant l'appel —
 * ne doit jamais bloquer ni ralentir la navigation du visiteur : répond
 * toujours `{ ok: true }`, erreurs avalées silencieusement.
 */
export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get("user-agent") || "";
    if (isBotUserAgent(ua)) {
      return NextResponse.json({ ok: true });
    }

    const ip = getClientIp(req);
    if (isRateLimited(`analytics-visit:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS)) {
      return NextResponse.json({ ok: true });
    }

    const body = await req.json().catch(() => ({}));
    const proId = typeof body.proId === "string" ? body.proId : "";
    const source: VisitSource = VALID_SOURCES.includes(body.source) ? body.source : "direct";
    if (!proId) {
      return NextResponse.json({ ok: true });
    }

    await dbRecordVisit(proId, source);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("[api/analytics/visit] Erreur:", err);
    return NextResponse.json({ ok: true });
  }
}
