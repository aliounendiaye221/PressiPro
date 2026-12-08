"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { SettingsServicesTab } from "@/components/settings-services-tab";
import { Package, Users, Plus, Zap, Store, Phone, Smartphone, Save, CheckCircle, X, UserX, UserCheck, Lock, KeyRound, Eye, EyeOff, Copy, Check, MessageSquare, AlertCircle, ShieldCheck, ExternalLink, Upload } from "lucide-react";
import { readOfflineCache, writeOfflineCache } from "@/lib/offline-cache";
import { enqueueOfflineAction } from "@/lib/offline-queue";
import { isValidWavePhoneNumber, normalizeWavePaymentLink } from "@/lib/wave-tenant";

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
}

interface TenantInfo {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  wavePaymentLink: string | null;
  waveNumber: string | null;
  omNumber: string | null;
  logoUrl: string | null;
  brandPrimaryColor: string | null;
  brandAccentColor: string | null;
  cinetpaySiteId?: string | null;
  cinetpayApiKey?: string | null;
  cinetpaySecretKey?: string | null;
  cinetpayEnabled?: boolean;
}

const TENANT_CACHE_KEY = "settings:tenant";
const USERS_CACHE_KEY = "settings:users";

export default function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const [tab, setTab] = useState<"pressing" | "services" | "users" | "security">("services");

  // Set default tab when user loads
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isAdmin) setTab("pressing");
  }, [isAdmin]);

  // Security / Personal password change
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);

  // Admin employee password reset modal
  const [resetModalUser, setResetModalUser] = useState<User | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState(false);
  const [copiedReset, setCopiedReset] = useState(false);

  // Tenant info
  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [tenantLoading, setTenantLoading] = useState(true);
  const [tenantForm, setTenantForm] = useState({
    name: "",
    address: "",
    phone: "",
    wavePaymentLink: "",
    waveNumber: "",
    omNumber: "",
    logoUrl: "",
    brandPrimaryColor: "#0f766e",
    brandAccentColor: "#ecfeff",
    cinetpaySiteId: "",
    cinetpayApiKey: "",
    cinetpaySecretKey: "",
    cinetpayEnabled: false,
  });
  const [tenantSaving, setTenantSaving] = useState(false);
  const [tenantSuccess, setTenantSuccess] = useState(false);
  const [tenantError, setTenantError] = useState("");
  const [tenantSyncMessage, setTenantSyncMessage] = useState("");

  // Users
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [showNewUser, setShowNewUser] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "AGENT" });
  const [userError, setUserError] = useState("");
  const [userActionLoading, setUserActionLoading] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    try {
      const res = await fetch("/api/users");
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
        writeOfflineCache(USERS_CACHE_KEY, data);
      }
    } catch {
      const cached = readOfflineCache<User[]>(USERS_CACHE_KEY);
      if (cached) {
        setUsers(cached.data);
      }
    }
    setUsersLoading(false);
  }, [isAdmin]);

  const fetchTenant = useCallback(async () => {
    if (!isAdmin) return;
    setTenantLoading(true);
    try {
      const res = await fetch("/api/tenant", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTenant(data);
        setTenantForm({
          name: data.name || "",
          address: data.address || "",
          phone: data.phone || "",
          wavePaymentLink: data.wavePaymentLink || "",
          waveNumber: data.waveNumber || "",
          omNumber: data.omNumber || "",
          logoUrl: data.logoUrl || "",
          brandPrimaryColor: data.brandPrimaryColor || "#0f766e",
          brandAccentColor: data.brandAccentColor || "#ecfeff",
          cinetpaySiteId: data.cinetpaySiteId || "",
          cinetpayApiKey: data.cinetpayApiKey || "",
          cinetpaySecretKey: data.cinetpaySecretKey || "",
          cinetpayEnabled: data.cinetpayEnabled || false,
        });
        writeOfflineCache(TENANT_CACHE_KEY, data);
      }
    } catch {
      const cached = readOfflineCache<TenantInfo>(TENANT_CACHE_KEY);
      if (cached) {
        const data = cached.data;
        setTenant(data);
        setTenantForm({
          name: data.name || "",
          address: data.address || "",
          phone: data.phone || "",
          wavePaymentLink: data.wavePaymentLink || "",
          waveNumber: data.waveNumber || "",
          omNumber: data.omNumber || "",
          logoUrl: data.logoUrl || "",
          brandPrimaryColor: data.brandPrimaryColor || "#0f766e",
          brandAccentColor: data.brandAccentColor || "#ecfeff",
          cinetpaySiteId: data.cinetpaySiteId || "",
          cinetpayApiKey: data.cinetpayApiKey || "",
          cinetpaySecretKey: data.cinetpaySecretKey || "",
          cinetpayEnabled: data.cinetpayEnabled || false,
        });
      }
    }
    setTenantLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers();
    fetchTenant();
  }, [fetchUsers, fetchTenant]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setTenantError("Veuillez sélectionner un fichier image valide (JPG, PNG, WebP).");
      return;
    }

    setTenantError("");
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Redimensionnement automatique sur Canvas (max 320x320) pour un logo net et léger (< 40 Ko)
        const maxDim = 320;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.88);
          setTenantForm((prev) => ({ ...prev, logoUrl: compressedDataUrl }));
          setTenantSuccess(false);
        }
      };
      img.onerror = () => {
        setTenantError("Impossible de lire l'image sélectionnée.");
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const normalizedWaveLink = normalizeWavePaymentLink(tenantForm.wavePaymentLink);
  const hasWaveLinkInput = tenantForm.wavePaymentLink.trim().length > 0;
  const waveLinkError =
    hasWaveLinkInput && !normalizedWaveLink
      ? "Format attendu : https://pay.wave.com/m/... (lien marchand Wave Business uniquement)."
      : "";
  const wavePhoneError =
    tenantForm.waveNumber.trim().length > 0 && !isValidWavePhoneNumber(tenantForm.waveNumber)
      ? "Numéro téléphone Wave invalide (chiffres uniquement, ex: 78 000 00 00)."
      : "";

  const saveTenant = async () => {
    setTenantError("");
    setTenantSyncMessage("");
    if (waveLinkError) {
      setTenantError(waveLinkError);
      return;
    }
    if (wavePhoneError) {
      setTenantError(wavePhoneError);
      return;
    }
    setTenantSaving(true);
    setTenantSuccess(false);

    const normalizedPayload = {
      ...tenantForm,
      wavePaymentLink: normalizedWaveLink || "",
      waveNumber: tenantForm.waveNumber.trim(),
    };

    const optimisticTenant: TenantInfo | null = tenant
      ? {
          ...tenant,
          ...normalizedPayload,
          address: tenantForm.address || null,
          phone: tenantForm.phone || null,
          wavePaymentLink: normalizedWaveLink,
          waveNumber: tenantForm.waveNumber.trim() || null,
          omNumber: tenantForm.omNumber || null,
          logoUrl: tenantForm.logoUrl || null,
          brandPrimaryColor: tenantForm.brandPrimaryColor || null,
          brandAccentColor: tenantForm.brandAccentColor || null,
          cinetpaySiteId: tenantForm.cinetpaySiteId || null,
          cinetpayApiKey: tenantForm.cinetpayApiKey || null,
          cinetpaySecretKey: tenantForm.cinetpaySecretKey || null,
          cinetpayEnabled: tenantForm.cinetpayEnabled,
        }
      : null;

    if (!navigator.onLine && optimisticTenant) {
      enqueueOfflineAction({
        type: "UPDATE_TENANT",
        request: {
          url: "/api/tenant",
          method: "PUT",
          body: normalizedPayload,
        },
      });
      setTenant(optimisticTenant);
      writeOfflineCache(TENANT_CACHE_KEY, optimisticTenant);
      setTenantSuccess(true);
      setTenantSyncMessage("Personnalisation enregistree hors ligne. Elle sera synchronisee automatiquement.");
      setTenantSaving(false);
      return;
    }

    try {
      const res = await fetch("/api/tenant", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizedPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Erreur lors de la sauvegarde";
        setTenantError(msg);
        toast.error(msg);
        return;
      }
      setTenant(data);
      setTenantForm((prev) => ({
        ...prev,
        wavePaymentLink: data.wavePaymentLink || "",
        waveNumber: data.waveNumber || "",
      }));
      writeOfflineCache(TENANT_CACHE_KEY, data);
      setTenantSuccess(true);
      toast.success("Paramètres du pressing sauvegardés");
      setTimeout(() => setTenantSuccess(false), 3000);
    } catch {
      if (optimisticTenant) {
        enqueueOfflineAction({
          type: "UPDATE_TENANT",
          request: {
            url: "/api/tenant",
            method: "PUT",
            body: normalizedPayload,
          },
        });
        setTenant(optimisticTenant);
        writeOfflineCache(TENANT_CACHE_KEY, optimisticTenant);
        setTenantSuccess(true);
        setTenantSyncMessage("Personnalisation enregistree hors ligne. Elle sera synchronisee automatiquement.");
      } else {
        setTenantError("Erreur réseau");
      }
    } finally {
      setTenantSaving(false);
    }
  };

  const createUser = async () => {
    setUserError("");
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Erreur lors de la création";
        setUserError(msg);
        toast.error(msg);
        return;
      }
      setShowNewUser(false);
      setNewUser({ name: "", email: "", password: "", role: "AGENT" });
      toast.success("Utilisateur créé avec succès");
      fetchUsers();
    } catch {
      setUserError("Erreur réseau");
      toast.error("Erreur réseau");
    }
  };

  const toggleUserActive = async (userId: string, active: boolean) => {
    setUserActionLoading(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !active }),
      });
      if (res.ok) {
        toast.success(active ? "Utilisateur désactivé" : "Utilisateur réactivé");
        fetchUsers();
      } else {
        const data = await res.json();
        setUserError(data.error || "Erreur");
        toast.error(data.error || "Erreur");
      }
    } catch {
      setUserError("Erreur réseau");
      toast.error("Erreur réseau");
    }
    setUserActionLoading(null);
  };

  const changeUserRole = async (userId: string, newRole: string) => {
    setUserActionLoading(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        toast.success("Rôle mis à jour");
        fetchUsers();
      } else {
        const data = await res.json();
        setUserError(data.error || "Erreur");
        toast.error(data.error || "Erreur");
      }
    } catch {
      setUserError("Erreur réseau");
      toast.error("Erreur réseau");
    }
    setUserActionLoading(null);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess(false);

    if (!pwForm.currentPassword) {
      setPwError("Veuillez renseigner votre mot de passe actuel");
      return;
    }
    if (pwForm.newPassword.length < 10) {
      setPwError("Le nouveau mot de passe doit comporter au moins 10 caractères (majuscule, minuscule, chiffre et symbole)");
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError("Les mots de passe ne correspondent pas");
      return;
    }

    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || "Erreur lors du changement de mot de passe");
        toast.error(data.error || "Erreur lors du changement de mot de passe");
      } else {
        setPwSuccess(true);
        setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
        toast.success("Mot de passe modifié avec succès");
        setTimeout(() => setPwSuccess(false), 5000);
      }
    } catch {
      setPwError("Erreur réseau");
      toast.error("Erreur réseau");
    } finally {
      setPwLoading(false);
    }
  };

  const generateRandomPassword = () => {
    const chars = "23456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `Pressi#${code}`;
  };

  const handleOpenResetModal = (u: User) => {
    setResetModalUser(u);
    setResetPasswordValue(generateRandomPassword());
    setResetError("");
    setResetSuccess(false);
    setCopiedReset(false);
  };

  const handleAdminResetPassword = async () => {
    if (!resetModalUser) return;
    if (!resetPasswordValue || resetPasswordValue.length < 10) {
      setResetError("Le mot de passe doit contenir au moins 10 caractères (maj., min., chiffre et symbole)");
      return;
    }
    setResetLoading(true);
    setResetError("");
    try {
      const res = await fetch(`/api/users/${resetModalUser.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPasswordValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error || "Erreur lors de la réinitialisation");
        toast.error(data.error || "Erreur lors de la réinitialisation");
      } else {
        setResetSuccess(true);
        toast.success(`Mot de passe réinitialisé pour ${resetModalUser.name}`);
      }
    } catch {
      setResetError("Erreur réseau");
      toast.error("Erreur réseau");
    } finally {
      setResetLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedReset(true);
    toast.info("Mot de passe copié");
    setTimeout(() => setCopiedReset(false), 2500);
  };

  const getWhatsAppShareUrl = (targetUser: User, pass: string) => {
    const message = encodeURIComponent(
      `Bonjour ${targetUser.name},\n\nVoici vos nouveaux accès pour l'application PressiPro :\n👉 Identifiant : ${targetUser.email}\n👉 Mot de passe temporaire : ${pass}\n\nConnectez-vous dès maintenant sur l'application.`
    );
    return `https://wa.me/?text=${message}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Paramètres</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">Gérez vos services, utilisateurs et la sécurité de votre compte</p>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-1 bg-gray-100 dark:bg-slate-900 p-1 rounded-xl w-fit min-w-max border border-gray-200 dark:border-slate-800">
        {isAdmin && (
          <button
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 cursor-pointer ${tab === "pressing" ? "bg-white dark:bg-slate-800 text-primary-700 dark:text-primary-300 shadow-sm" : "text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"}`}
            onClick={() => setTab("pressing")}
          >
            <Store className="w-4 h-4" /> Mon Pressing
          </button>
        )}
        <button
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 cursor-pointer ${tab === "services" ? "bg-white dark:bg-slate-800 text-primary-700 dark:text-primary-300 shadow-sm" : "text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"}`}
          onClick={() => setTab("services")}
        >
          <Package className="w-4 h-4" /> Services & Articles
        </button>
        {isAdmin && (
          <button
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 cursor-pointer ${tab === "users" ? "bg-white dark:bg-slate-800 text-primary-700 dark:text-primary-300 shadow-sm" : "text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"}`}
            onClick={() => setTab("users")}
          >
            <Users className="w-4 h-4" /> Utilisateurs
          </button>
        )}
        <button
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 cursor-pointer ${tab === "security" ? "bg-white dark:bg-slate-800 text-primary-700 dark:text-primary-300 shadow-sm" : "text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"}`}
          onClick={() => setTab("security")}
        >
          <Lock className="w-4 h-4" /> Sécurité
        </button>
        </div>
      </div>

      {/* Mon Pressing Tab */}
      {tab === "pressing" && isAdmin && (
        <div className="max-w-xl space-y-4">
          {tenantLoading ? (
            <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" /></div>
          ) : (
            <div className="card space-y-5">
              <div>
                <h2 className="font-semibold text-lg text-gray-900 dark:text-white flex items-center gap-2"><Store className="w-5 h-5 text-primary-600 dark:text-primary-400" /> Informations du pressing</h2>
                <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">Ces informations apparaîtront sur vos reçus et factures</p>
              </div>

              {tenantError && <p className="text-red-500 text-sm">{tenantError}</p>}
              {tenantSyncMessage && <p className="text-sky-700 dark:text-sky-300 text-sm bg-sky-50 dark:bg-sky-950/40 p-3 rounded-lg">{tenantSyncMessage}</p>}
              {tenantSuccess && (
                <div className="flex items-center gap-2 text-green-600 dark:text-emerald-400 text-sm bg-green-50 dark:bg-emerald-950/40 p-3 rounded-lg">
                  <CheckCircle className="w-4 h-4" /> Informations sauvegardées avec succès
                </div>
              )}

              {tenantForm.logoUrl ? (
                <div className="flex items-center gap-3 rounded-2xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tenantForm.logoUrl} alt="Logo du pressing" className="h-16 w-16 rounded-2xl object-cover ring-1 ring-gray-200 dark:ring-slate-700" />
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">Aperçu du logo</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">Ce logo sera affiché dans l&apos;application et sur les reçus PDF.</p>
                  </div>
                </div>
              ) : null}

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Nom du pressing *</label>
                  <input
                    className="input-field"
                    value={tenantForm.name}
                    onChange={(e) => setTenantForm({ ...tenantForm, name: e.target.value })}
                    placeholder="Ex: Pressing Excellence"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Adresse</label>
                  <input
                    className="input-field"
                    value={tenantForm.address}
                    onChange={(e) => setTenantForm({ ...tenantForm, address: e.target.value })}
                    placeholder="Ex: Rue 10, Rufisque"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">
                    Logo du pressing
                  </label>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 shadow-xs">
                    {/* Visual Preview / Avatar */}
                    <div className="relative group shrink-0">
                      {tenantForm.logoUrl ? (
                        <div className="relative">
                          <img
                            src={tenantForm.logoUrl}
                            alt="Logo pressing"
                            className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-slate-700 shadow-sm bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setTenantForm({ ...tenantForm, logoUrl: "" })}
                            className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-red-600 text-white shadow-md hover:bg-red-700 transition-colors cursor-pointer"
                            title="Supprimer le logo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div
                          className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-xl shadow-sm"
                          style={{ backgroundColor: tenantForm.brandPrimaryColor || "#0f766e" }}
                        >
                          {(tenantForm.name || "PP").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>

                    {/* Import Controls */}
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition-all cursor-pointer shadow-sm active:scale-98">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Importer depuis la galerie / photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className="hidden"
                          />
                        </label>

                        {tenantForm.logoUrl && (
                          <button
                            type="button"
                            onClick={() => setTenantForm({ ...tenantForm, logoUrl: "" })}
                            className="px-3 py-2 rounded-xl border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
                          >
                            Retirer le logo
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        Choisissez une photo ou le logo de votre pressing depuis votre téléphone ou ordinateur. Il sera automatiquement optimisé et affiché sur vos reçus clients.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 p-4 space-y-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">Identité visuelle des reçus</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Choisissez une couleur forte et une teinte claire pour personnaliser vos reçus clients sans changer leur format.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Couleur principale</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          className="h-11 w-14 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1"
                          value={tenantForm.brandPrimaryColor}
                          onChange={(e) => setTenantForm({ ...tenantForm, brandPrimaryColor: e.target.value })}
                        />
                        <input
                          className="input-field font-mono"
                          value={tenantForm.brandPrimaryColor}
                          onChange={(e) => setTenantForm({ ...tenantForm, brandPrimaryColor: e.target.value })}
                          placeholder="#0f766e"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">Teinte secondaire</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          className="h-11 w-14 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1"
                          value={tenantForm.brandAccentColor}
                          onChange={(e) => setTenantForm({ ...tenantForm, brandAccentColor: e.target.value })}
                        />
                        <input
                          className="input-field font-mono"
                          value={tenantForm.brandAccentColor}
                          onChange={(e) => setTenantForm({ ...tenantForm, brandAccentColor: e.target.value })}
                          placeholder="#ecfeff"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 dark:border-slate-700 bg-white overflow-hidden shadow-xs">
                    <div className="h-3" style={{ backgroundColor: tenantForm.brandPrimaryColor }} />
                    <div className="p-4" style={{ backgroundColor: tenantForm.brandAccentColor }}>
                      <div className="flex items-center gap-3">
                        {tenantForm.logoUrl ? (
                          <img
                            src={tenantForm.logoUrl}
                            alt="Logo"
                            className="h-12 w-12 rounded-2xl object-cover shadow-sm border border-black/10 bg-white"
                          />
                        ) : (
                          <div
                            className="h-12 w-12 rounded-2xl flex items-center justify-center text-white font-bold shadow-sm"
                            style={{ backgroundColor: tenantForm.brandPrimaryColor }}
                          >
                            {(tenantForm.name || "PP").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "PP"}
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Aperçu direct de la marque</p>
                          <p className="text-base font-bold text-gray-900">{tenantForm.name || "Votre pressing"}</p>
                          <p className="text-xs text-gray-600">Vos reçus PDF et pages de suivi afficheront ces couleurs et votre logo.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                    <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Téléphone</span>
                  </label>
                  <input
                    className="input-field"
                    value={tenantForm.phone}
                    onChange={(e) => setTenantForm({ ...tenantForm, phone: e.target.value })}
                    placeholder="+221 77 000 00 00"
                  />
                </div>

                <div className="border-t border-gray-200 dark:border-slate-800 pt-4 space-y-4">
                  <div className="rounded-2xl border border-[#1DA1F2]/25 dark:border-sky-800/60 bg-sky-50/40 dark:bg-sky-950/30 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                          <Smartphone className="w-4 h-4 text-[#1DA1F2]" />
                          Configuration des paiements Wave
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                          Chaque pressing encaisse ses clients exclusivement sur son propre compte Wave Business.
                        </p>
                      </div>
                      {normalizedWaveLink ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle className="w-3.5 h-3.5" />
                          Actif (paiement direct sur votre compte)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Non configuré
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-sm font-medium text-gray-700 dark:text-slate-300">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block w-3 h-3 rounded-full bg-[#1DA1F2]"></span>
                            Lien de paiement Wave (Wave Business)
                          </span>
                        </label>
                        {normalizedWaveLink && (
                          <a
                            href={normalizedWaveLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0c85d0] dark:text-sky-400 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Vérifier mon lien Wave
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        className={`input-field ${waveLinkError ? "border-red-400 focus:border-red-500" : ""}`}
                        value={tenantForm.wavePaymentLink}
                        onChange={(e) => setTenantForm({ ...tenantForm, wavePaymentLink: e.target.value })}
                        placeholder="https://pay.wave.com/m/M_sn_.../c/sn/"
                      />
                      {waveLinkError ? (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400 font-medium">{waveLinkError}</p>
                      ) : (
                        <p className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                          Collez votre lien marchand personnel Wave Business (<code className="text-[#0c85d0] dark:text-sky-400">https://pay.wave.com/m/...</code>).
                        </p>
                      )}
                      {!hasWaveLinkInput && (
                        <p className="mt-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                          Sans lien Wave configuré, le bouton « Payer avec Wave » sera masqué pour vos clients et le règlement se fera en espèces.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-sky-100 dark:border-sky-900/50">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block w-3 h-3 rounded-full bg-[#1DA1F2]/70"></span>
                            Numéro de téléphone Wave (optionnel)
                          </span>
                        </label>
                        <input
                          className={`input-field ${wavePhoneError ? "border-red-400 focus:border-red-500" : ""}`}
                          value={tenantForm.waveNumber}
                          onChange={(e) => setTenantForm({ ...tenantForm, waveNumber: e.target.value })}
                          placeholder="78 000 00 00"
                        />
                        {wavePhoneError ? (
                          <p className="mt-1 text-xs text-red-600 dark:text-red-400 font-medium">{wavePhoneError}</p>
                        ) : (
                          <p className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                            Affiché uniquement à titre informatif sur vos reçus imprimés.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block w-3 h-3 rounded-full bg-orange-500"></span>
                            Orange Money (optionnel)
                          </span>
                        </label>
                        <input
                          className="input-field"
                          value={tenantForm.omNumber}
                          onChange={(e) => setTenantForm({ ...tenantForm, omNumber: e.target.value })}
                          placeholder="77 000 00 00"
                        />
                        <p className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                          Affiché sur les reçus clients pour le règlement Orange Money.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>


              </div>

              <button
                className="btn-primary"
                onClick={saveTenant}
                disabled={tenantSaving || !tenantForm.name || Boolean(waveLinkError) || Boolean(wavePhoneError)}
              >
                <Save className="w-4 h-4" /> {tenantSaving ? "Sauvegarde..." : "Sauvegarder"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Services Tab */}
      {tab === "services" && <SettingsServicesTab isAdmin={isAdmin} />}

      {/* Users Tab */}
      {tab === "users" && isAdmin && (
        <div className="space-y-3">
          {userError && <p className="text-red-500 dark:text-red-300 text-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 rounded-lg">{userError}</p>}

          <button className="btn-primary text-xs" onClick={() => { setShowNewUser(true); setUserError(""); }}>
            <Plus className="w-3.5 h-3.5" /> Nouvel utilisateur
          </button>

          {showNewUser && (
            <div className="card space-y-3 border-2 border-primary-200 dark:border-primary-800/60">
              <h3 className="font-semibold text-sm text-primary-700 dark:text-primary-300">Nouvel utilisateur</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Nom *" className="input-field" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
                <input type="email" placeholder="Email *" className="input-field" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="password" minLength={10} placeholder="Mot de passe * (min. 10 car., ex: Pressi#2026)" className="input-field" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
                <select className="input-field" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                  <option value="AGENT">Agent</option>
                  <option value="ADMIN">Administrateur</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button className="btn-primary text-xs" onClick={createUser} disabled={!newUser.name || !newUser.email || !newUser.password}>Créer</button>
                <button className="btn-secondary text-xs" onClick={() => setShowNewUser(false)}>Annuler</button>
              </div>
            </div>
          )}

          {usersLoading ? (
            <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" /></div>
          ) : users.length === 0 ? (
            <div className="card text-center py-8 text-gray-400 dark:text-slate-500">Aucun utilisateur</div>
          ) : (
            <div className="grid gap-2">
              {users.map((u) => (
                <div key={u.id} className={`card flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2 ${!u.active ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm ${u.active ? "bg-gradient-to-br from-primary-400 to-primary-600" : "bg-gray-400 dark:bg-slate-600"}`}>
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{u.name}</p>
                      <p className="text-sm text-gray-500 dark:text-slate-400">{u.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Role badge + change */}
                    {u.id !== user?.id ? (
                      <select
                        className="text-xs border border-gray-200 dark:border-slate-700 rounded-lg px-2 py-1 bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200"
                        value={u.role}
                        onChange={(e) => changeUserRole(u.id, e.target.value)}
                        disabled={userActionLoading === u.id}
                      >
                        <option value="AGENT">Agent</option>
                        <option value="ADMIN">Admin</option>
                      </select>
                    ) : (
                      <span className={`badge ${u.role === "ADMIN" || u.role === "SUPER_ADMIN" ? "bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300" : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300"}`}>
                        {u.role === "SUPER_ADMIN" ? "Super Admin" : u.role}
                      </span>
                    )}

                    {/* Toggle active */}
                    {u.id !== user?.id && (
                      <button
                        className={`text-xs flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${u.active ? "text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40" : "text-green-600 dark:text-emerald-400 hover:bg-green-50 dark:hover:bg-emerald-950/40"}`}
                        onClick={() => toggleUserActive(u.id, u.active)}
                        disabled={userActionLoading === u.id}
                      >
                        {u.active ? <><UserX className="w-3 h-3" /> Désactiver</> : <><UserCheck className="w-3 h-3" /> Réactiver</>}
                      </button>
                    )}

                    {/* Reset password button for employees */}
                    {u.id !== user?.id && (
                      <button
                        type="button"
                        className="text-xs flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition-colors"
                        onClick={() => handleOpenResetModal(u)}
                        title="Réinitialiser le mot de passe"
                      >
                        <KeyRound className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span className="hidden sm:inline">Réinitialiser</span> MDP
                      </button>
                    )}

                    {!u.active && <span className="badge bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">Inactif</span>}
                    {u.id === user?.id && <span className="badge bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs">Vous</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Réinitialiser mot de passe employé (Admin only) */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card bg-white dark:bg-slate-900 max-w-md w-full shadow-2xl border border-gray-100 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white text-sm sm:text-base">Réinitialiser le mot de passe</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">{resetModalUser.name} ({resetModalUser.email})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalUser(null)}
                className="text-gray-400 dark:text-slate-400 hover:text-gray-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetError && (
              <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
                {resetError}
              </div>
            )}

            {!resetSuccess ? (
              <div className="space-y-4">
                <p className="text-xs text-gray-600 dark:text-slate-400">
                  Définissez un nouveau mot de passe pour cet employé. Son compte sera également déverrouillé automatiquement s&apos;il était bloqué.
                </p>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-gray-700 dark:text-slate-300">Nouveau mot de passe temporaire</label>
                    <button
                      type="button"
                      onClick={() => setResetPasswordValue(generateRandomPassword())}
                      className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 font-medium flex items-center gap-1"
                    >
                      <Zap className="w-3 h-3" /> Générer un mot de passe
                    </button>
                  </div>
                  <input
                    type="text"
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    className="input-field font-mono text-sm tracking-wide bg-gray-50 dark:bg-slate-800"
                    placeholder="Ex: Pressi#9248"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetModalUser(null)}
                    className="btn-secondary text-xs"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleAdminResetPassword}
                    disabled={resetLoading || !resetPasswordValue || resetPasswordValue.length < 10}
                    className="btn-primary text-xs"
                  >
                    {resetLoading ? "Enregistrement..." : "Confirmer la réinitialisation"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-green-50 dark:bg-emerald-950/40 border border-green-200 dark:border-emerald-800/60 rounded-xl text-green-800 dark:text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 shrink-0 text-green-600 dark:text-emerald-400" />
                  <span>Le mot de passe de <strong>{resetModalUser.name}</strong> a été réinitialisé avec succès !</span>
                </div>

                <div className="p-3 bg-gray-50 dark:bg-slate-800/60 rounded-xl border border-gray-200 dark:border-slate-700 space-y-2">
                  <span className="text-[11px] text-gray-500 dark:text-slate-400 uppercase tracking-wider font-semibold">Nouveaux identifiants à transmettre :</span>
                  <div className="flex items-center justify-between font-mono text-sm bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-gray-200 dark:border-slate-700">
                    <span className="select-all font-bold text-gray-900 dark:text-white">{resetPasswordValue}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(resetPasswordValue)}
                      className="text-xs flex items-center gap-1 text-primary-600 dark:text-primary-400 hover:text-primary-700 px-2 py-1 rounded hover:bg-primary-50 dark:hover:bg-primary-950/50"
                    >
                      {copiedReset ? <><Check className="w-3.5 h-3.5 text-green-600 dark:text-emerald-400" /> Copié</> : <><Copy className="w-3.5 h-3.5" /> Copier</>}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <a
                    href={getWhatsAppShareUrl(resetModalUser, resetPasswordValue)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs flex items-center justify-center gap-1.5 flex-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Envoyer sur WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setResetModalUser(null);
                      setResetSuccess(false);
                    }}
                    className="btn-secondary text-xs"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Security Tab */}
      {tab === "security" && (
        <div className="max-w-2xl space-y-6">
          <div className="card space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0 border border-primary-100 dark:border-primary-900/60">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Changer mon mot de passe</h2>
                <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
                  Mettez à jour vos identifiants pour sécuriser l&apos;accès à votre compte PressiPro.
                </p>
              </div>
            </div>

            {pwError && (
              <div className="flex items-center gap-2 p-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{pwError}</span>
              </div>
            )}

            {pwSuccess && (
              <div className="flex items-center gap-2 p-3 text-sm text-green-700 dark:text-emerald-300 bg-green-50 dark:bg-emerald-950/40 border border-green-200 dark:border-emerald-800/60 rounded-xl animate-fade-in">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>Votre mot de passe a été modifié avec succès !</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                  Mot de passe actuel *
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? "text" : "password"}
                    required
                    className="input-field pr-10"
                    placeholder="Votre mot de passe actuel"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw(!showCurrentPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                    Nouveau mot de passe *
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPw ? "text" : "password"}
                      required
                      minLength={10}
                      className="input-field pr-10"
                      placeholder="Minimum 10 caractères"
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">Min. 10 caractères (majuscule, minuscule, chiffre et caractère spécial)</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                    Confirmer le nouveau mot de passe *
                  </label>
                  <input
                    type={showNewPw ? "text" : "password"}
                    required
                    minLength={10}
                    className="input-field"
                    placeholder="Répétez le nouveau mot de passe"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  />
                  {pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword && (
                    <p className="text-[11px] text-red-500 dark:text-red-400 mt-1">Les mots de passe ne correspondent pas</p>
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={pwLoading || !pwForm.currentPassword || pwForm.newPassword.length < 10 || pwForm.newPassword !== pwForm.confirmPassword}
                  className="btn-primary w-full sm:w-auto"
                >
                  {pwLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Modification en cours...</span>
                    </div>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Mettre à jour le mot de passe</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Account info card */}
          <div className="card bg-gray-50/70 dark:bg-slate-900/60 border border-gray-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-slate-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary-600 dark:text-primary-400" />
              Informations de session
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600 dark:text-slate-400">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700">
                <span className="text-gray-400 dark:text-slate-500 block mb-0.5">Utilisateur connecté</span>
                <span className="font-semibold text-gray-800 dark:text-white">{user?.name} ({user?.email})</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700">
                <span className="text-gray-400 dark:text-slate-500 block mb-0.5">Rôle & Permissions</span>
                <span className="font-semibold text-gray-800 dark:text-white">
                  {user?.role === "SUPER_ADMIN" ? "Super Administrateur" : user?.role === "ADMIN" ? "Administrateur Pressing" : "Agent de comptoir"}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              Vos sessions sont chiffrées avec des jetons JWT sécurisés et vos mots de passe sont protégés par un hachage bcrypt conforme aux standards de l&apos;industrie.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
