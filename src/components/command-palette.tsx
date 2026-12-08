"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  ClipboardList,
  Crown,
  LayoutDashboard,
  LoaderCircle,
  PlusCircle,
  Search,
  Settings,
  Shield,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";

interface SearchOrderItem {
  id: string;
  code: string;
  status: string;
  totalAmount: number;
  paidAmount: number;
  customer: { name: string; phone: string };
}

interface SearchCustomerItem {
  id: string;
  name: string;
  phone: string;
  totalOrders?: number;
}

interface PaletteEntry {
  key: string;
  group: "Actions" | "Commandes" | "Clients";
  title: string;
  subtitle?: string;
  href: string;
  icon: typeof LayoutDashboard;
}

function formatFCFA(n: number) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " F";
}

export function CommandPalette() {
  const router = useRouter();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<SearchOrderItem[]>([]);
  const [customers, setCustomers] = useState<SearchCustomerItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const isAdmin = user?.role === "ADMIN" || isSuperAdmin;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pressipro:open-command-palette", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pressipro:open-command-palette", onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [ordersRes, customersRes] = await Promise.all([
          fetch(`/api/orders?q=${encodeURIComponent(q)}&limit=5`, {
            signal: controller.signal,
          }),
          fetch(`/api/customers?q=${encodeURIComponent(q)}&limit=5`, {
            signal: controller.signal,
          }),
        ]);

        if (ordersRes.ok) {
          const data = await ordersRes.json();
          setOrders(Array.isArray(data?.orders) ? data.orders : []);
        }
        if (customersRes.ok) {
          const data = await customersRes.json();
          setCustomers(Array.isArray(data?.customers) ? data.customers : []);
        }
      } catch {
        // Ignore abort / network errors during typing
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const quickActions = useMemo<PaletteEntry[]>(() => {
    const base: PaletteEntry[] = [
      {
        key: "act-new-order",
        group: "Actions",
        title: "Nouveau dépôt",
        subtitle: "Enregistrer une nouvelle commande au comptoir",
        href: "/orders/new",
        icon: PlusCircle,
      },
      {
        key: "act-dashboard",
        group: "Actions",
        title: "Tableau de bord",
        subtitle: "Vue synthétique et pilotage du pressing",
        href: "/dashboard",
        icon: LayoutDashboard,
      },
      {
        key: "act-orders",
        group: "Actions",
        title: "Commandes",
        subtitle: "Liste, filtres et vue Kanban",
        href: "/orders",
        icon: ClipboardList,
      },
      {
        key: "act-caisse",
        group: "Actions",
        title: "Journal de Caisse",
        subtitle: "Encaissements par canal (Espèces, Wave, OM)",
        href: "/caisse",
        icon: Banknote,
      },
      {
        key: "act-customers",
        group: "Actions",
        title: "Clients",
        subtitle: "Répertoire et historique clients",
        href: "/customers",
        icon: Users,
      },
      {
        key: "act-settings",
        group: "Actions",
        title: "Paramètres & Catalogue Services",
        subtitle: "Tarifs, boutons rapides, Wave Business",
        href: "/settings",
        icon: Settings,
      },
    ];

    if (isAdmin) {
      base.splice(4, 0, {
        key: "act-expenses",
        group: "Actions",
        title: "Dépenses & Bilan",
        subtitle: "Suivi des charges et bénéfice net",
        href: "/expenses",
        icon: Wallet,
      });
      base.push({
        key: "act-subscription",
        group: "Actions",
        title: "Mon Abonnement",
        subtitle: "Gérer ou renouveler votre formule PressiPro",
        href: "/subscription",
        icon: Crown,
      });
    }

    if (isSuperAdmin) {
      base.push({
        key: "act-admin",
        group: "Actions",
        title: "Admin SaaS",
        subtitle: "Administration globale de la plateforme",
        href: "/admin",
        icon: Shield,
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q))
    );
  }, [isAdmin, isSuperAdmin, query]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const trimmed = query.trim();
    const orderEntries: PaletteEntry[] =
      trimmed.length >= 2
        ? orders.map((o) => {
            const remaining = Math.max(0, o.totalAmount - o.paidAmount);
            return {
              key: `ord-${o.id}`,
              group: "Commandes",
              title: `${o.code} · ${o.customer.name}`,
              subtitle: `${o.status} · ${
                remaining > 0 ? `Reste ${formatFCFA(remaining)}` : "Soldée"
              }`,
              href: `/orders/${o.id}`,
              icon: ClipboardList,
            };
          })
        : [];

    const customerEntries: PaletteEntry[] =
      trimmed.length >= 2
        ? customers.map((c) => ({
            key: `cust-${c.id}`,
            group: "Clients",
            title: c.name,
            subtitle: `${c.phone}${
              typeof c.totalOrders === "number" ? ` · ${c.totalOrders} cmd` : ""
            }`,
            href: `/customers/${c.id}`,
            icon: User,
          }))
        : [];

    return [...orderEntries, ...customerEntries, ...quickActions];
  }, [customers, orders, query, quickActions]);

  const activeIndex = entries.length > 0 ? Math.min(selectedIndex, entries.length - 1) : 0;

  const navigateTo = (href: string) => {
    setOpen(false);
    setQuery("");
    setOrders([]);
    setCustomers([]);
    router.push(href);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Recherche rapide PressiPro"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              const nextVal = e.target.value;
              setQuery(nextVal);
              setSelectedIndex(0);
              if (nextVal.trim().length < 2) {
                setOrders([]);
                setCustomers([]);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  entries.length ? (prev - 1 + entries.length) % entries.length : 0
                );
              } else if (e.key === "Enter" && entries[activeIndex]) {
                e.preventDefault();
                navigateTo(entries[activeIndex].href);
              }
            }}
            placeholder="Rechercher une commande (P-0012), un client ou une page..."
            className="flex-1 bg-transparent border-none text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-0 p-0"
          />
          {loading && <LoaderCircle className="w-4 h-4 animate-spin text-primary-500 shrink-0" />}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
              Aucun résultat pour « {query} »
            </div>
          ) : (
            entries.map((entry, idx) => {
              const Icon = entry.icon;
              const isSelected = idx === activeIndex;
              const showGroupHeader = idx === 0 || entries[idx - 1].group !== entry.group;

              return (
                <div key={entry.key}>
                  {showGroupHeader && (
                    <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {entry.group}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => navigateTo(entry.href)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-primary-100 dark:bg-primary-900/70 text-primary-600 dark:text-primary-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{entry.title}</p>
                      {entry.subtitle && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {entry.subtitle}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                        Entrée ↵
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
          <span>↑↓ naviguer · Entrée ouvrir · Échap fermer</span>
          <span className="hidden sm:inline font-mono">Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
