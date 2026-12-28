/**
 * Tarification utilisée pour construire les sessions Stripe Checkout.
 * Centralisé côté serveur pour ne jamais faire confiance aux montants
 * envoyés par le client (sécurité : le prix facturé doit toujours être
 * déterminé côté serveur, jamais par le navigateur).
 */

export type Cadence = "month";

export interface CheckoutItem {
  id: string;
  name: string;
  /** Montant en centimes d'euro */
  unitAmount: number;
  cadence: Cadence | "once";
  /** Texte descriptif affiché aux professionnels (dashboard, inscription) */
  description?: string;
  /**
   * ID de produit Stripe fixe et déterministe. L'API Stripe Subscriptions
   * (items[] et add_invoice_items[]) n'accepte pas la création de produit
   * à la volée (product_data) comme le fait Checkout Session — elle exige
   * un `product` déjà existant. On utilise donc un ID fixe par article du
   * catalogue, créé automatiquement au premier usage puis réutilisé.
   */
  stripeProductId: string;
}

// Formules (abonnement mensuel)
export const PLAN_PRICES: Record<string, CheckoutItem> = {
  premium: { id: "premium", name: "Formule Premium", unitAmount: 900,  cadence: "month", stripeProductId: "prolocal_plan_premium" },
  gold:    { id: "gold",    name: "Formule Gold",     unitAmount: 2900, cadence: "month", stripeProductId: "prolocal_plan_gold" },
};
