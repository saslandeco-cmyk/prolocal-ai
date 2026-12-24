"use client";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { Search, MapPin, ArrowRight, ChevronRight, X, TrendingUp, Loader2, LocateFixed } from "lucide-react";
import { DEFAULT_BANNERS } from "@/lib/defaultBanners";
import { getListingRank } from "@/lib/listingOrder";
import { useInView } from "@/lib/useInView";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { Professional } from "@/types";
import ProfessionalCard from "@/components/professional/ProfessionalCard";
import HeroPubSlideshow from "@/components/ui/HeroPubSlideshow";
import { CategoryIcon } from "@/lib/categoryIcons";

const MultiMap = dynamic(() => import("@/components/map/MultiMap"), { ssr: false });

export interface CategoryMeta {
  slug: string;
  category: string;          // libellé exact de la catégorie
  emoji: string;
  title: string;             // H1
  subtitle: string;          // hero subtitle
  seoTitle: string;          // H2 SEO section
  seoText: string[];         // paragraphs (HTML string)
  ctaText: string;           // bottom CTA description
  subcategories?: string[];  // libellés des sous-catégories (puces de filtre)
  demoPros: Omit<Professional, "createdAt" | "updatedAt">[];
}

interface Props {
  meta: CategoryMeta;
  /** Professionnels actifs de cette catégorie, déjà récupérés côté serveur
   *  (voir app/categories/[category]/page.tsx) — évite un aller-retour
   *  réseau non filtré vers /api/db/professionals à chaque visite. */
  initialPros: Professional[];
}

export default function CategoryPage({ meta, initialPros }: Props) {
  // Triés une seule fois à partir des données déjà filtrées côté serveur.
  const pros = useMemo(
    () => [...initialPros].sort((a, b) => getListingRank(a) - getListingRank(b)),
    [initialPros]
  );
  const [filtered, setFiltered]   = useState<Professional[]>(pros);
  const [query, setQuery]         = useState("");
  const [location, setLocation]   = useState("");
  const [suggestions, setSuggestions]         = useState<string[]>([]);
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const [showSug,  setShowSug]    = useState(false);
  const [showCity, setShowCity]   = useState(false);
  const [activeSub, setActiveSub] = useState<string | null>(null);
  const queryRef = useRef<HTMLDivElement>(null);
  const cityRef  = useRef<HTMLDivElement>(null);

  // Géolocalisation "Autour de moi"
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError,   setGeoError]   = useState("");
  const [userLat,    setUserLat]    = useState<number | null>(null);
  const [userLng,    setUserLng]    = useState<number | null>(null);
  const [radius,     setRadius]     = useState<number>(25);
  const [showRadius, setShowRadius] = useState(false);
  const radiusRef = useRef<HTMLDivElement>(null);

  const haversine = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat/2)**2 + Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLng/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  };

  const handleGeolocate = useCallback(() => {
    if (!navigator.geolocation) { setGeoError("Géolocalisation non supportée"); return; }
    setGeoLoading(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      pos => {
        setUserLat(pos.coords.latitude);
        setUserLng(pos.coords.longitude);
        setLocation("📍 Ma position");
        setGeoLoading(false);
        setShowRadius(true);
      },
      () => {
        setGeoError("Position non disponible");
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  const clearGeo = useCallback(() => {
    setUserLat(null);
    setUserLng(null);
    setLocation("");
    setShowRadius(false);
  }, []);

  const POPULAR_CAT = ["Artisan", "Boutique", "Devis gratuit", "Sur-mesure", "Livraison", "Local"];
  const LANDES_CITIES = [
    "Mont-de-Marsan","Dax","Biscarrosse","Capbreton","Hossegor",
    "Mimizan","Parentis-en-Born","Hagetmau","Tarnos","Soustons",
    "Morcenx","Aire-sur-l'Adour","Tartas","Labouheyre","Sabres",
    "Saint-Paul-lès-Dax","Tyrosse","Ondres","Soorts-Hossegor","Vieux-Boucau-les-Bains",
  ];

  // Resynchronise le filtre affiché si les professionnels fournis par le
  // serveur changent (navigation vers une autre catégorie).
  useEffect(() => { setFiltered(pros); }, [pros]);

  // Suggestions mots-clés
  useEffect(() => {
    if (!query.trim()) { setSuggestions([]); return; }
    const q = query.toLowerCase();
    const hits = new Set<string>();
    pros.forEach(p => {
      if ((p.companyName ?? "").toLowerCase().includes(q)) hits.add(p.companyName);
      (p.services || []).forEach(s => { if (s.toLowerCase().includes(q)) hits.add(s); });
    });
    POPULAR_CAT.forEach(k => { if (k.toLowerCase().includes(q)) hits.add(k); });
    setSuggestions(Array.from(hits).slice(0, 6));
  }, [query, pros]);

  // Suggestions villes
  useEffect(() => {
    if (!location.trim()) { setCitySuggestions([]); return; }
    const q = location.toLowerCase();
    setCitySuggestions(LANDES_CITIES.filter(c => c.toLowerCase().includes(q)).slice(0, 5));
  }, [location]);

  // Ferme dropdowns au clic extérieur
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!queryRef.current?.contains(e.target as Node)) setShowSug(false);
      if (!cityRef.current?.contains(e.target as Node))  setShowCity(false);
      if (!radiusRef.current?.contains(e.target as Node)) setShowRadius(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const applyFilter = useCallback((q: string, loc: string, sub: string | null) => {
    const qLow   = q.trim().toLowerCase();
    const locLow = loc.trim().toLowerCase();
    setFiltered(pros.filter(p => {
      const desc = (p.description ?? "").replace(/<[^>]*>/g, " ").toLowerCase();
      const svcs = (p.services || []).join(" ").toLowerCase();
      const matchQ = !qLow || (
        (p.companyName ?? "").toLowerCase().includes(qLow) ||
        (p.category ?? "").toLowerCase().includes(qLow) ||
        desc.includes(qLow) ||
        (p.city ?? "").toLowerCase().includes(qLow) ||
        svcs.includes(qLow)
      );
      // Géolocalisation active : filtre par distance plutôt que par texte
      const matchLoc = (userLat !== null && userLng !== null)
        ? (p.lat != null && p.lng != null && haversine(userLat, userLng, p.lat, p.lng) <= radius)
        : (!locLow || (
            (p.city ?? "").toLowerCase().includes(locLow) ||
            (p.postalCode ?? "").includes(locLow)
          ));
      const matchSub = !sub || p.subcategory === sub;
      return matchQ && matchLoc && matchSub;
    }).sort((a, b) => {
      // Tri par distance croissante quand la géolocalisation est active
      if (userLat !== null && userLng !== null && a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
        const dA = haversine(userLat, userLng, a.lat, a.lng);
        const dB = haversine(userLat, userLng, b.lat, b.lng);
        if (dA !== dB) return dA - dB;
      }
      return getListingRank(a) - getListingRank(b);
    }));
  }, [pros, userLat, userLng, radius]);

  // Le formulaire de recherche (texte + ville + "Autour de moi") cherche sur
  // tout le site plutôt que dans la seule catégorie courante — redirige vers
  // l'annuaire général (/annuaire, qui sait déjà traiter q/city/lat/lng/
  // radius, voir AnnuaireSearchClient.tsx) au lieu de filtrer `pros`, qui
  // n'a jamais que les professionnels de cette catégorie. Les puces de
  // sous-catégorie (handleSubClick, juste en dessous) restent inchangées :
  // elles continuent de filtrer localement cette page.
  //
  // Navigation complète (window.location) plutôt que router.push : une
  // transition côté client entre deux pages qui embarquent chacune leur
  // propre carte Leaflet (MultiMap) fait parfois échouer le nettoyage
  // interne de Leaflet (DOM réutilisé par React entre les deux arbres),
  // sans conséquence visible mais avec une erreur console — un rechargement
  // complet évite le problème à la racine.
  const goToSiteWideSearch = useCallback(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (userLat !== null && userLng !== null) {
      params.set("lat", String(userLat));
      params.set("lng", String(userLng));
      params.set("radius", String(radius));
    } else if (location.trim()) {
      params.set("city", location.trim());
    }
    window.location.href = `/annuaire${params.toString() ? `?${params.toString()}` : ""}`;
  }, [query, location, userLat, userLng, radius]);

  // Relance automatiquement la recherche dès que la géolocalisation est
  // acquise ou que le rayon est changé — sans ça, le bouton "Autour de moi"
  // semblait ne rien faire : il fallait deviner qu'il fallait aussi cliquer
  // sur "Rechercher" pour voir l'effet.
  const didMountGeo = useRef(false);
  useEffect(() => {
    if (!didMountGeo.current) { didMountGeo.current = true; return; }
    goToSiteWideSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLat, userLng, radius]);

  const handleSearch = useCallback((q: string) => {
    setQuery(q); // Saisie uniquement : la recherche ne part qu'au clic sur "Rechercher"
  }, []);

  const handleLocation = useCallback((loc: string) => {
    setLocation(loc); // Saisie uniquement : la recherche ne part qu'au clic sur "Rechercher"
    if (userLat !== null) { setUserLat(null); setUserLng(null); setShowRadius(false); }
  }, [userLat]);

  const runSearch = useCallback(() => {
    goToSiteWideSearch();
  }, [goToSiteWideSearch]);

  const handleSubClick = useCallback((sub: string) => {
    const next = activeSub === sub ? null : sub;
    setActiveSub(next);
    applyFilter(query, location, next);
  }, [applyFilter, query, location, activeSub]);

  const mapPros = pros.filter(p => p.lat && p.lng);
  // La carte (Leaflet, ~480ms de script sur mobile — voir l'audit Lighthouse
  // "bootup-time") n'est montée qu'à l'approche du viewport, pour ne pas
  // bloquer le fil principal dès le chargement de la page.
  const [mapRef, mapInView] = useInView<HTMLDivElement>();
  // Un simple `hidden`/`lg:hidden` ne suffit pas à lui seul à empêcher le
  // téléchargement de l'image sur l'autre format d'écran (voir
  // useIsDesktop.ts) — ce contenu n'est donc monté que du côté (mobile ou
  // desktop) confirmé par le viewport ; la classe CSS ne sert alors qu'à
  // éviter un flash d'une frame pendant la résolution côté client.
  const isDesktop = useIsDesktop();
  const diaporamaContent = (
    <>
      <HeroPubSlideshow
        category={meta.category}
        initialPros={initialPros}
        fallback={
          DEFAULT_BANNERS[meta.category] ? (
            <div className="relative rounded-2xl overflow-hidden shadow-2xl h-[400px]">
              <Image src={DEFAULT_BANNERS[meta.category]} alt={meta.category} fill sizes="600px" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              <div className="absolute bottom-4 right-4 bg-black/50 backdrop-blur-sm rounded-xl px-4 py-2.5 text-white text-center">
                <p className="text-2xl font-bold">{pros.length}</p>
                <p className="text-xs text-white/70">professionnel{pros.length > 1 ? "s" : ""}</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-6 h-[400px]">
              <div className="bg-white/10 backdrop-blur-sm rounded-3xl px-14 py-10 border border-white/20 flex flex-col items-center gap-4">
                <div className="select-none"><CategoryIcon label={meta.category} emoji={meta.emoji} size={96} className="text-white" /></div>
                <div className="text-center border-t border-white/20 pt-5 w-full">
                  <p className="text-5xl font-bold text-white">{pros.length}</p>
                  <p className="text-gray-300 text-sm mt-1">professionnel{pros.length > 1 ? "s" : ""} référencé{pros.length > 1 ? "s" : ""}</p>
                </div>
              </div>
              <p className="text-white/40 text-xs text-center max-w-xs">Mise à jour en temps réel · Landes (40)</p>
            </div>
          )
        }
      />
      <p className="text-xs text-white/50 text-center mt-3">
        Pour afficher votre fiche professionnelle dans ce diaporama, activez l&apos;option « Encart publicitaire » dans votre tableau de bord.
      </p>
    </>
  );

  // Contenu des listes déroulantes du formulaire de recherche, factorisé pour
  // être rendu deux fois (variante desktop ancrée sous son champ, variante
  // mobile ancrée sous toute la carte — voir le formulaire plus bas).
  const querySuggestionsContent = (
    <>
      {!query && <div className="px-4 pt-3 pb-1 flex items-center gap-1.5 text-xs text-gray-400 font-medium"><TrendingUp className="w-3.5 h-3.5" /> Recherches populaires</div>}
      {(query ? suggestions : POPULAR_CAT).map((s, i) => (
        <button key={i} type="button" onMouseDown={() => { handleSearch(s); setShowSug(false); }}
          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-landes-forest/5 text-left transition-colors">
          <Search className="w-3.5 h-3.5 text-landes-sage flex-shrink-0" />
          <span className="text-sm text-gray-700" dangerouslySetInnerHTML={{ __html: query ? s.replace(new RegExp(`(${query})`, "gi"), "<strong>$1</strong>") : s }} />
        </button>
      ))}
    </>
  );

  const citySuggestionsContent = (
    <>
      {citySuggestions.map((c, i) => (
        <button key={i} type="button" onMouseDown={() => { handleLocation(c); setShowCity(false); }}
          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-landes-forest/5 text-left transition-colors">
          <MapPin className="w-3.5 h-3.5 text-landes-sage flex-shrink-0" />
          <span className="text-sm text-gray-700" dangerouslySetInnerHTML={{ __html: c.replace(new RegExp(`(${location})`, "gi"), "<strong>$1</strong>") }} />
        </button>
      ))}
    </>
  );

  const radiusOptionsContent = (
    <>
      {[5, 10, 25, 50, 100].map(r => (
        <button
          key={r}
          type="button"
          onMouseDown={() => { setRadius(r); setShowRadius(false); }}
          className={`w-full text-left px-4 py-2.5 text-sm hover:bg-landes-forest/5 transition-colors ${radius === r ? "text-landes-forest font-semibold" : "text-gray-700"}`}
        >
          Dans un rayon de {r} km
        </button>
      ))}
      <button
        type="button"
        onMouseDown={clearGeo}
        className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors border-t border-gray-100"
      >
        Désactiver la géolocalisation
      </button>
    </>
  );

  return (
    <div className="bg-landes-cream min-h-screen">

      {/* ── HERO ── */}
      <section className="relative bg-landes-hero overflow-hidden">
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute top-10 left-10 w-64 h-64 rounded-full bg-white blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 rounded-full bg-landes-sky blur-3xl" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 lg:pt-10 pb-16 sm:pb-20 lg:pb-24">

          {/* Grille 2 colonnes : texte gauche / image droite */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-center mb-6 sm:mb-10">

            {/* LEFT — breadcrumb + badge + titre + sous-titre */}
            <div className="flex flex-col items-start w-full">
              {/* Breadcrumb */}
              <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-300 mb-4 sm:mb-5 overflow-x-auto no-scrollbar whitespace-nowrap w-full">
                <Link href="/" className="hover:text-white transition-colors flex-shrink-0">Accueil</Link>
                <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                <Link href="/categories" className="hover:text-white transition-colors flex-shrink-0">Catégories</Link>
                <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                <span className="text-landes-sand font-medium flex-shrink-0">{meta.category}</span>
              </nav>

              {/* Badge */}
              <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/20 text-white text-xs sm:text-sm px-3 sm:px-4 py-1.5 sm:py-2 rounded-full mb-4 sm:mb-6">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-landes-sand flex-shrink-0" />
                <span>Plateforme des professionnels landais — Département des Landes (40)</span>
              </div>

              {/* Titre */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight mb-3 sm:mb-4"
                dangerouslySetInnerHTML={{ __html: meta.title }} />

              {/* Diaporama — affiché ici (sous le titre) uniquement sur mobile/tablette ;
                  sur desktop il reste dans la colonne de droite ci-dessous. */}
              <div className="lg:hidden w-full mb-5 sm:mb-6">
                {!isDesktop && diaporamaContent}
              </div>

              <p className="text-gray-300 text-sm sm:text-base lg:text-lg mb-5 sm:mb-6">{meta.subtitle}</p>

              {/* Bouton Référencer */}
              <Link href="/inscription" className="btn-amber flex items-center justify-center gap-2 text-sm sm:text-base py-2.5 sm:py-3 px-5 sm:px-7 w-full sm:w-auto">
                Référencer mon activité <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              </Link>
            </div>

            {/* RIGHT — diaporama des encarts publicitaires ciblés de cette catégorie
                (ou image bannière par défaut / compteur si aucun encart actif).
                `min-h-[400px]` réserve la place immédiatement (évite un saut
                de mise en page desktop le temps que useIsDesktop se résolve) ;
                le contenu n'est monté qu'une fois le viewport desktop
                confirmé — un simple `hidden lg:block` ne suffit pas à
                empêcher le téléchargement de l'image sur mobile, voir
                useIsDesktop.ts. */}
            <div className="hidden lg:block min-h-[400px]">
              {isDesktop && diaporamaContent}
            </div>
          </div>

          {/* Formulaire pleine largeur sous la grille — déplacé sous la carte */}
        </div>

        <div className="absolute bottom-0 left-0 right-0 pointer-events-none">
          <svg viewBox="0 0 1440 50" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 50L1440 50L1440 15C1200 40 960 5 720 25C480 45 240 5 0 15L0 50Z" fill="#FAF7F0"/>
          </svg>
        </div>
      </section>

      {/* ── MAP ── */}
      <section className="bg-white py-8 sm:py-10 lg:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-4 sm:mb-6">
            <p className="text-sm font-semibold text-landes-sage uppercase tracking-wider mb-1">Carte interactive</p>
            <h2 className="text-xl sm:text-2xl font-bold text-landes-pine">
              Professionnels {meta.category} près de chez vous
            </h2>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">Cliquez sur un marqueur pour voir la fiche du professionnel</p>
          </div>
          <div ref={mapRef} className="card-map h-72 sm:h-96 lg:h-[460px]">
            {mapInView && mapPros.length > 0 ? (
              <MultiMap
                professionals={mapPros}
                onSelectPro={id =>
                  document.getElementById(`pro-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-50">
                <div className="text-center space-y-2">
                  <MapPin className="w-8 h-8 text-gray-300 mx-auto animate-pulse" />
                  <p className="text-sm text-gray-400">Chargement de la carte…</p>
                </div>
              </div>
            )}
          </div>

          {/* Formulaire de recherche — sous la carte */}
          <div className="mt-4 sm:mt-6">
            <form onSubmit={e => { e.preventDefault(); runSearch(); }} className="relative w-full bg-white rounded-2xl shadow-2xl overflow-visible">
              <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                <div className="flex-1 relative" ref={queryRef}>
                  <div className="flex items-center gap-2 sm:gap-3 px-4 py-3 sm:px-5 sm:py-4">
                    <Search className="w-4 h-4 sm:w-5 sm:h-5 text-landes-sage flex-shrink-0" />
                    <input type="text" value={query}
                      onChange={e => { handleSearch(e.target.value); setShowSug(true); }}
                      onFocus={() => setShowSug(true)}
                      placeholder="Métier, entreprise, service…"
                      className="w-full text-gray-800 placeholder-gray-400 text-sm sm:text-base focus:outline-none bg-transparent min-w-0"
                      autoComplete="off" />
                    {query && (
                      <button type="button" onClick={() => { handleSearch(""); setSuggestions([]); }}
                        className="text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {/* Sur desktop (sm:), champs côte à côte : la liste peut rester
                      ancrée sous son propre champ, elle ne recouvre jamais le
                      champ voisin. La variante mobile est plus bas (ancrée sous
                      toute la carte — voir commentaire à la fin du formulaire). */}
                  {showSug && (suggestions.length > 0 || !query) && (
                    <div className="hidden sm:block absolute top-full left-0 right-0 bg-white border border-gray-100 rounded-b-xl shadow-lg z-50 overflow-hidden">
                      {querySuggestionsContent}
                    </div>
                  )}
                </div>
                <div className="flex-1 relative" ref={cityRef}>
                  <div className="flex items-center gap-2 sm:gap-3 px-4 py-3 sm:px-5 sm:py-4">
                    <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-landes-sage flex-shrink-0" />
                    <input type="text" value={location}
                      onChange={e => { handleLocation(e.target.value); setShowCity(true); }}
                      onFocus={() => setShowCity(true)}
                      placeholder="Ville ou code postal…"
                      className="w-full text-gray-800 placeholder-gray-400 text-sm sm:text-base focus:outline-none bg-transparent min-w-0"
                      autoComplete="off" />
                    {location && (
                      <button type="button" onClick={() => { handleLocation(""); setShowCity(false); }}
                        className="text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {showCity && citySuggestions.length > 0 && (
                    <div className="hidden sm:block absolute top-full left-0 right-0 bg-white border border-gray-100 rounded-b-xl shadow-lg z-50 overflow-hidden">
                      {citySuggestionsContent}
                    </div>
                  )}
                </div>

                {/* Bouton Autour de moi */}
                <div className="relative flex-shrink-0" ref={radiusRef}>
                  {userLat === null ? (
                    <button
                      type="button"
                      onClick={handleGeolocate}
                      disabled={geoLoading}
                      title="Autour de moi"
                      className="flex items-center justify-center gap-1.5 px-4 py-3 sm:px-5 sm:py-4 text-sm text-landes-forest hover:bg-landes-forest/5 transition-colors whitespace-nowrap disabled:opacity-50 w-full sm:w-auto"
                    >
                      {geoLoading ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : <LocateFixed className="w-4 h-4 sm:w-5 sm:h-5" />}
                      <span className="hidden sm:inline">Autour de moi</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowRadius(!showRadius)}
                      className="flex items-center justify-center gap-1.5 px-4 py-3 sm:px-5 sm:py-4 text-sm text-landes-forest bg-landes-forest/5 whitespace-nowrap w-full sm:w-auto"
                    >
                      <LocateFixed className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{radius} km</span>
                    </button>
                  )}
                  {geoError && (
                    <p className="hidden sm:block absolute top-full left-0 mt-1 text-xs text-red-500 whitespace-nowrap">{geoError}</p>
                  )}
                  {showRadius && userLat !== null && (
                    <div className="hidden sm:block absolute top-full right-0 sm:left-0 mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-50 overflow-hidden min-w-[160px]">
                      {radiusOptionsContent}
                    </div>
                  )}
                </div>
                <button type="submit"
                  className="flex items-center justify-center gap-2 bg-landes-forest hover:bg-landes-pine text-white font-semibold text-sm sm:text-base px-6 py-3 sm:px-8 sm:py-4 transition-colors whitespace-nowrap rounded-b-2xl sm:rounded-b-none sm:rounded-r-2xl">
                  <Search className="w-4 h-4 sm:w-5 sm:h-5" /><span>Rechercher</span>
                </button>
              </div>

              {/* Variante mobile : sur l'affichage empilé (flex-col), une liste
                  ancrée sous son propre champ (comme ci-dessus) recouvrirait le
                  champ suivant — un tap y atterrit alors sur une suggestion au
                  lieu du champ visé, voire bloque le bouton "Rechercher" lui-même
                  si la liste de villes reste ouverte. On ancre donc ces listes
                  sous TOUTE la carte (plutôt que sous leur champ) sur mobile :
                  elles ne recouvrent alors plus jamais aucun champ voisin. */}
              {showSug && (suggestions.length > 0 || !query) && (
                <div className="sm:hidden absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-50 overflow-hidden">
                  {querySuggestionsContent}
                </div>
              )}
              {showCity && citySuggestions.length > 0 && (
                <div className="sm:hidden absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-50 overflow-hidden">
                  {citySuggestionsContent}
                </div>
              )}
              {geoError && (
                <p className="sm:hidden absolute top-full left-0 mt-1 text-xs text-red-500">{geoError}</p>
              )}
              {showRadius && userLat !== null && (
                <div className="sm:hidden absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-xl shadow-lg z-50 overflow-hidden">
                  {radiusOptionsContent}
                </div>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* ── SEARCH + LIST ── */}
      <section id="resultats" className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-12 scroll-mt-20">
        <div className="mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-5">
            <div>
              <p className="text-sm font-semibold text-landes-sage uppercase tracking-wider mb-1">Résultats</p>
              <h2 className="text-xl sm:text-2xl font-bold text-landes-pine">
                Professionnels {meta.category} dans les Landes
              </h2>
            </div>
            <Link
              href="/categories"
              className="flex-shrink-0 flex items-center justify-center gap-2 text-sm font-medium text-landes-forest border border-landes-sage/40 bg-white hover:bg-landes-forest hover:text-white hover:border-landes-forest px-4 py-2.5 rounded-xl transition-all w-full sm:w-auto"
            >
              <ChevronRight className="w-4 h-4 rotate-180" />
              Retour aux catégories
            </Link>
          </div>
          <p className="text-sm text-gray-500">
            {filtered.length} professionnel{filtered.length > 1 ? "s" : ""} trouvé{filtered.length > 1 ? "s" : ""}
            {activeSub && <span> en <strong className="text-landes-pine">{activeSub}</strong></span>}
          </p>

          {/* Boutons sous-catégories */}
          {meta.subcategories && meta.subcategories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible mt-4">
              {meta.subcategories.map(sub => (
                <button
                  key={sub}
                  onClick={() => handleSubClick(sub)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-all duration-200 flex-shrink-0 whitespace-nowrap ${
                    activeSub === sub
                      ? "bg-landes-forest text-white border-landes-forest"
                      : "bg-white text-gray-600 border-gray-200 hover:border-landes-sage hover:text-landes-forest"
                  }`}
                >
                  <span>{sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {pros.length === 0 ? (
          <div className="text-center py-16 card">
            <div className="text-5xl mb-4">🔍</div>
            <h3 className="font-bold text-landes-pine text-lg mb-2">
              Désolé, aucun professionnel ne s&apos;est encore inscrit dans cette catégorie
            </h3>
            <div className="mt-6 bg-landes-pine rounded-3xl p-6 sm:p-12 text-center text-white">
              <div className="mb-3 sm:mb-4 flex justify-center"><CategoryIcon label={meta.category} emoji={meta.emoji} size={36} className="text-white" /></div>
              <h2 className="text-xl sm:text-2xl font-bold mb-3">
                Vous exercez dans ce secteur dans les Landes&nbsp;?
              </h2>
              <p className="text-gray-300 mb-6 max-w-xl mx-auto text-sm leading-relaxed">
                {meta.ctaText}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link href="/inscription"
                  className="btn-amber flex items-center justify-center gap-2 py-3 px-8 w-full sm:w-auto">
                  Inscrire mon entreprise <ArrowRight className="w-5 h-5" />
                </Link>
              </div>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 card">
            <div className="text-5xl mb-4">🔍</div>
            <h3 className="font-bold text-landes-pine text-lg mb-2">Aucun résultat</h3>
            <p className="text-gray-500 text-sm mb-6">
              Aucun professionnel en {activeSub || meta.category} référencé pour le moment.
            </p>
            <button onClick={() => { setActiveSub(null); applyFilter(query, location, null); }} className="btn-secondary py-2.5 px-6 text-sm">
              Voir tous les professionnels
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(pro => (
              <div key={pro.id} id={`pro-${pro.id}`}>
                <ProfessionalCard pro={pro} />
              </div>
            ))}
          </div>
        )}

        {/* ── SEO TEXT ── */}
        <div className="mt-10 sm:mt-14 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-landes-pine">{meta.seoTitle}</h2>
          </div>
          <div className="prose prose-sm max-w-none text-gray-600 leading-relaxed space-y-4">
            {meta.seoText.map((para, i) => (
              <p key={i} dangerouslySetInnerHTML={{ __html: para }} />
            ))}
          </div>
          <div className="pt-2">
            <Link href="/inscription" className="btn-primary flex sm:inline-flex items-center justify-center gap-2 py-3 px-6 w-full sm:w-auto">
              Référencer mon activité <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </section>
    </div>
  );
}
