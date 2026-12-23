import type { Metadata } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import ScrollToTop from "@/components/layout/ScrollToTop";
import CookieConsent from "@/components/ui/CookieConsent";

// Remplace l'ancien `@import url(fonts.googleapis.com/...)` dans globals.css
// (chaîne de requêtes bloquant le rendu : HTML → CSS → CSS distant → police
// distante — identifiée comme la cause principale du retard de peinture du
// texte, plus grand élément visible sur mobile où le diaporama hero est
// masqué par `hidden lg:block`).
//
// Fichier vendu directement dans le dépôt (next/font/local) plutôt que
// next/font/google : ce dernier télécharge la police depuis Google Fonts au
// moment du build, une dépendance réseau qui a fait échouer un déploiement
// Vercel (timeout/erreur réseau vers fonts.gstatic.com pendant le build,
// aucun rapport avec le code applicatif). Le fichier ci-dessous est le même
// woff2 variable (300 à 700, subset latin) que servait next/font/google —
// aucun changement visuel, juste plus de dépendance réseau au build.
const inter = localFont({
  src: "./fonts/InterVariable-latin.woff2",
  weight: "300 700",
  display: "swap",
  variable: "--font-inter",
});

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://www.prolocal-landes.fr";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "Prolocal-landes.fr — Plateforme des professionnels landais",
    template: "%s",
  },
  description: "Trouvez tous les professionnels et commerçants du département des Landes (40). Plateforme locale avec géolocalisation.",
  openGraph: {
    siteName: "Prolocal-Landes",
    locale: "fr_FR",
    type: "website",
    images: [{ url: "/logo.jpg", width: 1254, height: 1254, alt: "Prolocal-Landes" }],
  },
  twitter: { card: "summary_large_image" },
  // Balises géo classiques pour le référencement local (SEO local historique,
  // toujours reconnues par certains outils/annuaires) — centrées sur le
  // département des Landes.
  other: {
    "geo.region": "FR-40",
    "geo.placename": "Landes",
    "geo.position": "43.8914;-0.5006", // Mont-de-Marsan, préfecture du département
    ICBM: "43.8914, -0.5006",
  },
};

// Identité de l'entreprise éditrice — adresse réelle, cohérente avec les
// mentions légales du site (voir /mentions-legales).
const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${baseUrl}/#organization`,
  name: "Prolocal-Landes",
  legalName: "Sébastien MURATET - Webmaster Landes - Landeco",
  url: baseUrl,
  logo: `${baseUrl}/logo.jpg`,
  description: "Plateforme des professionnels et commerçants du département des Landes (40).",
  address: {
    "@type": "PostalAddress",
    streetAddress: "6 rue de l'hopital",
    addressLocality: "Dax",
    postalCode: "40100",
    addressRegion: "Nouvelle-Aquitaine",
    addressCountry: "FR",
  },
  areaServed: { "@type": "AdministrativeArea", name: "Landes" },
  email: "contact@prolocal-landes.fr",
};

// Permet à Google d'afficher une barre de recherche directement dans les
// résultats (sitelinks search box) pour les recherches sur le nom du site.
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${baseUrl}/#website`,
  name: "Prolocal-Landes",
  url: baseUrl,
  publisher: { "@id": `${baseUrl}/#organization` },
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${baseUrl}/annuaire?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={inter.variable}>
      <body className="bg-landes-cream min-h-screen flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <ScrollToTop />
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        {/* Statistiques de visite (pages vues, visiteurs) et performances
            réelles (LCP/TBT/CLS côté visiteurs) — sans cookie ni stockage
            local, donc sans bannière de consentement requise. Ne collecte
            réellement qu'une fois "Web Analytics" / "Speed Insights" activés
            dans Vercel Dashboard → projet → onglet Analytics. */}
        <Analytics />
        <SpeedInsights />
        {/* Google Analytics (GA4) — chargé uniquement après consentement
            explicite du visiteur (cookies non strictement nécessaires,
            contrairement aux deux ci-dessus) : voir CookieConsent.tsx. */}
        <CookieConsent />
      </body>
    </html>
  );
}
