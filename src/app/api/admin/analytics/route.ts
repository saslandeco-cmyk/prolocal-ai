import { NextRequest, NextResponse } from "next/server";
import { dbGetAdminOverview } from "@/lib/db/analytics";

/**
 * GET /api/admin/analytics?days=7|30
 *
 * Vue d'ensemble admin : visites de fiche + clics de contact (Poser une
 * question / Appeler / WhatsApp / Email) pour tous les professionnels,
 * triée par visites décroissantes. Consommée par le nouvel onglet
 * "Statistiques" de l'admin (src/app/admin/page.tsx, AdminStatsManager).
 */
export async function GET(req: NextRequest) {
  const days = req.nextUrl.searchParams.get("days") === "7" ? 7 : 30;
  try {
    const stats = await dbGetAdminOverview(days);
    return NextResponse.json({ stats });
  } catch (err: any) {
    console.error("[api/admin/analytics] Erreur:", err);
    return NextResponse.json({ error: err.message || "Erreur lors de la lecture des statistiques." }, { status: 500 });
  }
}
