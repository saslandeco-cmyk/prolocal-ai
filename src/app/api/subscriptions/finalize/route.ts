import { NextRequest, NextResponse } from "next/server";
import { stripe, isStripeConfigured, getOrCreateProduct } from "@/lib/stripeServer";
import { PLAN_PRICES } from "@/lib/pricing";
import { dbGetProfessionalById } from "@/lib/db/professionals";
import { notifyAdmin } from "@/lib/notifyAdmin";

function formatEuros(cents: number): string {
  return `${(cents / 100).toFixed(2)} €`;
}

/**
 * Cherche, parmi les abonnements actifs DE CE CLIENT STRIPE PRÉCIS, celui
 * qui contient déjà ce produit — via subscriptions.list (API directe,
 * fortement cohérente), jamais via customers/subscriptions.search (API de
 * recherche, cohérence différée de plusieurs secondes à minutes chez
 * Stripe). Protège contre la création d'un second abonnement en double si
 * cette route est rappelée pour le même client (ex : l'inscription a été
 * interrompue juste après un premier appel réussi — page fermée, réseau
 * coupé — et le visiteur réessaie).
 */
async function findExistingActiveSubscriptionForProduct(customerId: string, productId: string): Promise<string | null> {
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 100 });
  for (const sub of subs.data) {
    if (sub.items.data.some(li => li.price.product === productId)) return sub.id;
  }
  return null;
}

/**
 * POST /api/subscriptions/finalize
 *
 * À appeler juste après la confirmation réussie du SetupIntent renvoyé par
 * /api/subscriptions/create. Utilise la carte tout juste enregistrée pour
 * créer un abonnement dédié à la formule demandée.
 *
 * Body attendu :
 * { customerId: string, paymentMethodId: string, planId?: string }
 */
export async function POST(req: NextRequest) {
  if (!isStripeConfigured) {
    return NextResponse.json({ error: "Stripe n'est pas configuré." }, { status: 500 });
  }

  try {
    const { customerId, paymentMethodId, planId, proId, companyName } = await req.json();

    if (!customerId || !paymentMethodId) {
      return NextResponse.json({ error: "customerId ou paymentMethodId manquant." }, { status: 400 });
    }
    if (!planId) {
      return NextResponse.json({ error: "Aucun élément à créer." }, { status: 400 });
    }

    // Attache la carte comme moyen de paiement par défaut du client
    await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId }).catch(() => {
      // Déjà attachée à ce client — pas bloquant
    });
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });

    const result: { planSubscriptionId?: string } = {};
    // Lignes lisibles de ce qui vient d'être payé, pour la notification
    // interne envoyée en fin de route — jamais utilisées pour la logique
    // de paiement elle-même (purement informatif).
    const purchaseSummaryLines: string[] = [];

    // ── Abonnement dédié à la formule seule ──
    if (planId && PLAN_PRICES[planId]) {
      const item = PLAN_PRICES[planId];
      const productId = await getOrCreateProduct(item.stripeProductId, item.name);
      const existingSubId = await findExistingActiveSubscriptionForProduct(customerId, productId);
      if (existingSubId) {
        // Déjà actif pour ce client (ex : appel précédent de cette route déjà
        // abouti, inscription relancée après interruption) — on le réutilise
        // au lieu d'en créer un second.
        result.planSubscriptionId = existingSubId;
      } else {
        const sub = await stripe.subscriptions.create({
          customer: customerId,
          items: [{
            price_data: { currency: "eur", unit_amount: item.unitAmount, recurring: { interval: "month" }, product: productId },
            quantity: 1,
          }],
          default_payment_method: paymentMethodId,
          payment_settings: { save_default_payment_method: "on_subscription" },
          metadata: { type: "plan", planId },
        });
        result.planSubscriptionId = sub.id;
      }
      purchaseSummaryLines.push(`Formule : ${item.name} (${formatEuros(item.unitAmount)}/mois)`);
    }

    // Notification interne — attendue avant de répondre (voir la même
    // remarque dans send-registration-confirmation/route.ts sur les
    // fonctions serverless) ; un échec ne remet jamais en cause le paiement,
    // déjà effectué à ce stade.
    if (purchaseSummaryLines.length > 0) {
      const displayName = companyName
        || (proId ? (await dbGetProfessionalById(proId).catch(() => null))?.companyName : null)
        || `client Stripe ${customerId}`;
      await notifyAdmin(
        `Nouveau paiement — ${displayName}`,
        `Un paiement vient d'être effectué sur Prolocal-Landes.

Professionnel : ${displayName}
${purchaseSummaryLines.join("\n")}`
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    console.error("[api/subscriptions/finalize] Erreur:", err);
    return NextResponse.json({ error: err.message || "Erreur lors de la finalisation du paiement." }, { status: 500 });
  }
}
