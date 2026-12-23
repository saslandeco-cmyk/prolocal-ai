import { NextRequest, NextResponse } from "next/server";
import { dbGetAdminOverview, dbGetVisitsTimeSeries, dbGetClicksTimeSeries, type Granularity, type ClickCanal } from "@/lib/db/analytics";

/** Granularité déduite de l'écart entre les deux dates — évite un graphique à des centaines de points. */
function pickGranularity(from: Date, to: Date): Granularity {
  const spanDays = (to.getTime() - from.getTime()) / 86_400_000;
  if (spanDays <= 31) return "day";
  if (spanDays <= 730) return "month";
  return "year";
}

function formatBucket(date: Date, granularity: Granularity): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (granularity === "year") return String(y);
  if (granularity === "month") return `${y}-${m}`;
  return `${y}-${m}-${d}`;
}

/** Liste complète des buckets attendus entre from (inclus) et to (exclu) — pour zéro-remplir les trous. */
function generateBuckets(from: Date, to: Date, granularity: Granularity): string[] {
  const buckets: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  while (cursor < to) {
    buckets.push(formatBucket(cursor, granularity));
    if (granularity === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (granularity === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
  }
  return buckets;
}

/**
 * GET /api/admin/analytics?from=ISO&to=ISO
 *
 * Vue d'ensemble admin : visites de fiche + clics de contact (Poser une
 * question / Appeler / WhatsApp / Email) pour tous les professionnels, plus
 * les séries temporelles qui alimentent les graphiques du nouvel onglet
 * "Statistiques" (src/app/admin/page.tsx, AdminStatsManager). La granularité
 * (jour/mois/année) est déduite de l'écart entre `from` et `to`.
 */
export async function GET(req: NextRequest) {
  const fromParam = req.nextUrl.searchParams.get("from");
  const toParam = req.nextUrl.searchParams.get("to");

  const to = toParam ? new Date(toParam) : new Date();
  const from = fromParam ? new Date(fromParam) : new Date(to.getTime() - 30 * 86_400_000);

  if (isNaN(from.getTime()) || isNaN(to.getTime()) || from >= to) {
    return NextResponse.json({ error: "Paramètres from/to invalides." }, { status: 400 });
  }

  const granularity = pickGranularity(from, to);

  try {
    const [overview, visitsRaw, clicksRaw] = await Promise.all([
      dbGetAdminOverview(from, to),
      dbGetVisitsTimeSeries(from, to, granularity),
      dbGetClicksTimeSeries(from, to, granularity),
    ]);

    const buckets = generateBuckets(from, to, granularity);

    const visitsByBucket = new Map(visitsRaw.map(r => [r.bucket, r.count]));
    const visits = buckets.map(bucket => ({ bucket, count: visitsByBucket.get(bucket) || 0 }));

    const clicksByBucket = new Map<string, Record<ClickCanal, number>>();
    clicksRaw.forEach(r => {
      const entry = clicksByBucket.get(r.bucket) || { question: 0, appel: 0, whatsapp: 0, email: 0 };
      entry[r.canal] = r.count;
      clicksByBucket.set(r.bucket, entry);
    });
    const clicks = buckets.map(bucket => ({
      bucket,
      ...(clicksByBucket.get(bucket) || { question: 0, appel: 0, whatsapp: 0, email: 0 }),
    }));

    return NextResponse.json({ overview, timeSeries: { visits, clicks }, granularity });
  } catch (err: any) {
    console.error("[api/admin/analytics] Erreur:", err);
    return NextResponse.json({ error: err.message || "Erreur lors de la lecture des statistiques." }, { status: 500 });
  }
}
