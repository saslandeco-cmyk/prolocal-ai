"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, MapPin, X, Loader2, LocateFixed } from "lucide-react";

const LANDES_CITIES = [
  "Mont-de-Marsan", "Dax", "Biscarrosse", "Capbreton", "Hossegor",
  "Mimizan", "Parentis-en-Born", "Hagetmau", "Tarnos", "Soustons",
  "Morcenx", "Aire-sur-l'Adour", "Tartas", "Labouheyre", "Sabres",
  "Saint-Paul-lès-Dax", "Tyrosse", "Ondres", "Soorts-Hossegor", "Vieux-Boucau-les-Bains",
];

/**
 * Bandeau de recherche "site entier" (redirige vers /annuaire), réutilisé sur
 * les pages où aucune liste locale de professionnels n'est disponible pour
 * alimenter des suggestions (contrairement à CategoryPage/SubcategoryPage).
 * Mêmes mécaniques mobile que ces deux pages : les listes déroulantes restent
 * ancrées sous leur champ en desktop (côte à côte, jamais de recouvrement),
 * mais sous toute la carte en mobile (champs empilés) pour ne jamais
 * recouvrir un champ voisin ni le bouton "Rechercher".
 */
export default function ProfileSearchBar() {
  const [query, setQuery]       = useState("");
  const [location, setLocation] = useState("");
  const [showCity, setShowCity] = useState(false);
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const cityRef = useRef<HTMLDivElement>(null);

  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError]     = useState("");
  const [userLat, setUserLat]       = useState<number | null>(null);
  const [userLng, setUserLng]       = useState<number | null>(null);
  const [radius, setRadius]         = useState<number>(25);
  const [showRadius, setShowRadius] = useState(false);
  const radiusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!cityRef.current?.contains(e.target as Node))   setShowCity(false);
      if (!radiusRef.current?.contains(e.target as Node)) setShowRadius(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!location.trim()) { setCitySuggestions([]); return; }
    const q = location.toLowerCase();
    setCitySuggestions(LANDES_CITIES.filter(c => c.toLowerCase().includes(q)).slice(0, 5));
  }, [location]);

  // Construit l'URL /annuaire à partir des champs actuels, avec la
  // possibilité de forcer explicitement lat/lng/radius/location — nécessaire
  // pour relancer la recherche immédiatement après un setUserLat/setRadius
  // (l'état React n'est pas encore à jour de façon synchrone à cet instant).
  const buildSearchUrl = useCallback((overrides?: { lat?: number | null; lng?: number | null; radius?: number; location?: string }) => {
    const lat      = overrides?.lat      !== undefined ? overrides.lat      : userLat;
    const lng      = overrides?.lng      !== undefined ? overrides.lng      : userLng;
    const rad      = overrides?.radius   !== undefined ? overrides.radius   : radius;
    const loc      = overrides?.location !== undefined ? overrides.location : location;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (lat != null && lng != null) {
      params.set("lat", String(lat));
      params.set("lng", String(lng));
      params.set("radius", String(rad));
    } else if (loc.trim()) {
      params.set("city", loc.trim());
    }
    return `/annuaire${params.toString() ? `?${params.toString()}` : ""}`;
  }, [query, location, userLat, userLng, radius]);

  const runSearch = useCallback(() => {
    window.location.href = buildSearchUrl();
  }, [buildSearchUrl]);

  // Relance automatiquement la recherche dès que la géolocalisation est
  // acquise, que le rayon est changé, ou qu'elle est désactivée — sans ça,
  // le bouton "Autour de moi" semblait ne rien faire. Appelé directement
  // depuis chaque interaction (plutôt qu'un effet qui observerait userLat/
  // userLng/radius) : un effet "relance sauf au premier montage" dépend d'un
  // ref pour ignorer son déclenchement initial, ce qui ne tient pas sous le
  // double-appel des effets de React en développement (StrictMode) quand le
  // composant est monté après coup (ici, à l'ouverture du bandeau) plutôt
  // qu'au chargement de la page — le ref perd alors sa valeur de garde et la
  // recherche partait à vide dès l'ouverture du bandeau.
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
        window.location.href = buildSearchUrl({ lat: pos.coords.latitude, lng: pos.coords.longitude, radius });
      },
      () => { setGeoError("Position non disponible"); setGeoLoading(false); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [buildSearchUrl, radius]);

  const clearGeo = useCallback(() => {
    setUserLat(null);
    setUserLng(null);
    setLocation("");
    setShowRadius(false);
    window.location.href = buildSearchUrl({ lat: null, lng: null, location: "" });
  }, [buildSearchUrl]);

  const selectRadius = useCallback((r: number) => {
    setRadius(r);
    setShowRadius(false);
    window.location.href = buildSearchUrl({ radius: r });
  }, [buildSearchUrl]);

  const handleLocation = useCallback((loc: string) => {
    setLocation(loc);
    if (userLat !== null) { setUserLat(null); setUserLng(null); setShowRadius(false); }
  }, [userLat]);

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
        <button key={r} type="button" onMouseDown={() => selectRadius(r)}
          className={`w-full text-left px-4 py-2.5 text-sm hover:bg-landes-forest/5 transition-colors ${radius === r ? "text-landes-forest font-semibold" : "text-gray-700"}`}>
          Dans un rayon de {r} km
        </button>
      ))}
      <button type="button" onMouseDown={clearGeo}
        className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors border-t border-gray-100">
        Désactiver la géolocalisation
      </button>
    </>
  );

  return (
    <form onSubmit={e => { e.preventDefault(); runSearch(); }} className="relative w-full bg-white rounded-2xl shadow-2xl overflow-visible">
      <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
        <div className="flex-1 relative">
          <div className="flex items-center gap-2 sm:gap-3 px-4 py-3 sm:px-5 sm:py-4">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-landes-sage flex-shrink-0" />
            <input type="text" value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Métier, entreprise, service…"
              className="w-full text-gray-800 placeholder-gray-400 text-sm sm:text-base focus:outline-none bg-transparent min-w-0"
              autoComplete="off" />
            {query && (
              <button type="button" onClick={() => setQuery("")}
                className="text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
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
          {/* Desktop : champs côte à côte, la liste reste ancrée sous son
              propre champ. Variante mobile ancrée sous toute la carte plus bas. */}
          {showCity && citySuggestions.length > 0 && (
            <div className="hidden sm:block absolute top-full left-0 right-0 bg-white border border-gray-100 rounded-b-xl shadow-lg z-50 overflow-hidden">
              {citySuggestionsContent}
            </div>
          )}
        </div>

        {/* Bouton Autour de moi */}
        <div className="relative flex-shrink-0" ref={radiusRef}>
          {userLat === null ? (
            <button type="button" onClick={handleGeolocate} disabled={geoLoading} title="Autour de moi"
              className="flex items-center justify-center gap-1.5 px-4 py-3 sm:px-5 sm:py-4 text-sm text-landes-forest hover:bg-landes-forest/5 transition-colors whitespace-nowrap disabled:opacity-50 w-full sm:w-auto">
              {geoLoading ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : <LocateFixed className="w-4 h-4 sm:w-5 sm:h-5" />}
              <span className="hidden sm:inline">Autour de moi</span>
            </button>
          ) : (
            <button type="button" onClick={() => setShowRadius(!showRadius)}
              className="flex items-center justify-center gap-1.5 px-4 py-3 sm:px-5 sm:py-4 text-sm text-landes-forest bg-landes-forest/5 whitespace-nowrap w-full sm:w-auto">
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

      {/* Variante mobile : ancrée sous toute la carte pour ne jamais
          recouvrir un champ voisin ni le bouton "Rechercher" (voir
          CategoryPage/SubcategoryPage pour le détail du problème évité). */}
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
  );
}
