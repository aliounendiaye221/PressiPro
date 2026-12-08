"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Weight,
  X,
  Zap,
} from "lucide-react";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline-cache";
import { useToast } from "@/components/toast-provider";

export interface CatalogService {
  id: string;
  name: string;
  price: number;
  category: string | null;
  isQuickItem: boolean;
  sortOrder: number;
  pricingType: string;
  active?: boolean;
}

const SERVICES_CACHE_KEY = "settings:services";

const CATEGORY_SUGGESTIONS = [
  "Lavage",
  "Repassage",
  "Nettoyage à sec",
  "Teinture",
  "Linge de maison",
];

const STARTER_TEMPLATES = [
  { name: "Grand Boubou", price: 2500, category: "Lavage", pricingType: "PER_ITEM", isQuickItem: true },
  { name: "Bazin 3 pièces", price: 3000, category: "Lavage", pricingType: "PER_ITEM", isQuickItem: true },
  { name: "Couette 2 places", price: 3500, category: "Linge de maison", pricingType: "PER_ITEM", isQuickItem: false },
  { name: "Rideau", price: 2000, category: "Linge de maison", pricingType: "PER_ITEM", isQuickItem: false },
  { name: "Tapis", price: 5000, category: "Linge de maison", pricingType: "PER_ITEM", isQuickItem: false },
  { name: "Jean", price: 700, category: "Repassage", pricingType: "PER_ITEM", isQuickItem: true },
  { name: "T-shirt", price: 400, category: "Repassage", pricingType: "PER_ITEM", isQuickItem: true },
  { name: "Veste", price: 1500, category: "Nettoyage à sec", pricingType: "PER_ITEM", isQuickItem: false },
];

function formatFCFA(n: number) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " F";
}

export function SettingsServicesTab({ isAdmin }: { isAdmin: boolean }) {
  const { toast } = useToast();
  const [services, setServices] = useState<CatalogService[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("ALL");

  // Inline price editing state
  const [inlinePriceId, setInlinePriceId] = useState<string | null>(null);
  const [inlinePriceVal, setInlinePriceVal] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Slide-over drawer state (create or edit)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingService, setEditingService] = useState<CatalogService | null>(null);
  const [form, setForm] = useState({
    name: "",
    price: 0,
    category: "",
    isQuickItem: false,
    pricingType: "PER_ITEM",
  });
  const [drawerSaving, setDrawerSaving] = useState(false);
  const [drawerError, setDrawerError] = useState("");

  // Optional starter templates modal/panel
  const [showTemplates, setShowTemplates] = useState(false);
  const [addingTemplateName, setAddingTemplateName] = useState<string | null>(null);

  const fetchServices = useCallback(async () => {
    try {
      const url = isAdmin ? "/api/services?includeInactive=1" : "/api/services";
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as CatalogService[];
        setServices(data);
        writeOfflineCache(SERVICES_CACHE_KEY, data);
      } else {
        toast.error("Erreur de chargement des services");
      }
    } catch {
      const cached = readOfflineCache<CatalogService[]>(SERVICES_CACHE_KEY);
      if (cached) {
        setServices(cached.data);
      } else {
        toast.error("Erreur réseau lors du chargement des services");
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, toast]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchServices();
    });
    return () => cancelAnimationFrame(id);
  }, [fetchServices]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      if (s.category && s.category.trim()) set.add(s.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
  }, [services]);

  const stats = useMemo(() => {
    const activeCount = services.filter((s) => s.active !== false).length;
    const quickCount = services.filter((s) => s.active !== false && s.isQuickItem).length;
    const inactiveCount = services.filter((s) => s.active === false).length;
    return { activeCount, quickCount, inactiveCount };
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !(s.category || "").toLowerCase().includes(q)) {
        return false;
      }
      if (activeFilter === "QUICK") return s.active !== false && s.isQuickItem;
      if (activeFilter === "PER_KG") return s.active !== false && s.pricingType === "PER_KG";
      if (activeFilter === "INACTIVE") return s.active === false;
      if (activeFilter.startsWith("CAT:")) {
        return (s.category || "").trim() === activeFilter.slice(4);
      }
      return true;
    });
  }, [activeFilter, searchQuery, services]);

  const missingTemplates = useMemo(() => {
    const existingNames = new Set(services.map((s) => s.name.trim().toLowerCase()));
    return STARTER_TEMPLATES.filter((t) => !existingNames.has(t.name.toLowerCase()));
  }, [services]);

  const openCreateDrawer = () => {
    setEditingService(null);
    setForm({
      name: "",
      price: 500,
      category: "",
      isQuickItem: true,
      pricingType: "PER_ITEM",
    });
    setDrawerError("");
    setDrawerOpen(true);
  };

  const openEditDrawer = (s: CatalogService) => {
    setEditingService(s);
    setForm({
      name: s.name,
      price: s.price,
      category: s.category || "",
      isQuickItem: s.isQuickItem,
      pricingType: s.pricingType || "PER_ITEM",
    });
    setDrawerError("");
    setDrawerOpen(true);
  };

  const saveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError("");
    if (!form.name.trim() || form.price < 0) {
      setDrawerError("Veuillez renseigner un nom et un prix valide.");
      return;
    }

    setDrawerSaving(true);
    try {
      const url = editingService ? `/api/services/${editingService.id}` : "/api/services";
      const method = editingService ? "PUT" : "POST";
      const payload = editingService
        ? { ...form, sortOrder: editingService.sortOrder, active: editingService.active ?? true }
        : { ...form, sortOrder: services.length * 10 };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerError(data?.error || "Erreur lors de l'enregistrement");
        return;
      }

      toast.success(
        editingService
          ? `Service « ${form.name.trim()} » mis à jour`
          : `Service « ${form.name.trim()} » ajouté`
      );
      setDrawerOpen(false);
      await fetchServices();
    } catch {
      setDrawerError("Erreur réseau");
    } finally {
      setDrawerSaving(false);
    }
  };

  const patchService = async (
    service: CatalogService,
    patch: Partial<{ isQuickItem: boolean; price: number; active: boolean; sortOrder: number }>,
    successMsg?: string
  ) => {
    setBusyId(service.id);
    try {
      const res = await fetch(`/api/services/${service.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Impossible de mettre à jour le service");
        return;
      }
      setServices((prev) => prev.map((item) => (item.id === service.id ? data : item)));
      if (successMsg) toast.success(successMsg);
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setBusyId(null);
    }
  };

  const saveInlinePrice = async (service: CatalogService) => {
    const parsed = parseInt(inlinePriceVal, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      toast.error("Prix invalide");
      return;
    }
    setInlinePriceId(null);
    if (parsed === service.price) return;
    await patchService(
      service,
      { price: parsed },
      `Tarif de « ${service.name} » mis à jour (${formatFCFA(parsed)})`
    );
  };

  const moveServiceOrder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= filteredServices.length) return;

    const current = filteredServices[index];
    const neighbor = filteredServices[targetIndex];
    const currentOrder = current.sortOrder === neighbor.sortOrder ? index * 10 : current.sortOrder;
    const neighborOrder =
      current.sortOrder === neighbor.sortOrder ? targetIndex * 10 : neighbor.sortOrder;

    setBusyId(current.id);
    try {
      const [resA, resB] = await Promise.all([
        fetch(`/api/services/${current.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: neighborOrder }),
        }),
        fetch(`/api/services/${neighbor.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: currentOrder }),
        }),
      ]);

      if (!resA.ok || !resB.ok) {
        toast.error("Impossible de réorganiser l'ordre");
        return;
      }
      await fetchServices();
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setBusyId(null);
    }
  };

  const addTemplateService = async (tpl: (typeof STARTER_TEMPLATES)[number]) => {
    setAddingTemplateName(tpl.name);
    try {
      const res = await fetch("/api/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...tpl,
          sortOrder: services.length * 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Impossible d'ajouter ce modèle");
        return;
      }
      toast.success(`« ${tpl.name} » ajouté au catalogue`);
      await fetchServices();
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setAddingTemplateName(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="card-bento space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Package className="w-4 h-4 text-primary-600 dark:text-primary-400" />
              Catalogue des services &amp; tarifs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums-fcfa">
              {stats.activeCount} service{stats.activeCount > 1 ? "s" : ""} actif
              {stats.activeCount > 1 ? "s" : ""} · {stats.quickCount} bouton
              {stats.quickCount > 1 ? "s" : ""} rapide{stats.quickCount > 1 ? "s" : ""} au comptoir
              {stats.inactiveCount > 0 ? ` · ${stats.inactiveCount} masqué${stats.inactiveCount > 1 ? "s" : ""}` : ""}
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              {missingTemplates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="btn-secondary text-xs py-2 px-3"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Modèles courants ({missingTemplates.length})</span>
                </button>
              )}
              <button type="button" onClick={openCreateDrawer} className="btn-primary text-xs py-2 px-3.5">
                <Plus className="w-3.5 h-3.5" />
                <span>Nouveau service</span>
              </button>
            </div>
          )}
        </div>

        {/* Search + Filter Pills */}
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un article ou une catégorie..."
              className="input-field pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {[
              { id: "ALL", label: "Tous" },
              { id: "QUICK", label: "⚡ Rapides" },
              { id: "PER_KG", label: "⚖️ Au kilo" },
              ...categories.map((c) => ({ id: `CAT:${c}`, label: c })),
              ...(isAdmin && stats.inactiveCount > 0 ? [{ id: "INACTIVE", label: "Masqués" }] : []),
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveFilter(pill.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  activeFilter === pill.id
                    ? "bg-primary-600 text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Starter Templates Picker */}
        {showTemplates && isAdmin && missingTemplates.length > 0 && (
          <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-2.5 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                Ajouter rapidement des articles classiques (sans modifier vos services existants)
              </p>
              <button
                type="button"
                onClick={() => setShowTemplates(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {missingTemplates.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  disabled={addingTemplateName === tpl.name}
                  onClick={() => addTemplateService(tpl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-primary-400 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" />
                  <span>{tpl.name}</span>
                  <span className="text-slate-400 font-mono tabular-nums-fcfa">
                    {formatFCFA(tpl.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Catalog List */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="card-bento text-center py-10 text-slate-400 dark:text-slate-500 text-sm">
          {services.length === 0 ? "Aucun service configuré" : "Aucun service ne correspond à ce filtre"}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredServices.map((s, idx) => {
            const isInactive = s.active === false;
            const isEditingPrice = inlinePriceId === s.id;
            const isBusy = busyId === s.id;

            return (
              <div
                key={s.id}
                className={`card-bento py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isInactive ? "opacity-60 bg-slate-50/70 dark:bg-slate-900/40" : ""
                }`}
              >
                {/* Left: Name & Badges */}
                <div className="flex items-center gap-3 min-w-0">
                  {isAdmin && (
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy || idx === 0}
                        onClick={() => moveServiceOrder(idx, -1)}
                        title="Monter dans l'ordre du comptoir"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || idx === filteredServices.length - 1}
                        onClick={() => moveServiceOrder(idx, 1)}
                        title="Descendre dans l'ordre du comptoir"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {s.name}
                      </span>
                      {s.category && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {s.category}
                        </span>
                      )}
                      {s.pricingType === "PER_KG" && (
                        <span className="badge bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[11px] py-0.5 px-2 gap-1">
                          <Weight className="w-3 h-3" /> Au kilo
                        </span>
                      )}
                      {isInactive && (
                        <span className="badge bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[11px] py-0.5 px-2">
                          Masqué
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Price + Quick Actions */}
                <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                  {isAdmin && isEditingPrice ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        autoFocus
                        value={inlinePriceVal}
                        onChange={(e) => setInlinePriceVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveInlinePrice(s);
                          if (e.key === "Escape") setInlinePriceId(null);
                        }}
                        className="w-24 rounded-lg border border-primary-400 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-bold font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => saveInlinePrice(s)}
                        className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        title="Valider le tarif"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlinePriceId(null)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
                        title="Annuler"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => {
                        if (!isAdmin) return;
                        setInlinePriceId(s.id);
                        setInlinePriceVal(String(s.price));
                      }}
                      title={isAdmin ? "Cliquer pour modifier rapidement le tarif" : undefined}
                      className={`font-bold text-sm tabular-nums-fcfa px-2.5 py-1 rounded-lg border ${
                        isAdmin
                          ? "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 hover:border-primary-400 cursor-pointer"
                          : "border-transparent text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {formatFCFA(s.price)}
                      {s.pricingType === "PER_KG" ? "/kg" : ""}
                    </button>
                  )}

                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          patchService(
                            s,
                            { isQuickItem: !s.isQuickItem },
                            !s.isQuickItem
                              ? `« ${s.name} » ajouté aux boutons rapides`
                              : `« ${s.name} » retiré des boutons rapides`
                          )
                        }
                        title={
                          s.isQuickItem
                            ? "Retirer des boutons rapides du comptoir"
                            : "Épingler en bouton rapide au comptoir"
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                          s.isQuickItem
                            ? "bg-primary-50 dark:bg-primary-950/60 border-primary-200 dark:border-primary-800 text-primary-700 dark:text-primary-300"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Rapide</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditDrawer(s)}
                        title="Modifier le service"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          patchService(
                            s,
                            { active: isInactive },
                            isInactive ? `« ${s.name} » réactivé` : `« ${s.name} » masqué`
                          )
                        }
                        title={isInactive ? "Réactiver ce service" : "Masquer ce service"}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                          isInactive
                            ? "border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            : "border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        }`}
                      >
                        {isInactive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-over Drawer (Create / Edit Service) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[80] flex justify-end bg-slate-950/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={editingService ? "Modifier un service" : "Nouveau service"}
        >
          <div
            className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {editingService ? `Modifier : ${editingService.name}` : "Nouveau service"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Paramétrez le tarif et l&apos;affichage au comptoir
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveDrawer} className="flex-1 overflow-y-auto p-5 space-y-5">
              {drawerError && (
                <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-medium text-red-700 dark:text-red-300">
                  {drawerError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Nom du service *
                </label>
                <input
                  required
                  className="input-field"
                  placeholder="Ex: Grand Boubou"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Mode de tarification
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, pricingType: "PER_ITEM" })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      form.pricingType === "PER_ITEM"
                        ? "border-primary-500 bg-primary-50/70 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Package className="w-4 h-4 mb-1" />
                    <span className="block text-xs font-bold">À la pièce</span>
                    <span className="block text-[10px] opacity-75">Prix unitaire fixe</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, pricingType: "PER_KG" })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      form.pricingType === "PER_KG"
                        ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Weight className="w-4 h-4 mb-1" />
                    <span className="block text-xs font-bold">Au kilo</span>
                    <span className="block text-[10px] opacity-75">Calculé selon le poids</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Tarif (FCFA) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  className="input-field font-mono tabular-nums-fcfa"
                  placeholder="500"
                  value={form.price || ""}
                  onChange={(e) => setForm({ ...form, price: parseInt(e.target.value, 10) || 0 })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Catégorie
                </label>
                <input
                  className="input-field"
                  placeholder="Ex: Lavage, Repassage..."
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {CATEGORY_SUGGESTIONS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setForm({ ...form, category: cat })}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 cursor-pointer">
                <div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-primary-500" />
                    Afficher en bouton rapide
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                    Accès 1-clic lors de la prise d&apos;un nouveau dépôt
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.isQuickItem}
                  onChange={(e) => setForm({ ...form, isQuickItem: e.target.checked })}
                  className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
              </label>

              {/* Live POS Button Preview */}
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Aperçu bouton comptoir
                </p>
                <div className="inline-flex flex-col items-start px-3.5 py-2.5 rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50/70 dark:bg-primary-950/40">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {form.name.trim() || "Nom du service"}
                  </span>
                  <span className="text-xs font-extrabold text-primary-700 dark:text-primary-300 tabular-nums-fcfa mt-0.5">
                    {formatFCFA(form.price || 0)}
                    {form.pricingType === "PER_KG" ? "/kg" : ""}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={drawerSaving || !form.name.trim() || form.price < 0}
                  className="btn-primary flex-1 text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>{drawerSaving ? "Enregistrement..." : editingService ? "Mettre à jour" : "Créer le service"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="btn-secondary text-xs"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
