import { sql, isDbConfigured } from "./client";
import { dbGetAllProfessionals } from "./professionals";

/**
 * Couche d'accès aux données — statistiques de visites de fiches
 * professionnelles (table `visits`) et de clics de contact.
 *
 * Les clics de contact (Appeler/WhatsApp/Email/Poser une question) ne sont
 * volontairement PAS stockés ici : ils existent déjà dans la table
 * `demandes` (colonne canal), alimentée par src/app/api/demandes/route.ts
 * à chaque clic (voir logContact() dans ProfessionalProfileView.tsx). Ce
 * module se contente de les agréger en lecture, sans dupliquer la donnée.
 */

export type VisitSource = "direct" | "search" | "category" | "map";
export type ClickCanal = "question" | "appel" | "whatsapp" | "email";

const CLICK_CANALS: ClickCanal[] = ["question", "appel", "whatsapp", "email"];

export async function dbRecordVisit(proId: string, source: VisitSource): Promise<void> {
  if (!isDbConfigured) return;
  await sql`INSERT INTO visits (pro_id, source) VALUES (${proId}, ${source})`;
}

/** Lignes brutes d'un pro sur la période — réduites en JS côté appelant (voir api/analytics/stats). */
export async function dbGetVisitRowsByPro(proId: string, days: number): Promise<{ date: string; hour: number; source: VisitSource }[]> {
  if (!isDbConfigured) return [];
  const { rows } = await sql`
    SELECT to_char(created_at, 'YYYY-MM-DD') AS date,
           EXTRACT(hour FROM created_at)::int AS hour,
           source
    FROM visits
    WHERE pro_id = ${proId} AND created_at >= now() - (${days} * interval '1 day')
  `;
  return rows.map(r => ({ date: r.date, hour: r.hour, source: r.source as VisitSource }));
}

function emptyClickCounts(): Record<ClickCanal, number> {
  return { question: 0, appel: 0, whatsapp: 0, email: 0 };
}

export async function dbGetClickCountsByPro(proId: string, days: number): Promise<Record<ClickCanal, number>> {
  const counts = emptyClickCounts();
  if (!isDbConfigured) return counts;
  const { rows } = await sql`
    SELECT canal, COUNT(*)::int AS count
    FROM demandes
    WHERE pro_id = ${proId} AND canal = ANY(${CLICK_CANALS}) AND created_at >= now() - (${days} * interval '1 day')
    GROUP BY canal
  `;
  rows.forEach(r => { counts[r.canal as ClickCanal] = r.count; });
  return counts;
}

export interface AdminProStats {
  proId: string;
  companyName: string;
  category: string;
  plan: string;
  status: string;
  visits: number;
  clicks: Record<ClickCanal, number>;
}

/**
 * Vue d'ensemble admin : visites + clics par professionnel sur la période,
 * triée par visites décroissantes. Deux agrégations SQL simples (visites,
 * clics) plutôt qu'une grosse jointure — plus lisible, volumétrie modeste.
 */
export async function dbGetAdminOverview(days: number): Promise<AdminProStats[]> {
  if (!isDbConfigured) return [];

  const [professionals, visitRows, clickRows] = await Promise.all([
    dbGetAllProfessionals(),
    sql`
      SELECT pro_id, COUNT(*)::int AS count
      FROM visits
      WHERE created_at >= now() - (${days} * interval '1 day')
      GROUP BY pro_id
    `.then(r => r.rows),
    sql`
      SELECT pro_id, canal, COUNT(*)::int AS count
      FROM demandes
      WHERE canal = ANY(${CLICK_CANALS}) AND created_at >= now() - (${days} * interval '1 day')
      GROUP BY pro_id, canal
    `.then(r => r.rows),
  ]);

  const visitsByPro = new Map<string, number>(visitRows.map((r: any) => [r.pro_id, r.count]));
  const clicksByPro = new Map<string, Record<ClickCanal, number>>();
  clickRows.forEach((r: any) => {
    const entry = clicksByPro.get(r.pro_id) || emptyClickCounts();
    entry[r.canal as ClickCanal] = r.count;
    clicksByPro.set(r.pro_id, entry);
  });

  return professionals
    .map(pro => ({
      proId: pro.id,
      companyName: pro.companyName,
      category: pro.category,
      plan: pro.plan,
      status: pro.status,
      visits: visitsByPro.get(pro.id) || 0,
      clicks: clicksByPro.get(pro.id) || emptyClickCounts(),
    }))
    .sort((a, b) => b.visits - a.visits);
}
