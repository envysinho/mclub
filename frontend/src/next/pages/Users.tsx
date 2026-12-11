import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { PresenceResponse, Role, UserResponse } from "@/types/api";
import {
  CheckCircle2,
  ChevronRight,
  Copy,
  KeyRound,
  LogIn,
  Pencil,
  Plus,
  ScanLine,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  UserPlus,
  Users as UsersIcon,
  type AppIcon,
} from "@/next/components/icons";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import { copyWithToast } from "@/next/components/Toast";
import {
  fieldInputClass,
  FormRow,
  FormSection,
  groupRowClass,
  IosSwitch,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { ChoiceCard, choiceGroupClass, getInitials } from "@/next/components/sale/SaleFormParts";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { createUser, deleteUser, getPresence, getUserToken, impersonateUser, listUsers, updateUser } from "@/lib/api";
import { presenceLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import { sanitizeTextInput } from "@/lib/inputs";

type UserForm = {
  username: string;
  name: string;
  password: string;
  role: Role;
  enabled: boolean;
};

type RoleInfo = { value: string; label: string; section: string; icon: AppIcon; description: string };

const EMPTY_USER: UserForm = {
  username: "",
  name: "",
  password: "",
  role: "USER",
  enabled: true,
};

/** What each role means, in plain words. Also the order of the sections. */
const ROLES: (RoleInfo & { value: Role })[] = [
  {
    value: "SUDO",
    label: "Soporte de la plataforma",
    section: "Soporte de la plataforma",
    icon: ShieldCheck,
    description: "Mantiene el sistema: control total, usuarios y tokens.",
  },
  {
    value: "ADMIN",
    label: "Administrador",
    section: "Administradores",
    icon: CheckCircle2,
    description: "Clientes, planes, productos, inventario y borrar movimientos.",
  },
  {
    value: "USER",
    label: "Ventas",
    section: "Ventas",
    icon: ShoppingCart,
    description: "Vende, renueva y registra asistencias.",
  },
  {
    value: "ACCESS",
    label: "Kiosco de la puerta",
    section: "Kiosco de la puerta",
    icon: ScanLine,
    description: "Solo ve el modo kiosco para escanear los QR.",
  },
];

function roleInfo(role: string | null | undefined): RoleInfo {
  return (
    ROLES.find((item) => item.value === String(role ?? "").toUpperCase()) ?? {
      value: String(role ?? ""),
      label: String(role ?? "").toLowerCase(),
      section: "Otros",
      icon: UsersIcon,
      description: "",
    }
  );
}

function displayUserName(user: Pick<UserResponse, "name" | "username"> | null | undefined) {
  return user?.name?.trim() || user?.username || "Usuario";
}

function isSudoRole(role: string | null | undefined) {
  return String(role ?? "").toUpperCase() === "SUDO";
}

function UserAvatar({ user, className, online = false }: { user: UserResponse; className?: string; online?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full font-semibold",
          user.enabled ? "bg-primary/12 text-primary" : "bg-foreground/6 text-muted-foreground",
          className
        )}
        aria-hidden="true"
      >
        {user.avatar ? (
          <img src={user.avatar} alt="" className="size-full rounded-full object-cover" />
        ) : (
          getInitials(displayUserName(user))
        )}
      </span>
      {online && (
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-0 size-3 rounded-full bg-ios-green ring-2 ring-card"
        />
      )}
    </span>
  );
}

function Users({ canSeePresence = false, canImpersonate = false }: { canSeePresence?: boolean; canImpersonate?: boolean }) {
  const { beginImpersonation, logout, user: currentUser, updateCurrentUser } = useAuth();
  const [users, setUsers] = useState<UserResponse[]>([]);
  // Only the support account gets this: { [userId]: { active, lastSeenAt } }, refreshed every few seconds.
  const [presence, setPresence] = useState<Record<number, PresenceResponse>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [userForm, setUserForm] = useState<UserForm>(EMPTY_USER);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [impersonatingUserId, setImpersonatingUserId] = useState<number | null>(null);
  const [detailUserId, setDetailUserId] = useState<number | null>(null);
  const [detailToken, setDetailToken] = useState("");
  const [isLoadingToken, setIsLoadingToken] = useState(false);
  const [tokenMessage, setTokenMessage] = useState<{ error: boolean; text: string } | null>(null);
  const tokenRequestId = useRef(0);

  useEffect(() => {
    if (!canSeePresence) return undefined;
    let stopped = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const list = await getPresence(logout);
        if (!stopped) setPresence(Object.fromEntries(list.map((item) => [item.userId, item])));
      } catch {
        // Presence is a nicety: keep the last known values.
      }
    };
    load();
    const timer = setInterval(load, 5000);
    document.addEventListener("visibilitychange", load);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeePresence]);

  const canManageAllUsers = isSudoRole(currentUser?.role);
  const canViewUserTokens = canImpersonate && isSudoRole(currentUser?.role);
  const canCreateUsers = currentUser?.role === "SUDO" || currentUser?.role === "ADMIN";
  const canDeleteUsers = currentUser?.role === "SUDO" || currentUser?.role === "ADMIN";
  // An admin also manages the users below them (reception and the door kiosk): edit their data and remove them, nothing more.
  const isAdminOverUser = (user: UserResponse) =>
    currentUser?.role === "ADMIN" && (user.role === "USER" || user.role === "ACCESS");
  const canEditUser = (user: UserResponse) =>
    canManageAllUsers || currentUser?.id === user.id || isAdminOverUser(user);
  const canDeleteUser = (user: UserResponse) =>
    currentUser?.id !== user.id && (canManageAllUsers || isAdminOverUser(user));
  // Only the owner's account (the support account) can enter as someone; the server enforces it too.
  const canImpersonateUser = (user: UserResponse) => canImpersonate && canManageAllUsers && currentUser?.id !== user.id && user.enabled;

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadUsers = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      setUsers(await listUsers(handleUnauthorized));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar usuarios");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const detailUser = users.find((user) => user.id === detailUserId) ?? null;

  /* ---------- detail sheet ---------- */

  const openDetail = (user: UserResponse) => {
    setDetailUserId(user.id);
    setDetailToken("");
    setTokenMessage(null);

    if (!canViewUserTokens) return;

    const requestId = tokenRequestId.current + 1;
    tokenRequestId.current = requestId;
    setIsLoadingToken(true);
    getUserToken(user.id, handleUnauthorized)
      .then((response) => {
        if (tokenRequestId.current !== requestId) return;
        setDetailToken(response?.token ?? "");
      })
      .catch((err) => {
        if (tokenRequestId.current !== requestId) return;
        setTokenMessage({ error: true, text: err instanceof Error ? err.message : "Error al cargar token" });
      })
      .finally(() => {
        if (tokenRequestId.current !== requestId) return;
        setIsLoadingToken(false);
      });
  };

  const closeDetail = () => {
    tokenRequestId.current += 1;
    setDetailUserId(null);
    setDetailToken("");
    setIsLoadingToken(false);
    setTokenMessage(null);
  };

  const copyDetailToken = async () => {
    if (!detailToken) return;
    await copyWithToast(detailToken, "Token copiado");
  };

  /* ---------- create / edit form ---------- */

  const resetForm = () => {
    setUserForm(EMPTY_USER);
    setEditingUser(null);
    setFormError(null);
    setShowForm(false);
  };

  const openCreateForm = () => {
    closeDetail();
    setUserForm({ ...EMPTY_USER });
    setEditingUser(null);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (user: UserResponse) => {
    closeDetail();
    setUserForm({
      username: user.username,
      name: user.name?.trim() || user.username || "",
      password: "",
      role: user.role,
      enabled: user.enabled,
    });
    setEditingUser(user);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      if (editingUser) {
        const result = await updateUser(
          editingUser.id,
          {
            username: userForm.username,
            name: userForm.name,
            role: canManageAllUsers ? userForm.role : editingUser.role,
            enabled: canManageAllUsers ? userForm.enabled : editingUser.enabled,
            password: userForm.password,
          },
          handleUnauthorized
        );
        const updatedUser = result.user;
        if (updatedUser && currentUser?.id === updatedUser.id) {
          updateCurrentUser(updatedUser, result.token);
        }
      } else {
        await createUser(
          {
            ...userForm,
            role: canManageAllUsers ? userForm.role : "USER",
          },
          handleUnauthorized
        );
      }
      resetForm();
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar usuario");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickUpdate = async (user: UserResponse, patch: Partial<Pick<UserResponse, "role" | "enabled">>) => {
    const payload = {
      username: user.username,
      name: user.name?.trim() || user.username,
      role: patch.role ?? user.role,
      enabled: patch.enabled ?? user.enabled,
      password: "",
    };

    setUpdatingUserId(user.id);
    setError(null);
    setUsers((currentUsers) =>
      currentUsers.map((item) => (item.id === user.id ? { ...item, ...patch } : item))
    );

    try {
      const result = await updateUser(user.id, payload, handleUnauthorized);
      const updatedUser = result.user;
      if (updatedUser && currentUser?.id === updatedUser.id) {
        updateCurrentUser(updatedUser, result.token);
      }
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al actualizar usuario");
      await loadUsers();
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;

    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteUser(deleteTarget.id, handleUnauthorized);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar usuario");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleImpersonateUser = async (user: UserResponse) => {
    setError(null);
    setImpersonatingUserId(user.id);
    try {
      const session = await impersonateUser(user.id, handleUnauthorized);
      closeDetail();
      beginImpersonation(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al entrar como usuario");
    } finally {
      setImpersonatingUserId(null);
    }
  };

  /* ---------- list ---------- */

  const sections: (RoleInfo & { users: UserResponse[] })[] = ROLES.map((role) => ({
    ...role,
    users: users.filter((user) => roleInfo(user.role).value === role.value),
  }));
  const others = users.filter((user) => !ROLES.some((role) => role.value === roleInfo(user.role).value));
  if (others.length) sections.push({ ...roleInfo(null), value: "OTHER", users: others });
  const activeCount = users.filter((user) => user.enabled).length;
  const onlineCount = canSeePresence ? users.filter((user) => presence[user.id]?.active).length : 0;

  const formRole = roleInfo(userForm.role);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">Equipo</h2>
          {!isLoading && (
            <p className="text-sm text-muted-foreground tabular-nums">
              {users.length} {users.length === 1 ? "usuario" : "usuarios"}
              {canSeePresence ? (
                <>
                  {" · "}
                  <span className={onlineCount > 0 ? "font-medium text-ios-green" : undefined}>
                    {onlineCount} en línea
                  </span>
                </>
              ) : (
                <>
                  {" · "}
                  {activeCount} {activeCount === 1 ? "activo" : "activos"}
                </>
              )}
            </p>
          )}
        </div>
        {canCreateUsers && (
          <Button className="h-9 rounded-full px-4" onClick={openCreateForm}>
            <Plus />
            Nuevo usuario
          </Button>
        )}
      </div>

      {error && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3 rounded-3xl bg-card p-4 shadow-soft">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : users.length ? (
        sections
          .filter((section) => section.users.length > 0)
          .map((section) => {
            const SectionIcon = section.icon;
            return (
              <section key={section.value} aria-label={section.section} className="space-y-1.5">
                <h3 className="flex items-center gap-1.5 px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                  <SectionIcon className="size-4" />
                  {section.section}
                </h3>
                <div className="rounded-3xl bg-card px-4 py-1 shadow-soft sm:px-5">
                  <ul>
                    {section.users.map((user) => {
                      const isMe = currentUser?.id === user.id;
                      return (
                        <li key={user.id} className="group/row">
                          <button
                            type="button"
                            onClick={() => openDetail(user)}
                            className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4"
                          >
                            <UserAvatar user={user} className="size-10 text-sm" online={Boolean(presence[user.id]?.active)} />
                            <span className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span
                                    className={cn("truncate font-medium", !user.enabled && "text-muted-foreground")}
                                  >
                                    {displayUserName(user)}
                                  </span>
                                  {isMe && (
                                    <span className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                      Tú
                                    </span>
                                  )}
                                </span>
                                <span className="block truncate text-sm text-muted-foreground">
                                  @{user.username}
                                  {!user.enabled && <span className="text-ios-red"> · Desactivado</span>}
                                  {canSeePresence && user.enabled && presenceLabel(presence[user.id]) && (
                                    <span className={presence[user.id]?.active ? "font-medium text-ios-green" : undefined}>
                                      {" · "}
                                      {presenceLabel(presence[user.id])?.text}
                                    </span>
                                  )}
                                </span>
                              </span>
                              <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <p className="px-4 text-[13px] text-muted-foreground">{section.description}</p>
              </section>
            );
          })
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-3xl bg-card px-6 py-10 text-center shadow-soft">
          <UsersIcon className="size-10 text-muted-foreground/50" />
          <p className="font-medium">Todavía no hay usuarios</p>
          <p className="text-sm text-muted-foreground">Crea uno para que tu equipo pueda entrar.</p>
        </div>
      )}

      {/* Detail */}
      <Sheet
        open={Boolean(detailUser)}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
      >
        <SheetContent presentation="card">
          {detailUser && (
            <>
              <SheetHeader className="items-center gap-2 px-12 pt-2 text-center">
                <UserAvatar user={detailUser} className="size-20 text-2xl" online={Boolean(presence[detailUser.id]?.active)} />
                <SheetTitle className="text-xl font-semibold tracking-tight">{displayUserName(detailUser)}</SheetTitle>
                <SheetDescription>
                  @{detailUser.username}
                  {canSeePresence && presenceLabel(presence[detailUser.id]) && (
                    <span className={presence[detailUser.id]?.active ? "font-medium text-ios-green" : undefined}>
                      {" · "}
                      {presenceLabel(presence[detailUser.id])?.text}
                    </span>
                  )}
                </SheetDescription>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[13px] font-medium",
                    detailUser.enabled ? "bg-primary/12 text-primary" : "bg-ios-red/12 text-ios-red"
                  )}
                >
                  {roleInfo(detailUser.role).label}
                  {!detailUser.enabled && " · Desactivado"}
                </span>
              </SheetHeader>

              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                <p className="px-4 text-center text-sm text-muted-foreground">
                  {roleInfo(detailUser.role).description}
                </p>

                {(canImpersonateUser(detailUser) || canEditUser(detailUser)) && (
                  <div className="grid grid-flow-col auto-cols-fr gap-2">
                    {canImpersonateUser(detailUser) && (
                      <button
                        type="button"
                        disabled={impersonatingUserId === detailUser.id}
                        onClick={() => handleImpersonateUser(detailUser)}
                        className="flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-xs font-medium text-primary shadow-soft transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        <LogIn className="size-6" weight="fill" />
                        {impersonatingUserId === detailUser.id ? "Entrando..." : "Entrar como"}
                      </button>
                    )}
                    {canEditUser(detailUser) && (
                      <button
                        type="button"
                        onClick={() => openEditForm(detailUser)}
                        className="flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-xs font-medium text-primary shadow-soft transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Pencil className="size-6" weight="fill" />
                        Editar
                      </button>
                    )}
                  </div>
                )}

                {(canManageAllUsers || canViewUserTokens) && (
                  <FormSection
                    footer={
                      tokenMessage ? (
                        <span className={tokenMessage.error ? "text-destructive" : "text-ios-green"}>
                          {tokenMessage.text}
                        </span>
                      ) : canManageAllUsers ? (
                        "Un usuario desactivado no puede entrar al sistema. El token de acceso también sirve como contraseña de esta persona (dura 24 horas)."
                      ) : canViewUserTokens ? (
                        "El token de acceso también sirve como contraseña de esta persona (dura 24 horas)."
                      ) : null
                    }
                  >
                    {canManageAllUsers && (
                      <div className="flex min-h-12 items-center gap-3 px-4 text-base">
                        <CheckCircle2 className="size-5 text-muted-foreground" />
                        <span className="flex-1">Puede entrar</span>
                        <IosSwitch
                          checked={detailUser.enabled}
                          disabled={updatingUserId === detailUser.id || currentUser?.id === detailUser.id}
                          label={`${detailUser.enabled ? "Desactivar" : "Activar"} a ${displayUserName(detailUser)}`}
                          onChange={(enabled) => handleQuickUpdate(detailUser, { enabled })}
                        />
                      </div>
                    )}
                    {canViewUserTokens && (
                      <button
                        type="button"
                        className={groupRowClass}
                        disabled={!detailToken || isLoadingToken}
                        onClick={copyDetailToken}
                      >
                        <KeyRound className="size-5 text-muted-foreground" />
                        <span className="flex-1">
                          {isLoadingToken ? "Cargando token..." : detailToken ? "Copiar token de acceso" : "Sin token"}
                        </span>
                        <Copy className="size-4 text-muted-foreground/70" />
                      </button>
                    )}
                  </FormSection>
                )}

                {canDeleteUsers && canDeleteUser(detailUser) && (
                  <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                    <button
                      type="button"
                      className={cn(groupRowClass, "justify-center text-destructive")}
                      onClick={() => {
                        setDeleteTarget(detailUser);
                        setDeleteError(null);
                        closeDetail();
                      }}
                    >
                      <Trash2 className="size-5" />
                      Eliminar usuario
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Create / edit */}
      <Sheet
        open={showForm}
        onOpenChange={(open) => {
          if (!open) resetForm();
        }}
      >
        <SheetContent presentation="card">
          <SheetIntro
            icon={editingUser ? undefined : UserPlus}
            initials={editingUser ? getInitials(displayUserName(editingUser)) : undefined}
            tintClass="bg-primary/12 text-primary"
            title={editingUser ? displayUserName(editingUser) : "Nuevo usuario"}
            description={
              editingUser
                ? "Cambia sus datos o su contraseña."
                : "Crea una cuenta para que alguien de tu equipo pueda entrar."
            }
          />
          <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
            <FormSection title="Datos" footer="Con el usuario y la contraseña se inicia sesión.">
              <FormRow label="Nombre" htmlFor="userName">
                <input
                  id="userName"
                  className={fieldInputClass}
                  value={userForm.name}
                  onChange={(event) => setUserForm({ ...userForm, name: sanitizeTextInput(event.target.value) })}
                  placeholder="Nombre y apellido"
                  autoComplete="off"
                  required
                />
              </FormRow>
              <FormRow label="Usuario" htmlFor="userUsername">
                <input
                  id="userUsername"
                  className={fieldInputClass}
                  value={userForm.username}
                  onChange={(event) => setUserForm({ ...userForm, username: event.target.value })}
                  placeholder="ej. maria"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  required
                />
              </FormRow>
              <FormRow label={editingUser ? "Nueva contraseña" : "Contraseña"} htmlFor="userPassword">
                <input
                  id="userPassword"
                  type="password"
                  className={fieldInputClass}
                  value={userForm.password}
                  onChange={(event) => setUserForm({ ...userForm, password: event.target.value })}
                  placeholder={editingUser ? "Sin cambios" : "Requerida"}
                  autoComplete="new-password"
                  required={!editingUser}
                />
              </FormRow>
            </FormSection>

            {canManageAllUsers ? (
              <section className="space-y-1.5">
                <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                  ¿Qué puede hacer?
                </h3>
                <div role="radiogroup" aria-label="Rol" className={choiceGroupClass}>
                  {ROLES.map((role) => {
                    const RoleIcon = role.icon;
                    return (
                      <ChoiceCard
                        key={role.value}
                        selected={userForm.role === role.value}
                        onSelect={() => setUserForm({ ...userForm, role: role.value })}
                        title={role.label}
                        subtitle={role.description}
                        leading={<RoleIcon className="size-5 shrink-0 text-muted-foreground" />}
                      />
                    );
                  })}
                </div>
              </section>
            ) : (
              <FormSection title="¿Qué puede hacer?" footer={formRole.description}>
                <div className="flex min-h-12 items-center justify-between gap-3 px-4 text-base">
                  <span>Rol</span>
                  <span className="text-muted-foreground">{editingUser ? formRole.label : roleInfo("USER").label}</span>
                </div>
              </FormSection>
            )}

            {canManageAllUsers && (
              <FormSection footer="Si lo apagas, no podrá iniciar sesión hasta que lo vuelvas a activar.">
                <div className="flex min-h-12 items-center gap-3 px-4 text-base">
                  <span className="flex-1">Puede entrar</span>
                  <IosSwitch
                    checked={userForm.enabled}
                    label="Puede entrar"
                    onChange={(enabled) => setUserForm({ ...userForm, enabled })}
                  />
                </div>
              </FormSection>
            )}

            <SheetSubmit error={formError} disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : editingUser ? "Guardar cambios" : "Crear usuario"}
            </SheetSubmit>
          </form>
        </SheetContent>
      </Sheet>

      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar usuario"
        description={`${deleteTarget ? displayUserName(deleteTarget) : "Este usuario"} ya no podrá entrar al sistema.`}
        error={deleteError}
        isSubmitting={isDeleting}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}

export default Users;
