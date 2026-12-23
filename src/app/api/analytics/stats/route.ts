import { NextRequest, NextResponse } from "next/server";
import { dbGetVisitRowsByPro, dbGetClickCountsByPro, type VisitSource } from "@/lib/db/analytics";

const KPI_WINDOW_DAYS = 30; // fenêtre utilisée pour les KPI (today/thisWeek/thisMonth/total), fixe

/**
 * GET /api/analytics/stats?proId=X&days=7|30
 *
 * Statistiques serveur (visites + clics de contact) d'un professionnel,
 * consommées par l'onglet "Statistiques" du tableau de bord pro
 * (src/app/dashboard/StatsTab.tsx). Même forme que l'ancien
 * getStatsByPro() local (src/lib/storage.ts, aujourd'hui supprimé), avec
 * un champ `clicks` en plus.
 *
 * Les KPI (aujourd'hui / semaine / mois / total) sont toujours calculés sur
 * une fenêtre glissante de 30 jours, indépendamment du sélecteur 7/30 jours
 * — qui ne contrôle que la granularité du graphique "Visites par jour" en
 * dessous, exactement comme avant la migration.
 */
export async function GET(req: NextRequest) {
  const proId = req.nextUrl.searchParams.get("proId");
  if (!proId) {
    return NextResponse.json({ error: "Paramètre proId requis." }, { status: 400 });
  }
  const days = req.nextUrl.searchParams.get("days") === "7" ? 7 : 30;

  try {
    const [visits30, clicks] = await Promise.all([
      dbGetVisitRowsByPro(proId, KPI_WINDOW_DAYS),
      dbGetClickCountsByPro(proId, days),
    ]);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgoStr = (() => { const d = new Date(now); d.setDate(d.getDate() - 7); return d.toISOString().slice(0, 10); })();
    const periodCutoffStr = (() => { const d = new Date(now); d.setDate(d.getDate() - (days - 1)); return d.toISOString().slice(0, 10); })();

    const periodVisits = days === KPI_WINDOW_DAYS ? visits30 : visits30.filter(v => v.date >= periodCutoffStr);

    const dayMap: Record<string, number> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now); d.setDate(now.getDate() - i);
      dayMap[d.toISOString().slice(0, 10)] = 0;
    }
    periodVisits.forEach(v => { if (dayMap[v.date] !== undefined) dayMap[v.date]++; });
    const byDay = Object.entries(dayMap).map(([date, count]) => ({ date, visits: count }));

    const byHour = Array(24).fill(0);
    periodVisits.forEach(v => { byHour[v.hour]++; });

    const bySource: Record<VisitSource, number> = { direct: 0, search: 0, category: 0, map: 0 };
    periodVisits.forEach(v => { bySource[v.source]++; });

    return NextResponse.json({
      total: visits30.length,
      today: visits30.filter(v => v.date === todayStr).length,
      thisWeek: visits30.filter(v => v.date >= weekAgoStr).length,
      thisMonth: visits30.length,
      byDay, byHour, bySource, clicks,
    });
  } catch (err: any) {
    console.error("[api/analytics/stats] Erreur:", err);
    return NextResponse.json({ error: err.message || "Erreur lors de la lecture des statistiques." }, { status: 500 });
  }
}
