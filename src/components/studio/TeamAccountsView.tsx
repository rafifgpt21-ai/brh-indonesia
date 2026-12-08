"use client";

import { useMemo, useState } from "react";
import {
  EDITOR_ROLES,
  NEWS_CATEGORIES,
  PERMISSION_LIST,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type CategoryItem,
  type EditorAccount,
  type EditorPermissions,
  type EditorRole,
  type ExpertColumnistItem,
  type NewsCategory,
  type PermissionKey,
} from "@/lib/news-types";
import {
  canManageTargetAccount,
  getPermissions,
  getRoleDefaultPermissions,
  ROLE_RANK,
} from "@/lib/permissions";
import { formatShortDateWib, getInitials } from "@/lib/format";
import { TactileSelect } from "@/components/TactileSelect";
import {
  IconAlertCircle,
  IconCheck,
  IconCheckCircle,
  IconClose,
  IconCopy,
  IconEye,
  IconEyeOff,
  IconKey,
  IconLogOut,
  IconPen,
  IconPlus,
  IconSearch,
  IconShield,
  IconSparkles,
  IconTrash,
} from "@/components/Icons";

interface TeamAccountsViewProps {
  currentUser: EditorAccount;
  users: EditorAccount[];
  categories?: CategoryItem[];
  experts?: ExpertColumnistItem[];
  onUsersChange: (users: EditorAccount[]) => void;
  onRefreshCurrentUser: () => Promise<void>;
  onRefreshExperts?: () => Promise<void>;
}

interface UserModalState {
  mode: "create" | "edit";
  target?: EditorAccount;
}

interface CreatedCredentialSummary {
  name: string;
  username: string;
  email: string;
  password: string;
  roleLabel: string;
  isReset?: boolean;
}

function generateStrongPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "#@!$%&*";
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(symbols),
  ];
  while (chars.length < 12) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function suggestUsername(fullName: string): string {
  return fullName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, ".")
    .slice(0, 24);
}

export function TeamAccountsView({
  currentUser,
  users,
  categories,
  experts = [],
  onUsersChange,
  onRefreshCurrentUser,
  onRefreshExperts,
}: TeamAccountsViewProps) {
  const actorPerms = getPermissions(currentUser);
  const categoryNames = useMemo<string[]>(() => {
    const active = (categories ?? []).filter((c) => c.active).map((c) => c.name);
    return active.length > 0 ? active : [...NEWS_CATEGORIES];
  }, [categories]);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | EditorRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [banner, setBanner] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [modal, setModal] = useState<UserModalState | null>(null);
  const [modalTab, setModalTab] = useState<"profile" | "access">("profile");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<EditorRole>("REPORTER");
  const [desk, setDesk] = useState<string>(NEWS_CATEGORIES[0]);
  const [jobTitle, setJobTitle] = useState("Reporter");
  const [bio, setBio] = useState("");
  const [ukwLevel, setUkwLevel] = useState("");
  const [showInMasthead, setShowInMasthead] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [active, setActive] = useState(true);
  const [customPerms, setCustomPerms] = useState<Partial<EditorPermissions>>({});
  const [allowedCategories, setAllowedCategories] = useState<NewsCategory[]>([]);
  const [clearedExpertIds, setClearedExpertIds] = useState<string[]>([]);

  const [credSummary, setCredSummary] = useState<CreatedCredentialSummary | null>(null);
  const [copiedKey, setCopiedKey] = useState<"plain" | "wa" | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<EditorAccount | null>(null);
  const [reassignToId, setReassignToId] = useState(currentUser.id);
  const [deleting, setDeleting] = useState(false);

  const assignableRoles = useMemo(() => {
    if (currentUser.role === "SUPER_ADMIN") return EDITOR_ROLES;
    return EDITOR_ROLES.filter(
      (r) => r !== "SUPER_ADMIN" && ROLE_RANK[r] <= ROLE_RANK[currentUser.role],
    );
  }, [currentUser.role]);

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "INACTIVE" && u.active) return false;
      if (!needle) return true;
      return (
        u.name.toLowerCase().includes(needle) ||
        u.username.toLowerCase().includes(needle) ||
        u.email.toLowerCase().includes(needle) ||
        u.desk.toLowerCase().includes(needle) ||
        u.jobTitle.toLowerCase().includes(needle)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const openCreateModal = () => {
    setModal({ mode: "create" });
    setModalTab("profile");
    setFormError(null);
    setName("");
    setUsername("");
    setUsernameEdited(false);
    setEmail("");
    setPhone("");
    setRole("REPORTER");
    setDesk(categoryNames[0] ?? NEWS_CATEGORIES[0]);
    setJobTitle("Reporter");
    setBio("");
    setUkwLevel("");
    setShowInMasthead(true);
    setPassword(generateStrongPassword());
    setShowPassword(true);
    setMustChangePassword(true);
    setActive(true);
    setCustomPerms({});
    setAllowedCategories([]);
    setClearedExpertIds([]);
  };

  const openEditModal = (target: EditorAccount) => {
    setModal({ mode: "edit", target });
    setModalTab("profile");
    setFormError(null);
    setName(target.name);
    setUsername(target.username);
    setUsernameEdited(true);
    setEmail(target.email);
    setPhone(target.phone ?? "");
    setRole(target.role);
    setDesk(target.desk);
    setJobTitle(target.jobTitle);
    setBio(target.bio ?? "");
    setUkwLevel(target.ukwLevel ?? "");
    setShowInMasthead(target.showInMasthead ?? true);
    setPassword("");
    setShowPassword(false);
    setMustChangePassword(target.mustChangePassword);
    setActive(target.active);
    setCustomPerms(target.customPermissions ? { ...target.customPermissions } : {});
    setAllowedCategories([...target.allowedCategories]);
    setClearedExpertIds([...(target.clearedExpertIds ?? [])]);
  };

  const effectiveModalPerms = useMemo(() => {
    if (role === "SUPER_ADMIN") return getRoleDefaultPermissions("SUPER_ADMIN");
    const defaults = getRoleDefaultPermissions(role);
    return { ...defaults, ...customPerms };
  }, [role, customPerms]);

  const togglePermission = (key: PermissionKey) => {
    if (role === "SUPER_ADMIN") return;
    const defaults = getRoleDefaultPermissions(role);
    const currentVal = customPerms[key] ?? defaults[key];
    const nextVal = !currentVal;
    setCustomPerms((prev) => {
      const next = { ...prev };
      if (nextVal === defaults[key]) {
        delete next[key];
      } else {
        next[key] = nextVal;
      }
      return next;
    });
  };

  const toggleAllowedCategory = (cat: NewsCategory) => {
    setAllowedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const toggleClearedExpert = (expertId: string) => {
    setClearedExpertIds((prev) =>
      prev.includes(expertId) ? prev.filter((id) => id !== expertId) : [...prev, expertId],
    );
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setFormError(null);
    setSaving(true);

    try {
      if (modal.mode === "create") {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            username,
            email,
            phone: phone || null,
            role,
            desk,
            jobTitle,
            bio: bio || null,
            ukwLevel: ukwLevel.trim() || null,
            showInMasthead,
            password,
            mustChangePassword,
            active,
            customPermissions: Object.keys(customPerms).length > 0 ? customPerms : null,
            allowedCategories,
            ...(actorPerms.canManageExperts ? { clearedExpertIds } : {}),
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; user?: EditorAccount };
        if (!res.ok || !data.ok || !data.user) {
          setFormError(data.error ?? "Gagal membuat akun.");
          setSaving(false);
          return;
        }
        onUsersChange([...users, data.user]);
        if (onRefreshExperts && actorPerms.canManageExperts) {
          void onRefreshExperts();
        }
        setModal(null);
        setCredSummary({
          name: data.user.name,
          username: data.user.username,
          email: data.user.email,
          password,
          roleLabel: ROLE_LABELS[data.user.role],
        });
        setBanner({ type: "ok", text: `Akun ${data.user.name} berhasil ditambahkan.` });
      } else if (modal.target) {
        const payload: Record<string, unknown> = {
          name,
          username,
          email,
          phone: phone || null,
          role,
          desk,
          jobTitle,
          bio: bio || null,
          ukwLevel: ukwLevel.trim() || null,
          showInMasthead,
          active,
          mustChangePassword,
          customPermissions: Object.keys(customPerms).length > 0 ? customPerms : null,
          allowedCategories,
          ...(actorPerms.canManageExperts ? { clearedExpertIds } : {}),
        };
        if (password.trim()) {
          payload.newPassword = password.trim();
        }
        const res = await fetch(`/api/users/${modal.target.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; user?: EditorAccount };
        if (!res.ok || !data.ok || !data.user) {
          setFormError(data.error ?? "Gagal memperbarui akun.");
          setSaving(false);
          return;
        }
        onUsersChange(users.map((u) => (u.id === data.user!.id ? data.user! : u)));
        if (onRefreshExperts && actorPerms.canManageExperts) {
          void onRefreshExperts();
        }
        if (data.user.id === currentUser.id) {
          await onRefreshCurrentUser();
        }
        setModal(null);
        if (password.trim()) {
          setCredSummary({
            name: data.user.name,
            username: data.user.username,
            email: data.user.email,
            password: password.trim(),
            roleLabel: ROLE_LABELS[data.user.role],
            isReset: true,
          });
        }
        setBanner({ type: "ok", text: `Perubahan akun ${data.user.name} disimpan.` });
      }
    } catch {
      setFormError("Gagal menghubungi server. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (target: EditorAccount) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !target.active }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; user?: EditorAccount };
      if (!res.ok || !data.ok || !data.user) {
        setBanner({ type: "error", text: data.error ?? "Gagal mengubah status akun." });
        return;
      }
      onUsersChange(users.map((u) => (u.id === data.user!.id ? data.user! : u)));
      setBanner({
        type: "ok",
        text: data.user.active
          ? `Akun ${data.user.name} diaktifkan kembali.`
          : `Akun ${data.user.name} dinonaktifkan dan sesinya dicabut.`,
      });
    } catch {
      setBanner({ type: "error", text: "Gagal mengubah status akun." });
    }
  };

  const handleRevokeSessions = async (target: EditorAccount) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeSessions: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; user?: EditorAccount };
      if (!res.ok || !data.ok || !data.user) {
        setBanner({ type: "error", text: data.error ?? "Gagal mencabut sesi." });
        return;
      }
      onUsersChange(users.map((u) => (u.id === data.user!.id ? data.user! : u)));
      setBanner({ type: "ok", text: `Semua sesi aktif ${target.name} dikeluarkan.` });
    } catch {
      setBanner({ type: "error", text: "Gagal mencabut sesi." });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/users/${deleteTarget.id}?reassignTo=${encodeURIComponent(reassignToId)}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setBanner({ type: "error", text: data.error ?? "Gagal menghapus akun." });
        setDeleting(false);
        return;
      }
      onUsersChange(users.filter((u) => u.id !== deleteTarget.id));
      setBanner({ type: "ok", text: `Akun ${deleteTarget.name} dihapus permanen.` });
      setDeleteTarget(null);
    } catch {
      setBanner({ type: "error", text: "Terjadi kesalahan saat menghapus akun." });
    } finally {
      setDeleting(false);
    }
  };

  const copyCredentials = async (format: "plain" | "wa") => {
    if (!credSummary) return;
    const loginUrl = `${window.location.origin}/redaksi/masuk`;
    const text =
      format === "wa"
        ? `Halo ${credSummary.name},\n\nBerikut akses Ruang Redaksi BRH Indonesia (${credSummary.roleLabel}):\n• Tautan Masuk: ${loginUrl}\n• Username: ${credSummary.username}\n• Email: ${credSummary.email}\n• Kata Sandi Sementara: ${credSummary.password}\n\nSetelah masuk, silakan ganti kata sandi dan lengkapi profil Anda pada menu "Akun Saya".`
        : `Login: ${loginUrl}\nUsername: ${credSummary.username}\nEmail: ${credSummary.email}\nPassword: ${credSummary.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(format);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="rdx-hub-pane rdx-scroll">
      <div className="rdx-filter-bar">
        <div className="rdx-filter-controls">
          <div className="rdx-search rdx-filter-search">
            <span className="rdx-search-icon">
              <IconSearch size={15} />
            </span>
            <input
              type="search"
              className="rdx-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, username, email, desk..."
              aria-label="Cari anggota tim"
            />
            {search && (
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs rdx-search-clear"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
              >
                <IconClose size={13} />
              </button>
            )}
          </div>

          <TactileSelect
            className="rdx-filter-select"
            ariaLabel="Filter peran"
            searchPlaceholder="Cari peran..."
            value={roleFilter}
            onChange={(val) => setRoleFilter(val as "ALL" | EditorRole)}
            options={[
              { value: "ALL", label: "Semua Peran" },
              ...EDITOR_ROLES.map((r) => ({
                value: r,
                label: ROLE_LABELS[r],
              })),
            ]}
          />

          <TactileSelect
            className="rdx-filter-select rdx-filter-select-sm"
            ariaLabel="Filter status akun"
            searchPlaceholder="Cari status..."
            value={statusFilter}
            onChange={(val) =>
              setStatusFilter(val as "ALL" | "ACTIVE" | "INACTIVE")
            }
            options={[
              { value: "ALL", label: "Semua Status" },
              { value: "ACTIVE", label: "Aktif" },
              { value: "INACTIVE", label: "Nonaktif" },
            ]}
          />
        </div>

        {actorPerms.canManageAccounts && (
          <button type="button" className="rdx-btn rdx-btn-primary rdx-filter-cta" onClick={openCreateModal}>
            <IconPlus size={15} />
            <span>Tambah Pengguna</span>
          </button>
        )}
      </div>

      <div className="rdx-hub-scroll rdx-scroll">
        {banner && (
          <div
            className="rdx-banner"
            data-tone={banner.type === "error" ? "danger" : "success"}
            role={banner.type === "error" ? "alert" : "status"}
          >
            {banner.type === "error" ? <IconAlertCircle size={15} /> : <IconCheckCircle size={15} />}
            <span style={{ flex: 1 }}>{banner.text}</span>
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
              onClick={() => setBanner(null)}
              aria-label="Tutup"
            >
              <IconClose size={13} />
            </button>
          </div>
        )}

        {filteredUsers.length === 0 ? (
          <div className="rdx-empty-box">
            <p>Tidak ada anggota tim yang cocok dengan filter.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="rdx-sheet-table">
              <table className="rdx-table">
                <thead>
                  <tr>
                    <th>Anggota</th>
                    <th>Peran &amp; Desk</th>
                    <th>Status</th>
                    <th>Masuk Terakhir</th>
                    <th style={{ textAlign: "right" }}>Naskah</th>
                    <th style={{ textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const canManage = canManageTargetAccount(currentUser, u);
                    const customCount = u.customPermissions ? Object.keys(u.customPermissions).length : 0;

                    return (
                      <tr key={u.id} data-selected={isSelf ? "true" : undefined}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span className="rdx-avatar rdx-avatar-md" aria-hidden="true">
                              {u.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={u.avatarUrl} alt={u.name} />
                              ) : (
                                getInitials(u.name)
                              )}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span>{u.name}</span>
                                {isSelf && (
                                  <span className="rdx-pill" data-tone="selection">Anda</span>
                                )}
                                {u.mustChangePassword && (
                                  <span className="rdx-pill" data-tone="warning">Wajib ganti sandi</span>
                                )}
                              </div>
                              <div className="rdx-row-meta">
                                <span>@{u.username}</span>
                                <span>·</span>
                                <span>{u.email}</span>
                                {u.phone && (
                                  <>
                                    <span>·</span>
                                    <span className="tabular">{u.phone}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{ fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6 }}>
                              {ROLE_LABELS[u.role]}
                              {customCount > 0 && (
                                <span className="rdx-pill">+{customCount} khusus</span>
                              )}
                            </span>
                            <span className="rdx-hint">
                              {u.desk} · {u.jobTitle}
                              {u.allowedCategories.length > 0 && (
                                <> · {u.allowedCategories.join(", ")}</>
                              )}
                              {u.clearedExpertIds && u.clearedExpertIds.length > 0 && (
                                <> · {u.clearedExpertIds.length} pakar</>
                              )}
                            </span>
                          </div>
                        </td>

                        <td>
                          <span className="rdx-status" data-tone={u.active ? "published" : "archived"}>
                            <span className="rdx-dot" aria-hidden="true" />
                            <span>{u.active ? "Aktif" : "Nonaktif"}</span>
                          </span>
                          {typeof u.activeSessionCount === "number" && u.activeSessionCount > 0 && (
                            <div className="rdx-hint tabular" style={{ marginTop: 2 }}>
                              {u.activeSessionCount} sesi aktif
                            </div>
                          )}
                        </td>

                        <td className="tabular" style={{ fontSize: 12, color: "var(--st-text-muted)", whiteSpace: "nowrap" }}>
                          {u.lastLoginAt ? formatShortDateWib(u.lastLoginAt) : "Belum pernah"}
                        </td>

                        <td className="tabular" style={{ textAlign: "right", fontWeight: 600 }}>
                          {u.articleCount ?? 0}
                        </td>

                        <td>
                          <div className="rdx-row-actions">
                            {canManage && (
                              <button
                                type="button"
                                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                                onClick={() => openEditModal(u)}
                              >
                                <IconPen size={13} />
                                <span>Kelola</span>
                              </button>
                            )}
                            {canManage && !isSelf && (
                              <button
                                type="button"
                                className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                                onClick={() => handleToggleActive(u)}
                              >
                                {u.active ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            )}
                            {canManage && !isSelf && (u.activeSessionCount ?? 0) > 0 && (
                              <button
                                type="button"
                                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                                title="Keluarkan semua sesi aktif"
                                aria-label={`Cabut sesi ${u.name}`}
                                onClick={() => handleRevokeSessions(u)}
                              >
                                <IconLogOut size={14} />
                              </button>
                            )}
                            {canManage && !isSelf && (
                              <button
                                type="button"
                                className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                                title="Hapus akun"
                                aria-label={`Hapus akun ${u.name}`}
                                onClick={() => {
                                  setDeleteTarget(u);
                                  setReassignToId(currentUser.id);
                                }}
                              >
                                <IconTrash size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Dedicated Mobile Team Cards */}
            <div className="rdx-mobile-cards">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser.id;
                const canManage = canManageTargetAccount(currentUser, u);
                return (
                  <div
                    key={u.id}
                    className="rdx-mobile-card"
                    data-selected={isSelf ? "true" : undefined}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <span className="rdx-avatar rdx-avatar-md" aria-hidden="true">
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={u.avatarUrl} alt={u.name} />
                          ) : (
                            getInitials(u.name)
                          )}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{u.name}</div>
                          <div className="rdx-hint">
                            @{u.username} · {ROLE_LABELS[u.role]}
                          </div>
                        </div>
                      </div>
                      <span className="rdx-status" data-tone={u.active ? "published" : "archived"}>
                        <span className="rdx-dot" />
                        <span>{u.active ? "Aktif" : "Nonaktif"}</span>
                      </span>
                    </div>

                    <div className="rdx-row-meta">
                      <span>{u.email}</span>
                      <span>·</span>
                      <span>{u.desk}</span>
                      <span>·</span>
                      <span className="tabular">{u.articleCount ?? 0} naskah</span>
                    </div>

                    {canManage && (
                      <div className="rdx-mobile-card-foot">
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="rdx-btn rdx-btn-raised rdx-btn-sm"
                            onClick={() => openEditModal(u)}
                          >
                            <IconPen size={13} />
                            <span>Kelola</span>
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                              onClick={() => handleToggleActive(u)}
                            >
                              {u.active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          )}
                        </div>
                        {!isSelf && (
                          <button
                            type="button"
                            className="rdx-btn rdx-btn-danger rdx-btn-sm"
                            onClick={() => {
                              setDeleteTarget(u);
                              setReassignToId(currentUser.id);
                            }}
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit User Modal */}
      {modal && (
        <div
          className="rdx-modal-backdrop"
          role="presentation"
          onClick={() => !saving && setModal(null)}
        >
          <div
            className="rdx-modal rdx-modal-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-user-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-modal-head">
              <h2 id="modal-user-title" className="rdx-modal-title">
                {modal.mode === "create"
                  ? "Tambah Pengguna"
                  : `Kelola Akun — ${modal.target?.name}`}
              </h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                aria-label="Tutup dialog"
                onClick={() => !saving && setModal(null)}
              >
                <IconClose size={16} />
              </button>
            </div>

            <div className="rdx-modal-tabs">
              <div
                className="rdx-segmented rdx-segmented-full"
                style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === "profile"}
                  className="rdx-seg-item"
                  data-active={modalTab === "profile" ? "true" : undefined}
                  onClick={() => setModalTab("profile")}
                >
                  <IconKey size={14} />
                  <span>Profil &amp; Sandi</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === "access"}
                  className="rdx-seg-item"
                  data-active={modalTab === "access" ? "true" : undefined}
                  onClick={() => setModalTab("access")}
                >
                  <IconShield size={14} />
                  <span>Peran &amp; Izin</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveUser} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="rdx-modal-body rdx-scroll">
                {formError && (
                  <div className="rdx-banner" data-tone="danger" role="alert">
                    <IconAlertCircle size={15} />
                    <span>{formError}</span>
                  </div>
                )}

                {modalTab === "profile" ? (
                  <>
                    <div className="rdx-grid-2">
                      <div className="rdx-field">
                        <label htmlFor="u-name" className="rdx-label">
                          Nama Lengkap *
                        </label>
                        <input
                          id="u-name"
                          type="text"
                          className="rdx-input"
                          required
                          value={name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setName(val);
                            if (modal.mode === "create" && !usernameEdited) {
                              setUsername(suggestUsername(val));
                            }
                          }}
                          placeholder="Dimas Wijaya"
                        />
                      </div>

                      <div className="rdx-field">
                        <label htmlFor="u-username" className="rdx-label">
                          Username *
                        </label>
                        <input
                          id="u-username"
                          type="text"
                          className="rdx-input"
                          required
                          value={username}
                          onChange={(e) => {
                            setUsernameEdited(true);
                            setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""));
                          }}
                          placeholder="dimas.wijaya"
                        />
                      </div>
                    </div>

                    <div className="rdx-grid-2">
                      <div className="rdx-field">
                        <label htmlFor="u-email" className="rdx-label">
                          Email Redaksi *
                        </label>
                        <input
                          id="u-email"
                          type="email"
                          className="rdx-input"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="dimas@brh.id"
                        />
                      </div>

                      <div className="rdx-field">
                        <label htmlFor="u-phone" className="rdx-label">
                          Nomor WhatsApp
                        </label>
                        <input
                          id="u-phone"
                          type="tel"
                          className="rdx-input"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="6281234567890"
                        />
                      </div>
                    </div>

                    <div className="rdx-grid-2">
                      <div className="rdx-field">
                        <label htmlFor="u-desk" className="rdx-label">
                          Desk Utama
                        </label>
                        <input
                          id="u-desk"
                          type="text"
                          className="rdx-input"
                          value={desk}
                          onChange={(e) => setDesk(e.target.value)}
                          list="desk-suggestions"
                          placeholder="Nasional"
                        />
                        <datalist id="desk-suggestions">
                          <option value="Redaksi Utama" />
                          {categoryNames.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>

                      <div className="rdx-field">
                        <label htmlFor="u-title" className="rdx-label">
                          Jabatan
                        </label>
                        <input
                          id="u-title"
                          type="text"
                          className="rdx-input"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          placeholder="Reporter Ekonomi"
                        />
                      </div>
                    </div>

                    <div className="rdx-grid-2">
                      <div className="rdx-field">
                        <label htmlFor="u-ukw" className="rdx-label">
                          Sertifikasi UKW (Opsional)
                        </label>
                        <TactileSelect
                          id="u-ukw"
                          value={ukwLevel}
                          ariaLabel="Sertifikasi UKW"
                          searchPlaceholder="Cari tingkat UKW..."
                          onChange={(val) => setUkwLevel(val)}
                          options={[
                            { value: "", label: "Belum diisi" },
                            { value: "Muda", label: "UKW Muda" },
                            { value: "Madya", label: "UKW Madya" },
                            { value: "Utama", label: "UKW Utama" },
                          ]}
                        />
                      </div>
                      <div className="rdx-field" style={{ justifyContent: "flex-end" }}>
                        <label className="rdx-switch-row" style={{ marginTop: 18 }}>
                          <span className="rdx-switch-label" style={{ fontSize: 12 }}>
                            Tampil di Halaman Susunan Redaksi
                          </span>
                          <span className="rdx-switch">
                            <input
                              type="checkbox"
                              checked={showInMasthead}
                              onChange={(e) => setShowInMasthead(e.target.checked)}
                            />
                            <span className="rdx-switch-track">
                              <span className="rdx-switch-thumb" />
                            </span>
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="rdx-field">
                      <label htmlFor="u-bio" className="rdx-label">
                        Bio Penulis (Opsional)
                      </label>
                      <textarea
                        id="u-bio"
                        rows={2}
                        className="rdx-textarea"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Fokus liputan penulis..."
                      />
                    </div>

                    <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="rdx-field-head">
                        <label htmlFor="u-password" className="rdx-label" style={{ color: "var(--st-text)", fontWeight: 600 }}>
                          {modal.mode === "create"
                            ? "Kata Sandi Sementara *"
                            : "Reset Kata Sandi (Opsional)"}
                        </label>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                          onClick={() => {
                            setPassword(generateStrongPassword());
                            setShowPassword(true);
                          }}
                        >
                          <IconSparkles size={13} />
                          <span>Buat Sandi</span>
                        </button>
                      </div>

                      <div className="rdx-input-wrap">
                        <input
                          id="u-password"
                          type={showPassword ? "text" : "password"}
                          className="rdx-input rdx-input-has-trail"
                          required={modal.mode === "create"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={
                            modal.mode === "create"
                              ? "Minimal 8 karakter"
                              : "Kosongkan jika tidak diubah"
                          }
                        />
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs rdx-input-trail"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                        >
                          {showPassword ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                        </button>
                      </div>

                      <label className="rdx-switch-row">
                        <span className="rdx-switch-label" style={{ fontSize: 12 }}>
                          Wajib ganti sandi saat masuk pertama
                        </span>
                        <span className="rdx-switch">
                          <input
                            type="checkbox"
                            checked={mustChangePassword}
                            onChange={(e) => setMustChangePassword(e.target.checked)}
                          />
                          <span className="rdx-switch-track">
                            <span className="rdx-switch-thumb" />
                          </span>
                        </span>
                      </label>

                      {modal.mode === "edit" && modal.target?.id !== currentUser.id && (
                        <label className="rdx-switch-row">
                          <span className="rdx-switch-label" style={{ fontSize: 12 }}>
                            Akun aktif
                          </span>
                          <span className="rdx-switch">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={(e) => setActive(e.target.checked)}
                            />
                            <span className="rdx-switch-track">
                              <span className="rdx-switch-thumb" />
                            </span>
                          </span>
                        </label>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rdx-field">
                      <label htmlFor="u-role" className="rdx-label">
                        Peran Dasar
                      </label>
                      <TactileSelect
                        id="u-role"
                        value={role}
                        ariaLabel="Peran Dasar"
                        searchPlaceholder="Cari peran..."
                        onChange={(val) => {
                          const nextRole = val as EditorRole;
                          setRole(nextRole);
                          setCustomPerms({});
                          if (nextRole === "SUPER_ADMIN") {
                            setAllowedCategories([]);
                            setClearedExpertIds([]);
                          }
                        }}
                        options={assignableRoles.map((r) => ({
                          value: r,
                          label: ROLE_LABELS[r],
                        }))}
                      />
                      <span className="rdx-hint">{ROLE_DESCRIPTIONS[role]}</span>
                    </div>

                    <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="rdx-field-head">
                        <span style={{ fontSize: 12, fontWeight: 600 }}>Izin Akses</span>
                        {role !== "SUPER_ADMIN" && Object.keys(customPerms).length > 0 && (
                          <button
                            type="button"
                            className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                            onClick={() => setCustomPerms({})}
                          >
                            Reset bawaan
                          </button>
                        )}
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {PERMISSION_LIST.map((item) => {
                          const checked = effectiveModalPerms[item.key];
                          const isOverridden = role !== "SUPER_ADMIN" && item.key in customPerms;
                          return (
                            <label
                              key={item.key}
                              className="rdx-perm-row"
                              style={{
                                opacity: role === "SUPER_ADMIN" ? 0.7 : 1,
                                cursor: role === "SUPER_ADMIN" ? "not-allowed" : "pointer",
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                                  <span>{item.label}</span>
                                  {isOverridden && (
                                    <span className="rdx-pill" data-tone="selection">Khusus</span>
                                  )}
                                </div>
                                <div className="rdx-hint">{item.description}</div>
                              </div>
                              <span className="rdx-switch">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={role === "SUPER_ADMIN"}
                                  onChange={() => togglePermission(item.key)}
                                />
                                <span className="rdx-switch-track">
                                  <span className="rdx-switch-thumb" />
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {role !== "SUPER_ADMIN" && (
                      <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>
                          Pembatasan Rubrik (Opsional)
                        </span>
                        <span className="rdx-hint">
                          Kosongkan agar bisa menulis di semua rubrik.
                        </span>
                        <div className="rdx-choice-grid">
                          {categoryNames.map((cat) => {
                            const selected = allowedCategories.includes(cat);
                            return (
                              <button
                                key={cat}
                                type="button"
                                className="rdx-choice-chip"
                                data-selected={selected ? "true" : undefined}
                                onClick={() => toggleAllowedCategory(cat)}
                              >
                                {selected && <IconCheck size={12} />}
                                <span>{cat}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {role !== "SUPER_ADMIN" && actorPerms.canManageExperts && experts.length > 0 && (
                      <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>
                          Clearance Pakar Khusus
                        </span>
                        <span className="rdx-hint">
                          Pilih pakar yang boleh ditulis oleh akun ini (berlaku langsung untuk pakar berstatus terbatas maupun umum).
                        </span>
                        <div className="rdx-choice-grid">
                          {experts
                            .filter((e) => e.active)
                            .map((exp) => {
                              const selected = clearedExpertIds.includes(exp.id);
                              return (
                                <button
                                  key={exp.id}
                                  type="button"
                                  className="rdx-choice-chip"
                                  data-selected={selected ? "true" : undefined}
                                  onClick={() => toggleClearedExpert(exp.id)}
                                >
                                  {selected && <IconCheck size={12} />}
                                  <span>{exp.name}</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="rdx-modal-foot">
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost"
                  disabled={saving}
                  onClick={() => setModal(null)}
                >
                  Batal
                </button>
                <button type="submit" className="rdx-btn rdx-btn-primary" disabled={saving}>
                  {saving
                    ? "Menyimpan..."
                    : modal.mode === "create"
                      ? "Buat Akun"
                      : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credentials Summary Modal */}
      {credSummary && (
        <div
          className="rdx-modal-backdrop"
          role="presentation"
          onClick={() => setCredSummary(null)}
        >
          <div
            className="rdx-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-creds-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-modal-head">
              <h2 id="modal-creds-title" className="rdx-modal-title">
                {credSummary.isReset ? "Kata Sandi Direset" : "Akun Siap Digunakan"}
              </h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => setCredSummary(null)}
                aria-label="Tutup"
              >
                <IconClose size={16} />
              </button>
            </div>

            <div className="rdx-modal-body">
              <p className="rdx-hint" style={{ margin: 0, fontSize: 12 }}>
                Kirim kredensial ini ke <strong>{credSummary.name}</strong> ({credSummary.roleLabel}). Kata sandi hanya tampil sekali ini.
              </p>

              <div className="cred-summary-box">
                <div className="cred-row">
                  <span>Username</span>
                  <code>{credSummary.username}</code>
                </div>
                <div className="cred-row">
                  <span>Email</span>
                  <code>{credSummary.email}</code>
                </div>
                <div className="cred-row">
                  <span>Kata Sandi</span>
                  <code style={{ color: "var(--st-accent-text)", fontWeight: 600 }}>
                    {credSummary.password}
                  </code>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised"
                  style={{ flex: 1 }}
                  onClick={() => copyCredentials("plain")}
                >
                  {copiedKey === "plain" ? <IconCheck size={14} /> : <IconCopy size={14} />}
                  <span>{copiedKey === "plain" ? "Tersalin" : "Salin"}</span>
                </button>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => copyCredentials("wa")}
                >
                  {copiedKey === "wa" ? <IconCheck size={14} /> : <IconCopy size={14} />}
                  <span>{copiedKey === "wa" ? "Tersalin" : "Salin Format WA"}</span>
                </button>
              </div>
            </div>

            <div className="rdx-modal-foot">
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost"
                onClick={() => setCredSummary(null)}
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {deleteTarget && (
        <div
          className="rdx-modal-backdrop"
          role="presentation"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="rdx-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-del-user-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-modal-head">
              <h2 id="modal-del-user-title" className="rdx-modal-title">
                Hapus Akun?
              </h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => !deleting && setDeleteTarget(null)}
                aria-label="Tutup"
              >
                <IconClose size={16} />
              </button>
            </div>

            <div className="rdx-modal-body">
              <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)" }}>
                Akun <strong>{deleteTarget.name}</strong> (@{deleteTarget.username}) akan dihapus permanen.
              </p>

              {(deleteTarget.articleCount ?? 0) > 0 && (
                <div className="rdx-field">
                  <label htmlFor="reassign-owner" className="rdx-label">
                    Alihkan {deleteTarget.articleCount} naskah ke:
                  </label>
                  <TactileSelect
                    id="reassign-owner"
                    value={reassignToId}
                    ariaLabel="Alihkan naskah ke penulis lain"
                    searchPlaceholder="Cari penulis aktif..."
                    onChange={(val) => setReassignToId(val)}
                    options={users
                      .filter((u) => u.id !== deleteTarget.id && u.active)
                      .map((u) => ({
                        value: u.id,
                        label: `${u.name} (${ROLE_LABELS[u.role]})`,
                      }))}
                  />
                </div>
              )}
            </div>

            <div className="rdx-modal-foot">
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-danger"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <IconTrash size={14} />
                <span>{deleting ? "Menghapus..." : "Hapus Permanen"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
