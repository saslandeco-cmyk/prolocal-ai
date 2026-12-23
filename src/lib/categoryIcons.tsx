import type { LucideIcon } from "lucide-react";
import {
  Croissant, Palette, Hammer, Sparkles, ShoppingBag, Home, Laptop,
  Wheat, UtensilsCrossed, HeartHandshake, Waves, Truck, Compass, TentTree,
  PartyPopper,
} from "lucide-react";

/**
 * Icônes lucide-react (déjà utilisées partout ailleurs sur le site) pour un
 * rendu plus réaliste qu'un emoji sur le front office. Clé = libellé exact
 * de la catégorie (voir CATEGORY_SLUGS dans lib/profileUrl.ts). Une
 * catégorie absente de cette liste (ex: ajoutée depuis l'admin sans icône
 * dédiée) retombe sur son emoji via <CategoryIcon> ci-dessous — jamais
 * d'icône manquante ni de rendu cassé.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Alimentation & Épicerie":   Croissant,
  "Artisanat & Métiers d'art": Palette,
  "Bâtiment & Travaux":        Hammer,
  "Beauté & Bien-être":        Sparkles,
  "Commerce & Vente":          ShoppingBag,
  "Culture & Élevage":         Wheat,
  "Evènement":                 PartyPopper,
  "Immobilier":                Home,
  "Informatique & Numérique":  Laptop,
  "Loisirs":                   TentTree,
  "Restauration":              UtensilsCrossed,
  "Services à la personne":    HeartHandshake,
  "Sport & Fitness":           Waves,
  "Tourisme":                  Compass,
  "Transport de personnes":    Truck,
};

interface CategoryIconProps {
  /** Libellé exact de la catégorie (ex: cat.label) */
  label: string;
  /** Emoji de repli (ex: cat.emoji), affiché si le libellé n'est pas reconnu */
  emoji: string;
  /** Taille en pixels, appliquée à l'icône comme à l'emoji de repli pour un rendu identique */
  size?: number;
  className?: string;
}

/** Icône d'une catégorie principale, avec repli automatique sur l'emoji. */
export function CategoryIcon({ label, emoji, size = 24, className }: CategoryIconProps) {
  const Icon = CATEGORY_ICONS[label];
  if (!Icon) {
    return <span className={className} style={{ fontSize: size, lineHeight: 1 }} aria-hidden="true">{emoji}</span>;
  }
  return <Icon size={size} className={className} aria-hidden="true" />;
}
