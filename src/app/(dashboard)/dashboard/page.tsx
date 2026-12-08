"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  CalendarDays,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Truck,
  Inbox,
  Wallet,
  WifiOff,
  PlusCircle,
  QrCode,
  MessageCircle,
  Package,
  ArrowRight,
  ChevronRight,
  ShoppingBag,
  Sparkles,
  Search,
  Target,
  Check,
  Banknote,
  X,
} from "lucide-react";
import { formatOfflineCacheTime, readOfflineCache, writeOfflineCache } from "@/lib/offline-cache";
const QrScannerModal = dynamic(
  () => import("@/components/qr-scanner-modal").then((mod) => mod.QrScannerModal),
  { ssr: false }
);
import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { normalizePhoneForWhatsApp } from "@/lib/phone";
import { resolveTenantWavePaymentLink } from "@/lib/wave-tenant";
import { DashboardOnboarding } from "@/components/dashboard-onboarding";
import { AnimatedNumber } from "@/components/animated-number";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { actionFeedback } from "@/lib/feedback";
import { ModernAreaChart } from "@/components/charts/modern-area-chart";
import { ModernDonutChart } from "@/components/charts/modern-donut-chart";

type DashboardPeriod = "day" | "7d" | "30d" | "month";

interface ActionOrderItem {
  id: string;
  code: string;
  promisedAt: string;
  status: string;
  totalAmount?: number;
  paidAmount?: number;
  customer: { name: string; phone: string };
}

interface DashboardData {
  activePeriod?: DashboardPeriod;
  revenue: { day: number; week: number; month: number };
  growth?: {
    day: number | null;
    week: number | null;
    month: number | null;
  };
  weeklyDailyRevenue?: number[];
  weeklyDailyOrders?: number[];
  averageOrderValue?: number;
  monthOrdersCount?: number;
  topServices?: {
    name: string;
    quantity: number;
    total: number;
    percentage: number;
  }[];
  monthlyFinancials?: {
    revenue: number;
    expenses: number;
    netProfit: number;
    margin: number;
    isProfit: boolean;
    expenseCount: number;
  };
  hasExpenses?: boolean;
  totalUnpaid: number;
  lateOrders: number;
  ordersByStatus: Record<string, number>;
  paymentsByMethod: { method: string; total: number; count: number }[];
  recentPayments?: {
    id: string;
    orderId?: string;
    amount: number;
    method: string;
    orderCode: string;
    customerName: string;
    agentName?: string;
    createdAt: string;
  }[];
  urgentOrders: ActionOrderItem[];
  todaysOrders: ActionOrderItem[];
}

function formatFCFA(n: number) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " F";
}

function GrowthBadge({
  value,
  periodLabel,
}: {
  value?: number | null;
  periodLabel: string;
}) {
  if (value === undefined || value === null) return null;
  const isPositive = value > 0;
  const isNeutral = value === 0;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
        isNeutral
          ? "bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400"
          : isPositive
            ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800/40"
            : "bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300 border border-red-200/50 dark:border-red-800/40"
      }`}
      title={`Évolution de ${isPositive ? "+" : ""}${value}% vs ${periodLabel}`}
    >
      <span>{isPositive ? "↑" : isNeutral ? "=" : "↓"}</span>
      <span>{isPositive ? `+${value}%` : `${value}%`}</span>
    </span>
  );
}

const METHOD_LABELS: Record<string, string> = {
  CASH: "Espèces",
  OM: "Orange Money",
  WAVE: "Wave",
  OTHER: "Autre",
};

const PERIOD_OPTIONS: { id: DashboardPeriod; label: string; subtitle: string }[] = [
  { id: "day", label: "Aujourd'hui", subtitle: "Aujourd'hui" },
  { id: "7d", label: "7 jours", subtitle: "7 derniers jours" },
  { id: "30d", label: "30 jours", subtitle: "30 derniers jours" },
  { id: "month", label: "Ce mois", subtitle: "Ce mois" },
];

const DASHBOARD_CACHE_KEY = "dashboard:summary";

function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="skeleton h-4 w-64 rounded-lg" />
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="skeleton h-10 flex-1 sm:flex-none w-28 rounded-xl" />
          <div className="skeleton h-10 flex-1 sm:flex-none w-36 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-gray-100/80 dark:border-slate-800 shadow-sm space-y-3 ${
              i === 4 ? "col-span-2 md:col-span-1" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <div className="skeleton w-9 h-9 rounded-xl shrink-0" />
              <div className="skeleton h-3 w-16 rounded-md" />
            </div>
            <div className="skeleton h-7 w-28 rounded-lg" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="bg-white dark:bg-slate-900 rounded-2xl p-4 text-center border border-gray-100/80 dark:border-slate-800 shadow-sm flex flex-col items-center gap-2"
          >
            <div className="skeleton w-8 h-8 sm:w-10 sm:h-10 rounded-xl" />
            <div className="skeleton h-6 w-8 rounded-md" />
            <div className="skeleton h-3 w-12 rounded-md" />
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-gray-100/80 dark:border-slate-800 shadow-sm space-y-4">
          <div className="skeleton h-5 w-36 rounded-md" />
          <div className="space-y-3">
            {[...Array(3)].map((_, idx) => (
              <div key={idx} className="h-12 skeleton rounded-xl" />
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-gray-100/80 dark:border-slate-800 shadow-sm space-y-4">
          <div className="skeleton h-5 w-36 rounded-md" />
          <div className="space-y-3">
            {[...Array(3)].map((_, idx) => (
              <div key={idx} className="h-12 skeleton rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, tenant } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";

  const [period, setPeriod] = useState<DashboardPeriod>("month");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<string | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Per-tenant optional daily goal (localStorage)
  const goalStorageKey = `pressipro_daily_goal_${tenant?.id || "default"}`;
  const [dailyGoal, setDailyGoal] = useState<number | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");

  // Quick 1-click order actions state
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [payPopoverOrderId, setPayPopoverOrderId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<"CASH" | "WAVE" | "OM">("CASH");

  const loadDashboard = useCallback(async (targetPeriod: DashboardPeriod = period) => {
    try {
      const response = await fetch(`/api/dashboard?period=${targetPeriod}`);
      if (!response.ok) {
        throw new Error("dashboard-fetch-failed");
      }

      const nextData = (await response.json()) as DashboardData;
      setData(nextData);
      setUsingCache(false);
      setCacheUpdatedAt(new Date().toISOString());
      if (targetPeriod === "month") {
        writeOfflineCache(DASHBOARD_CACHE_KEY, nextData);
      }
    } catch {
      const cached = readOfflineCache<DashboardData>(DASHBOARD_CACHE_KEY);
      if (cached) {
        setData(cached.data);
        setUsingCache(true);
        setCacheUpdatedAt(cached.updatedAt);
      }
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setIsOffline(!navigator.onLine);
      const rawGoal = localStorage.getItem(goalStorageKey);
      const parsed = rawGoal ? parseInt(rawGoal, 10) : NaN;
      if (!Number.isNaN(parsed) && parsed > 0) {
        setDailyGoal(parsed);
        setGoalInput(String(parsed));
      } else {
        setDailyGoal(null);
      }
      void loadDashboard(period);
    });

    const syncNetworkState = () => setIsOffline(!navigator.onLine);
    window.addEventListener("online", syncNetworkState);
    window.addEventListener("offline", syncNetworkState);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("online", syncNetworkState);
      window.removeEventListener("offline", syncNetworkState);
    };
  }, [loadDashboard, period, goalStorageKey]);

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(goalInput.replace(/\D/g, ""), 10);
    if (!val || val <= 0) {
      localStorage.removeItem(goalStorageKey);
      setDailyGoal(null);
      setEditingGoal(false);
      toast.info("Objectif journalier retiré");
      return;
    }
    localStorage.setItem(goalStorageKey, String(val));
    setDailyGoal(val);
    setEditingGoal(false);
    toast.success(`Objectif fixé à ${formatFCFA(val)}`);
  };

  const handleClearGoal = () => {
    localStorage.removeItem(goalStorageKey);
    setDailyGoal(null);
    setGoalInput("");
    setEditingGoal(false);
    toast.info("Objectif journalier désactivé");
  };

  const handleQuickStatus = async (
    orderId: string,
    orderCode: string,
    nextStatus: "PRET" | "LIVRE"
  ) => {
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Impossible de mettre à jour le statut");
        return;
      }
      actionFeedback("success");
      toast.success(
        nextStatus === "PRET"
          ? `Commande ${orderCode} marquée Prête`
          : `Commande ${orderCode} marquée Livrée`
      );
      await loadDashboard(period);
    } catch {
      toast.error("Erreur réseau lors de la mise à jour");
    } finally {
      setBusyOrderId(null);
    }
  };

  const openPayPopover = (order: ActionOrderItem) => {
    const remaining = Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0));
    setPayPopoverOrderId(order.id);
    setPayAmount(remaining);
    setPayMethod("CASH");
  };

  const handleQuickPayment = async (order: ActionOrderItem) => {
    if (!payAmount || payAmount <= 0) {
      toast.warning("Veuillez saisir un montant valide");
      return;
    }
    setBusyOrderId(order.id);
    try {
      const res = await fetch(`/api/orders/${order.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: payAmount, method: payMethod }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Erreur lors de l'encaissement");
        return;
      }
      actionFeedback("success");
      toast.success(`${formatFCFA(payAmount)} encaissés sur ${order.code}`);
      setPayPopoverOrderId(null);
      await loadDashboard(period);
    } catch {
      toast.error("Erreur réseau lors de l'encaissement");
    } finally {
      setBusyOrderId(null);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <p className="text-gray-500 dark:text-slate-400 text-center py-12">
        Erreur de chargement
      </p>
    );
  }

  const statusConfig = [
    {
      key: "RECU",
      label: "Reçu",
      icon: Inbox,
      bg: "bg-blue-50 dark:bg-blue-950/40",
      text: "text-blue-700 dark:text-blue-300",
      bar: "bg-blue-500",
      border: "hover:border-blue-300 dark:hover:border-blue-700",
    },
    {
      key: "TRAITEMENT",
      label: "En traitement",
      icon: Clock,
      bg: "bg-amber-50 dark:bg-amber-950/40",
      text: "text-amber-700 dark:text-amber-300",
      bar: "bg-amber-500",
      border: "hover:border-amber-300 dark:hover:border-amber-700",
    },
    {
      key: "PRET",
      label: "Prêt",
      icon: CheckCircle2,
      bg: "bg-emerald-50 dark:bg-emerald-950/40",
      text: "text-emerald-700 dark:text-emerald-300",
      bar: "bg-emerald-500",
      border: "hover:border-emerald-300 dark:hover:border-emerald-700",
    },
    {
      key: "LIVRE",
      label: "Livré",
      icon: Truck,
      bg: "bg-slate-100 dark:bg-slate-800/70",
      text: "text-slate-700 dark:text-slate-300",
      bar: "bg-slate-400",
      border: "hover:border-slate-300 dark:hover:border-slate-600",
    },
  ];

  const handleScan = (decodedText: string) => {
    setIsScannerOpen(false);
    actionFeedback("tap");
    try {
      const url = new URL(decodedText);
      const uuid = url.pathname.split("/").pop();
      if (uuid) {
        router.push(`/orders?q=${encodeURIComponent(decodedText)}`);
      }
    } catch {
      router.push(`/orders?q=${encodeURIComponent(decodedText)}`);
    }
  };

  const openWhatsApp = (order: ActionOrderItem) => {
    actionFeedback("success");
    const pressingName = tenant?.name || "PressiPro";
    const waveLink = resolveTenantWavePaymentLink(tenant);
    const remaining = Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0));

    let message = `🧺 *${pressingName}*\nBonjour *${order.customer.name || "cher client"}*,\n\nVotre commande *${order.code}* est *${
      order.status === "PRET" ? "PRÊTE" : "en cours de suivi"
    }* en boutique ! ✨`;

    if (remaining > 0) {
      message += `\n\n💰 Reste à payer : *${formatFCFA(remaining)}*`;
      if (waveLink) {
        message += `\n💳 Régler par Wave (${pressingName}) : ${waveLink}`;
      } else {
        message += `\n💵 Règlement en espèces au comptoir ou à la livraison.`;
      }
    }

    message += `\n\nMerci de votre confiance et à très bientôt ! 🙏`;

    const cleanPhone =
      normalizePhoneForWhatsApp(order.customer.phone) ||
      order.customer.phone.replace(/[^0-9]/g, "");
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "RECU":
        return "badge-glow-blue";
      case "TRAITEMENT":
        return "badge-glow-amber";
      case "PRET":
        return "badge-glow-emerald";
      case "LIVRE":
        return "badge-glow-gray";
      default:
        return "badge-glow-gray";
    }
  };

  const sparklineData =
    data.weeklyDailyRevenue && data.weeklyDailyRevenue.length === 7
      ? data.weeklyDailyRevenue
      : [0, 0, 0, 0, 0, 0, 0];

  const minVal = Math.min(...sparklineData);
  const maxVal = Math.max(...sparklineData, 1000);
  const range = maxVal - minVal || 1;

  const points = sparklineData.map((val, i) => ({
    x: (i / (sparklineData.length - 1)) * 90,
    y: 32 - ((val - minVal) / range) * 22,
  }));
  const pointsStr = points.map((p) => `${p.x},${p.y}`).join(" ");
  const pathStr = `M 0,35 L ${points.map((p) => `${p.x},${p.y}`).join(" L ")} L 90,35 Z`;

  const METHOD_COLORS: Record<string, string> = {
    CASH: "#10b981",
    WAVE: "#06b6d4",
    OM: "#f97316",
    CARD: "#8b5cf6",
    OTHER: "#ec4899",
  };
  const paymentSegments = (data.paymentsByMethod || []).map((p) => ({
    id: p.method,
    label: METHOD_LABELS[p.method] || p.method,
    value: p.total,
    count: p.count,
    color: METHOD_COLORS[p.method] || "#64748b",
  }));

  const currentPeriodMeta =
    PERIOD_OPTIONS.find((opt) => opt.id === period) || PERIOD_OPTIONS[3];
  const todayFormatted = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const totalPipeline = Object.values(data.ordersByStatus).reduce((sum, count) => sum + count, 0);
  const goalProgress =
    dailyGoal && dailyGoal > 0
      ? Math.min(100, Math.round((data.revenue.day / dailyGoal) * 100))
      : 0;

  const renderOrderActionRow = (order: ActionOrderItem, variant: "late" | "today") => {
    const remaining = Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0));
    const isBusy = busyOrderId === order.id;
    const isPayOpen = payPopoverOrderId === order.id;

    return (
      <div
        key={order.id}
        className={`p-3 sm:p-4 rounded-xl border transition-colors ${
          variant === "late"
            ? "border-red-100/80 dark:border-red-900/40 bg-red-50/25 dark:bg-red-950/20 hover:bg-red-50/50 dark:hover:bg-red-950/35"
            : "border-emerald-100/80 dark:border-emerald-900/40 bg-emerald-50/25 dark:bg-emerald-950/20 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/35"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Link
                href={`/orders/${order.id}`}
                className="font-bold text-sm text-gray-900 dark:text-white hover:text-primary-600 dark:hover:text-primary-400"
              >
                {order.code}
              </Link>
              <span
                className={`text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full ${getStatusBadgeClass(
                  order.status
                )}`}
              >
                {order.status === "TRAITEMENT" ? "EN COURS" : order.status}
              </span>
              {remaining > 0 && (
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/50 px-1.5 py-0.5 rounded-md tabular-nums-fcfa">
                  Reste {formatFCFA(remaining)}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-700 dark:text-slate-200 font-medium truncate">
              {order.customer.name}
            </p>
            <p
              className={`text-xs font-medium mt-0.5 ${
                variant === "late"
                  ? "text-red-500 dark:text-red-400"
                  : "text-gray-500 dark:text-slate-400"
              }`}
            >
              Promis le :{" "}
              {new Date(order.promisedAt).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "short",
              })}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {order.status !== "PRET" && order.status !== "LIVRE" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleQuickStatus(order.id, order.code, "PRET")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
                title="Marquer comme Prêt en 1 clic"
              >
                <Check className="w-3 h-3" />
                <span>Prêt</span>
              </button>
            )}

            {order.status === "PRET" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleQuickStatus(order.id, order.code, "LIVRE")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
                title="Marquer comme Livré en 1 clic"
              >
                <Truck className="w-3 h-3" />
                <span>Livré</span>
              </button>
            )}

            {remaining > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => (isPayOpen ? setPayPopoverOrderId(null) : openPayPopover(order))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-800 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                title="Encaisser rapidement"
              >
                <Banknote className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Encaisser</span>
              </button>
            )}

            {order.customer.phone && (
              <button
                type="button"
                onClick={() => openWhatsApp(order)}
                className="p-1.5 text-emerald-600 dark:text-emerald-400 bg-emerald-100/60 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 rounded-lg transition-colors cursor-pointer"
                title="Notifier sur WhatsApp"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            )}

            <Link
              href={`/orders/${order.id}`}
              className="p-1.5 text-gray-400 hover:text-primary-600 bg-white dark:bg-slate-800 rounded-lg transition-colors border border-gray-100 dark:border-slate-700 hover:border-gray-200 dark:hover:border-slate-600"
              aria-label={`Ouvrir ${order.code}`}
            >
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Inline 1-click payment popover */}
        {isPayOpen && (
          <div className="mt-3 pt-3 border-t border-gray-200/70 dark:border-slate-700/80 flex flex-wrap items-center gap-2 animate-fade-in">
            <input
              type="number"
              min={1}
              max={remaining}
              value={payAmount || ""}
              onChange={(e) => setPayAmount(parseInt(e.target.value, 10) || 0)}
              className="input-field py-1.5 px-2.5 text-xs w-28 tabular-nums-fcfa"
              aria-label="Montant à encaisser"
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as "CASH" | "WAVE" | "OM")}
              className="input-field py-1.5 px-2.5 text-xs w-32"
              aria-label="Méthode d'encaissement"
            >
              <option value="CASH">Espèces</option>
              <option value="WAVE">Wave</option>
              <option value="OM">Orange Money</option>
            </select>
            <button
              type="button"
              disabled={isBusy || payAmount <= 0}
              onClick={() => handleQuickPayment(order)}
              className="btn-primary py-1.5 px-3 text-xs font-bold cursor-pointer"
            >
              {isBusy ? "..." : "Valider"}
            </button>
            <button
              type="button"
              onClick={() => setPayPopoverOrderId(null)}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <PullToRefresh onRefresh={() => loadDashboard(period)}>
      <div className="space-y-6 sm:space-y-8 animate-fade-in">
        {(isOffline || usingCache) && data && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-200 animate-fade-in">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Affichage hors ligne à partir des dernières données synchronisées
              {formatOfflineCacheTime(cacheUpdatedAt)
                ? ` le ${formatOfflineCacheTime(cacheUpdatedAt)}`
                : ""}
              .
            </span>
          </div>
        )}

        {/* Command Center Header */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-cyan-400 capitalize">
                {todayFormatted}
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight mt-0.5">
                Bonjour, {user?.name?.split(" ")[0] || "l'équipe"} 👋
              </h1>
              <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
                Pilotage en temps réel de {tenant?.name || "votre pressing"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Command Palette trigger */}
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("pressipro:open-command-palette"))
                }
                className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 px-3 py-2 rounded-xl text-xs font-semibold hover:border-sky-300 dark:hover:border-sky-700 hover:text-gray-900 dark:hover:text-white transition-colors shadow-xs cursor-pointer"
                title="Recherche rapide (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                <span className="hidden sm:inline">Rechercher</span>
                <kbd className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  actionFeedback("tap");
                  setIsScannerOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 px-3.5 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors shadow-xs active:scale-[0.97] cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                <span>Scanner</span>
              </button>

              <Link
                href="/orders/new"
                onClick={() => actionFeedback("tap")}
                className="inline-flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors shadow-sm shadow-primary-600/20 active:scale-[0.97]"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Nouveau dépôt</span>
              </Link>
            </div>
          </div>

          {/* Period filter pills + Optional Daily Goal */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-slate-900 border border-gray-200/80 dark:border-slate-800">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    period === opt.id
                      ? "bg-white dark:bg-slate-800 text-sky-700 dark:text-cyan-300 shadow-xs"
                      : "text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Optional per-tenant daily revenue goal */}
            {isAdmin && (
              <div className="flex items-center gap-2">
                {editingGoal ? (
                  <form onSubmit={handleSaveGoal} className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      placeholder="Ex: 50000"
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      className="input-field py-1 px-2.5 text-xs w-28 tabular-nums-fcfa"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="btn-primary py-1 px-2.5 text-xs font-bold cursor-pointer"
                    >
                      OK
                    </button>
                    {dailyGoal && (
                      <button
                        type="button"
                        onClick={handleClearGoal}
                        className="text-xs text-red-500 hover:underline px-1 cursor-pointer"
                      >
                        Retirer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingGoal(false)}
                      className="p-1 text-gray-400 hover:text-gray-600 cursor-pointer"
                      aria-label="Fermer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : dailyGoal ? (
                  <button
                    type="button"
                    onClick={() => setEditingGoal(true)}
                    className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer"
                    title="Modifier votre objectif journalier"
                  >
                    <Target className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400 shrink-0" />
                    <span className="font-semibold text-gray-700 dark:text-slate-200 tabular-nums-fcfa">
                      Objectif jour : {formatFCFA(dailyGoal)}
                    </span>
                    <div className="w-16 h-1.5 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          goalProgress >= 100 ? "bg-emerald-500" : "bg-sky-600"
                        }`}
                        style={{ width: `${goalProgress}%` }}
                      />
                    </div>
                    <span
                      className={`font-extrabold tabular-nums-fcfa ${
                        goalProgress >= 100
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-sky-700 dark:text-cyan-300"
                      }`}
                    >
                      {goalProgress}%
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingGoal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-gray-300 dark:border-slate-700 text-xs font-medium text-gray-500 dark:text-slate-400 hover:border-sky-400 hover:text-sky-700 dark:hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>+ Objectif du jour</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Onboarding Guide */}
        <DashboardOnboarding
          totalOrders={totalPipeline}
          tenantName={tenant?.name}
          hasWaveLink={Boolean(tenant?.wavePaymentLink)}
          hasWaveOrOm={Boolean(tenant?.wavePaymentLink || tenant?.waveNumber || tenant?.omNumber)}
          hasExpenses={data.hasExpenses}
        />

        {/* Bento KPI Grid */}
        <div
          className={`grid gap-3 sm:gap-4 ${
            isAdmin ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-5" : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          {/* 1. CA Jour */}
          <Link href="/orders?period=today" className="card-bento block group">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-emerald-500/12 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  CA Jour
                </span>
              </div>
              <GrowthBadge value={data.growth?.day} periodLabel="hier" />
            </div>
            <p className="text-lg sm:text-2xl font-black text-gray-900 dark:text-white tabular-nums-fcfa truncate">
              <AnimatedNumber value={data.revenue.day} suffix=" F" />
            </p>
            <p className="text-[11px] text-gray-400 dark:text-slate-400 mt-1 flex items-center gap-1 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">
              <span>Voir le jour</span>
              <span className="group-hover:translate-x-0.5 transition-transform">→</span>
            </p>
          </Link>

          {/* 2. CA Semaine */}
          {isAdmin && (
            <Link href="/orders?period=week" className="card-bento block relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 bg-sky-500/12 dark:bg-sky-500/20 text-sky-600 dark:text-cyan-400 rounded-xl flex items-center justify-center shrink-0">
                    <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    CA Sem.
                  </span>
                </div>
                <GrowthBadge value={data.growth?.week} periodLabel="semaine passée" />
              </div>
              <div className="flex items-end justify-between">
                <div className="min-w-0">
                  <p className="text-lg sm:text-2xl font-black text-gray-900 dark:text-white tabular-nums-fcfa truncate">
                    <AnimatedNumber value={data.revenue.week} suffix=" F" />
                  </p>
                  <p className="text-[11px] text-gray-400 dark:text-slate-400 mt-1 flex items-center gap-1 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">
                    <span>Voir la semaine</span>
                    <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                  </p>
                </div>

                <div className="hidden sm:block opacity-45 pointer-events-none shrink-0">
                  <svg width="78" height="32" className="overflow-visible">
                    <defs>
                      <linearGradient id="sparkline-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0284c7" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={pathStr} fill="url(#sparkline-grad)" />
                    <polyline
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={pointsStr}
                    />
                  </svg>
                </div>
              </div>
            </Link>
          )}

          {/* 3. CA Mois */}
          {isAdmin && (
            <Link
              href="/expenses"
              className="card-bento block group"
              title="Consulter le bilan mensuel et les dépenses"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 bg-violet-500/12 dark:bg-violet-500/20 text-violet-600 dark:text-violet-400 rounded-xl flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    CA Mois
                  </span>
                </div>
                <GrowthBadge value={data.growth?.month} periodLabel="mois passé" />
              </div>
              <p className="text-lg sm:text-2xl font-black text-gray-900 dark:text-white tabular-nums-fcfa truncate">
                <AnimatedNumber value={data.revenue.month} suffix=" F" />
              </p>
              {data.monthlyFinancials && data.monthlyFinancials.expenses > 0 ? (
                <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1 flex items-center gap-1 tabular-nums-fcfa truncate">
                  <span>
                    Net :{" "}
                    <strong
                      className={
                        data.monthlyFinancials.isProfit
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      }
                    >
                      {data.monthlyFinancials.isProfit ? "+" : ""}
                      {formatFCFA(data.monthlyFinancials.netProfit)}
                    </strong>
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-gray-400 dark:text-slate-400 mt-1 flex items-center gap-1 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">
                  <span>Bilan du mois</span>
                  <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                </p>
              )}
            </Link>
          )}

          {/* 4. Panier Moyen */}
          {isAdmin && (
            <div
              className="card-bento"
              title="Panier moyen par commande ce mois-ci"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 bg-amber-500/12 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Panier Moy.
                  </span>
                </div>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                  Mois
                </span>
              </div>
              <p className="text-lg sm:text-2xl font-black text-gray-900 dark:text-white tabular-nums-fcfa truncate">
                <AnimatedNumber value={data.averageOrderValue || 0} suffix=" F" />
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1 truncate">
                {data.monthOrdersCount || 0} commande
                {data.monthOrdersCount && data.monthOrdersCount > 1 ? "s" : ""}
              </p>
            </div>
          )}

          {/* 5. Impayés */}
          <Link
            href="/orders?unpaid=true"
            className="card-bento block col-span-2 md:col-span-1 group border-red-200/60 dark:border-red-900/40"
            title="Cliquez pour afficher toutes les commandes impayées"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-red-500/12 dark:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Impayés
                </span>
              </div>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300">
                À encaisser
              </span>
            </div>
            <p className="text-lg sm:text-2xl font-black text-red-600 dark:text-red-400 tabular-nums-fcfa truncate">
              <AnimatedNumber value={data.totalUnpaid} suffix=" F" />
            </p>
            <p className="text-[11px] text-red-500 dark:text-red-400 font-semibold mt-1 flex items-center gap-1 truncate">
              <span>Voir les impayés</span>
              <span className="group-hover:translate-x-0.5 transition-transform">→</span>
            </p>
          </Link>
        </div>

        {/* Synchronized Financial Health Ribbon (Admins only) */}
        {isAdmin && data.monthlyFinancials && data.monthlyFinancials.revenue > 0 && (
          <div className="bg-gradient-to-r from-emerald-500/10 via-primary-500/5 to-white dark:to-slate-900 border border-emerald-500/20 dark:border-emerald-800/40 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-fade-in">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-white shrink-0 shadow-xs ${
                  data.monthlyFinancials.isProfit ? "bg-emerald-600" : "bg-red-600"
                }`}
              >
                {data.monthlyFinancials.isProfit ? "✓" : "!"}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-sm text-gray-900 dark:text-white">
                    {data.monthlyFinancials.isProfit
                      ? "Bilan Mensuel Positif (Bénéfice)"
                      : "Bilan Mensuel Déficitaire"}
                  </span>
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      data.monthlyFinancials.isProfit
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                        : "bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300"
                    }`}
                  >
                    Marge nette : {data.monthlyFinancials.margin}%
                  </span>
                </div>
                <p className="text-xs text-gray-600 dark:text-slate-300 mt-0.5 tabular-nums-fcfa">
                  Revenus encaissés :{" "}
                  <strong className="text-gray-900 dark:text-white">
                    {formatFCFA(data.monthlyFinancials.revenue)}
                  </strong>{" "}
                  · Dépenses saisies :{" "}
                  <strong className="text-red-600 dark:text-red-400">
                    -{formatFCFA(data.monthlyFinancials.expenses)}
                  </strong>{" "}
                  · Gain net :{" "}
                  <strong
                    className={
                      data.monthlyFinancials.isProfit
                        ? "text-emerald-700 dark:text-emerald-400 font-black"
                        : "text-red-700 dark:text-red-400 font-black"
                    }
                  >
                    {data.monthlyFinancials.isProfit ? "+" : ""}
                    {formatFCFA(data.monthlyFinancials.netProfit)}
                  </strong>
                </p>
              </div>
            </div>

            <Link
              href="/expenses"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 border border-emerald-200/80 dark:border-emerald-800/60 shadow-xs transition-colors self-start sm:self-auto shrink-0"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Gérer Dépenses &amp; Bilan</span>
              <ChevronRight className="w-3.5 h-3.5 text-gray-400 dark:text-slate-500" />
            </Link>
          </div>
        )}

        {/* Connected Workshop Pipeline */}
        <div className="card-bento space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                Pipeline de l&apos;atelier
              </h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Suivi des commandes de la réception à la remise client
              </p>
            </div>
            <span className="text-xs font-bold text-gray-600 dark:text-slate-300 tabular-nums-fcfa">
              {totalPipeline} commande{totalPipeline > 1 ? "s" : ""} au total
            </span>
          </div>

          {totalPipeline > 0 && (
            <div className="w-full h-2.5 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden flex gap-0.5">
              {statusConfig.map(({ key, label, bar }) => {
                const count = data.ordersByStatus[key] || 0;
                const pct = (count / totalPipeline) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={key}
                    style={{ width: `${pct}%` }}
                    className={`${bar} h-full transition-all duration-500`}
                    title={`${label} : ${count}`}
                  />
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {statusConfig.map(({ key, label, icon: Icon, bg, text, border }) => (
              <Link
                key={key}
                href={`/orders?status=${key}`}
                className={`rounded-xl bg-gray-50/70 dark:bg-slate-800/40 p-3.5 text-center border border-gray-100 dark:border-slate-800 transition-all group block ${border}`}
                title={`Filtrer par statut: ${label}`}
              >
                <div className={`w-9 h-9 ${bg} rounded-xl flex items-center justify-center mx-auto mb-2`}>
                  <Icon className={`w-4 h-4 ${text}`} />
                </div>
                <p className="text-xl font-black text-gray-900 dark:text-white tabular-nums-fcfa group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                  <AnimatedNumber value={data.ordersByStatus[key] || 0} formatAsFCFA={false} />
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 font-semibold">
                  {label}
                </p>
              </Link>
            ))}

            <Link
              href="/orders?late=true"
              className="rounded-xl bg-red-50/40 dark:bg-red-950/20 p-3.5 text-center border border-red-100/80 dark:border-red-900/40 hover:border-red-300 dark:hover:border-red-700 col-span-2 sm:col-span-1 transition-all group block"
              title="Afficher les commandes en retard de livraison"
            >
              <div className="w-9 h-9 bg-red-100/70 dark:bg-red-950/60 rounded-xl flex items-center justify-center mx-auto mb-2">
                <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400" />
              </div>
              <p className="text-xl font-black text-red-600 dark:text-red-400 tabular-nums-fcfa">
                <AnimatedNumber value={data.lateOrders} formatAsFCFA={false} />
              </p>
              <p className="text-xs text-red-600/80 dark:text-red-400/90 mt-0.5 font-semibold">
                En retard
              </p>
            </Link>
          </div>
        </div>

        {/* Modern Spline Chart (Owner / Admin only) */}
        {isAdmin && (
          <ModernAreaChart
            dailyRevenue={data.weeklyDailyRevenue || []}
            dailyOrders={data.weeklyDailyOrders || []}
          />
        )}

        {/* Top Services & Payment Methods (Filtered by period) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="card-bento flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold shadow-xs">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">
                      Top Services &amp; Articles
                    </h2>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Prestations les plus demandées ({currentPeriodMeta.subtitle})
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border border-primary-200/50 dark:border-primary-800/40">
                  {currentPeriodMeta.label}
                </span>
              </div>

              {!data.topServices || data.topServices.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-400 dark:text-slate-500">
                  <Package className="w-8 h-8 mx-auto mb-2 text-gray-300 dark:text-slate-600 opacity-60" />
                  <span>Aucun article déposé sur cette période</span>
                </div>
              ) : (
                <div className="space-y-3.5 my-2">
                  {data.topServices.map((service, idx) => {
                    const badgeStyles = [
                      "bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-300/80",
                      "bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-300 border-slate-300",
                      "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400 border-amber-200",
                      "bg-gray-100 dark:bg-slate-800/60 text-gray-700 dark:text-slate-400 border-gray-200 dark:border-slate-700",
                      "bg-gray-100 dark:bg-slate-800/60 text-gray-700 dark:text-slate-400 border-gray-200 dark:border-slate-700",
                    ];
                    return (
                      <div key={service.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center font-black text-[10px] border shrink-0 ${
                                badgeStyles[idx] || badgeStyles[4]
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-bold text-gray-900 dark:text-white truncate">
                              {service.name}
                            </span>
                            <span className="text-[11px] text-gray-400 dark:text-slate-500 shrink-0">
                              ({service.quantity} pièce{service.quantity > 1 ? "s" : ""})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums-fcfa">
                            <span className="font-bold text-gray-900 dark:text-white">
                              {formatFCFA(service.total)}
                            </span>
                            <span className="text-[10px] font-extrabold text-primary-600 dark:text-primary-400 min-w-[32px] text-right">
                              {service.percentage}%
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${Math.max(6, service.percentage)}%` }}
                            className="h-full bg-gradient-to-r from-primary-500 to-primary-600 rounded-full transition-all duration-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
              <span>Basé sur les commandes enregistrées</span>
              <Link
                href="/orders"
                className="font-semibold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1"
              >
                <span>Voir les commandes</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          <ModernDonutChart
            title={`Paiements · ${currentPeriodMeta.label}`}
            subtitle="Répartition en temps réel par canal"
            segments={paymentSegments}
            totalLabel="Total Encaissé"
            emptyMessage="Aucun encaissement enregistré sur cette période"
          />
        </div>

        {/* Action Center: Urgent & Today's Orders with 1-Click Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="card-bento flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-500" />
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">En retard</h2>
              </div>
              <Link
                href="/orders?late=true"
                className="text-sm font-medium text-red-600 dark:text-red-400 hover:underline"
              >
                Voir tout
              </Link>
            </div>

            {data.urgentOrders.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center bg-gray-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-gray-200 dark:border-slate-800">
                <CheckCircle2 className="w-10 h-10 text-gray-300 dark:text-slate-600 mb-2" />
                <p className="text-gray-500 dark:text-slate-400 text-sm font-medium">
                  Aucun retard !
                </p>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">
                  L&apos;équipe est à jour.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.urgentOrders.map((order) => renderOrderActionRow(order, "late"))}
              </div>
            )}
          </div>

          <div className="card-bento flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-emerald-500" />
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  À livrer aujourd&apos;hui
                </h2>
              </div>
              <Link
                href="/orders?status=PRET"
                className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Voir tout
              </Link>
            </div>

            {data.todaysOrders.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center bg-gray-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-gray-200 dark:border-slate-800">
                <Package className="w-10 h-10 text-gray-300 dark:text-slate-600 mb-2" />
                <p className="text-gray-500 dark:text-slate-400 text-sm font-medium">
                  Rien de prévu pour aujourd&apos;hui
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.todaysOrders.map((order) => renderOrderActionRow(order, "today"))}
              </div>
            )}
          </div>
        </div>

        {isScannerOpen && (
          <QrScannerModal
            onClose={() => setIsScannerOpen(false)}
            onScan={handleScan}
          />
        )}
      </div>
    </PullToRefresh>
  );
}
