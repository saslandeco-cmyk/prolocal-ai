"use client";
import HeroPubSlideshow from "./HeroPubSlideshow";
import { useIsDesktop } from "@/lib/useIsDesktop";
import type { Professional } from "@/types";

interface Props {
  initialPros: Professional[];
  /**
   * Quel format d'écran doit monter ce composant : "desktop" (colonne de
   * droite du hero) ou "mobile" (juste sous le badge, colonne de gauche).
   * La page d'accueil (composant serveur) rend les deux emplacements à la
   * fois ; chaque instance ne monte réellement le diaporama que si son
   * `mode` correspond au viewport confirmé côté client — jamais les deux.
   */
  mode: "desktop" | "mobile";
}

/**
 * Enveloppe HeroPubSlideshow pour la page d'accueil (seule page où il est
 * appelé depuis un composant serveur, qui ne peut pas utiliser de hook
 * directement). Un simple `hidden`/`lg:hidden` posé par la page appelante
 * ne suffit pas à lui seul à empêcher le montage du composant ni le
 * téléchargement de son image sur l'autre format d'écran (vérifié par
 * capture réseau, voir useIsDesktop.ts) — il n'est donc monté ici que du
 * côté confirmé par le viewport, la classe CSS ne servant alors qu'à
 * éviter un flash d'une frame pendant la résolution côté client.
 */
export default function HeroPubSlideshowGate({ initialPros, mode }: Props) {
  const isDesktop = useIsDesktop();
  const shouldRender = mode === "desktop" ? isDesktop : !isDesktop;
  if (!shouldRender) return null;
  return (
    <>
      <HeroPubSlideshow initialPros={initialPros} />
      <p className="text-xs text-white/50 text-center mt-3">
        Pour afficher votre fiche professionnelle dans ce diaporama, activez l&apos;option « Encart publicitaire » dans votre tableau de bord.
      </p>
    </>
  );
}
