import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, KeyRound, LogIn, Pencil, Trash2, UserPlus } from "@/next/components/icons";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import PageCard from "@/next/components/PageCard";
import { Badge } from "@/next/components/ui/badge";
import { Button } from "@/next/components/ui/button";
import { Input } from "@/next/components/ui/input";
import { Label } from "@/next/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { createUser, deleteUser, getUserToken, impersonateUser, listUsers, updateUser } from "@/lib/api";
import { getRoleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { getInitials } from "@/next/components/sale/SaleFormParts";

const EMPTY_USER = {
  username: "",
  name: "",
  password: "",
  role: "USER",
  enabled: true,
};

function displayUserName(user) {
  return user?.name?.trim() || user?.username || "Usuario";
}

function isSudoRole(role) {
  return String(role ?? "").toUpperCase() === "SUDO";
}

function Users() {
  const { beginImpersonation, logout, user: currentUser, updateCurrentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(EMPTY_USER);
  const [userToken, setUserToken] = useState("");
  const [isLoadingUserToken, setIsLoadingUserToken] = useState(false);
  const [userTokenError, setUserTokenError] = useState(null);
  const userTokenRequestId = useRef(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [impersonatingUserId, setImpersonatingUserId] = useState(null);
  const [tokenViewerUser, setTokenViewerUser] = useState(null);
  const [tokenViewerToken, setTokenViewerToken] = useState("");
  const [isLoadingTokenViewer, setIsLoadingTokenViewer] = useState(false);
  const [tokenViewerError, setTokenViewerError] = useState(null);
  const tokenViewerRequestId = useRef(0);
  const canManageAllUsers = isSudoRole(currentUser?.role);
  const canViewUserTokens = isSudoRole(currentUser?.role);
  const canCreateUsers = currentUser?.role === "SUDO" || currentUser?.role === "ADMIN";
  const canDeleteUsers = currentUser?.role === "SUDO" || currentUser?.role === "ADMIN";
  const canEditUser = (user) => canManageAllUsers || currentUser?.id === user.id;
  const canImpersonateUser = (user) =>
    canManageAllUsers && currentUser?.id !== user.id && user.enabled;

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

  const resetForm = () => {
    userTokenRequestId.current += 1;
    setUserForm(EMPTY_USER);
    setUserToken("");
    setIsLoadingUserToken(false);
    setUserTokenError(null);
    setEditingUser(null);
    setFormError(null);
    setShowForm(false);
  };

  const openCreateForm = () => {
    userTokenRequestId.current += 1;
    setUserForm({
      ...EMPTY_USER,
      role: "USER",
      enabled: true,
    });
    setUserToken("");
    setIsLoadingUserToken(false);
    setUserTokenError(null);
    setEditingUser(null);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (user) => {
    setUserForm({
      username: user.username,
      name: user.name?.trim() || user.username || "",
      password: "",
      role: user.role,
      enabled: user.enabled,
    });
    setUserToken("");
    setUserTokenError(null);
    setEditingUser(user);
    setFormError(null);
    setShowForm(true);

    if (!canManageAllUsers) {
      return;
    }

    const requestId = userTokenRequestId.current + 1;
    userTokenRequestId.current = requestId;
    setIsLoadingUserToken(true);
    getUserToken(user.id, handleUnauthorized)
      .then((response) => {
        if (userTokenRequestId.current !== requestId) return;
        setUserToken(response?.token ?? "");
      })
      .catch((err) => {
        if (userTokenRequestId.current !== requestId) return;
        setUserTokenError(err instanceof Error ? err.message : "Error al cargar token");
      })
      .finally(() => {
        if (userTokenRequestId.current !== requestId) return;
        setIsLoadingUserToken(false);
      });
  };

  const copyUserToken = async () => {
    if (!userToken) return;

    try {
      await navigator.clipboard.writeText(userToken);
    } catch {
      setUserTokenError("No se pudo copiar el token");
    }
  };

  const closeTokenViewer = () => {
    tokenViewerRequestId.current += 1;
    setTokenViewerUser(null);
    setTokenViewerToken("");
    setIsLoadingTokenViewer(false);
    setTokenViewerError(null);
  };

  const openTokenViewer = (user) => {
    if (!canViewUserTokens) {
      return;
    }

    const requestId = tokenViewerRequestId.current + 1;
    tokenViewerRequestId.current = requestId;
    setTokenViewerUser(user);
    setTokenViewerToken("");
    setTokenViewerError(null);
    setIsLoadingTokenViewer(true);

    getUserToken(user.id, handleUnauthorized)
      .then((response) => {
        if (tokenViewerRequestId.current !== requestId) return;
        setTokenViewerToken(response?.token ?? "");
      })
      .catch((err) => {
        if (tokenViewerRequestId.current !== requestId) return;
        setTokenViewerError(err instanceof Error ? err.message : "Error al cargar token");
      })
      .finally(() => {
        if (tokenViewerRequestId.current !== requestId) return;
        setIsLoadingTokenViewer(false);
      });
  };

  const copyTokenViewerToken = async () => {
    if (!tokenViewerToken) return;

    try {
      await navigator.clipboard.writeText(tokenViewerToken);
    } catch {
      setTokenViewerError("No se pudo copiar el token");
    }
  };

  const handleSubmit = async (event) => {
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
        const updatedUser = result.user ?? result;
        if (currentUser?.id === updatedUser.id) {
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

  const handleQuickUpdate = async (user, patch) => {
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
      currentUsers.map((currentUser) =>
        currentUser.id === user.id ? { ...currentUser, ...patch } : currentUser
      )
    );

    try {
      const result = await updateUser(user.id, payload, handleUnauthorized);
      const updatedUser = result.user ?? result;
      if (currentUser?.id === updatedUser.id) {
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

  const handleImpersonateUser = async (user) => {
    setError(null);
    setImpersonatingUserId(user.id);
    try {
      const session = await impersonateUser(user.id, handleUnauthorized);
      beginImpersonation(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al entrar como usuario");
    } finally {
      setImpersonatingUserId(null);
    }
  };

  const renderEnabledSwitch = (user) =>
    canManageAllUsers ? (
      <button
        type="button"
        role="switch"
        aria-checked={user.enabled}
        aria-label={`${user.enabled ? "Desactivar" : "Activar"} a ${displayUserName(user)}`}
        disabled={updatingUserId === user.id}
        className={cn(
          "inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors disabled:opacity-50",
          user.enabled
            ? "border-emerald-500 bg-emerald-500"
            : "border-border bg-muted"
        )}
        onClick={() => handleQuickUpdate(user, { enabled: !user.enabled })}
      >
        <span
          className={cn(
            "size-5 rounded-full bg-white shadow-sm transition-transform",
            user.enabled ? "translate-x-5" : "translate-x-0"
          )}
        />
      </button>
    ) : (
      <Badge variant={user.enabled ? "secondary" : "outline"} className="w-fit">
        {user.enabled ? "Activo" : "Inactivo"}
      </Badge>
    );

  return (
    <div className="flex flex-col gap-4">
      <PageCard>
        {error && (
          <p className="mb-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <div className="space-y-4">
          <div className="flex justify-end">
            <Button className="w-full rounded-full px-4 sm:w-auto" onClick={openCreateForm} disabled={!canCreateUsers}>
              <UserPlus />
              Nuevo usuario
            </Button>
          </div>

          <Sheet
            open={showForm}
            onOpenChange={(open) => {
              if (!open) {
                resetForm();
              } else {
                setShowForm(true);
              }
            }}
          >
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader className="border-b pr-12">
                <SheetTitle>
                  {editingUser ? `Editar ${displayUserName(editingUser)}` : "Nuevo usuario"}
                </SheetTitle>
                <SheetDescription>
                  {editingUser
                    ? "Actualiza sus datos de acceso."
                    : "Crea una cuenta de usuario para ventas."}
                </SheetDescription>
              </SheetHeader>
              <form onSubmit={handleSubmit} className="grid gap-4 px-4 pb-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre</Label>
                  <Input
                    id="name"
                    value={userForm.name}
                    onChange={(event) =>
                      setUserForm({ ...userForm, name: event.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="username">Usuario</Label>
                  <Input
                    id="username"
                    value={userForm.username}
                    onChange={(event) =>
                      setUserForm({ ...userForm, username: event.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">
                    {editingUser ? "Nueva contraseña" : "Contraseña"}
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    value={userForm.password}
                    onChange={(event) =>
                      setUserForm({ ...userForm, password: event.target.value })
                    }
                    required={!editingUser}
                    placeholder={editingUser ? "Dejar vacío para mantenerla" : undefined}
                  />
                </div>
                {canManageAllUsers ? (
                  <div className="space-y-2">
                    <Label htmlFor="role">Rol</Label>
                    <select
                      id="role"
                      className="flex h-9 w-full rounded-xl border border-input bg-card px-3 text-sm shadow-xs"
                      value={userForm.role}
                      onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}
                    >
                      <option value="USER">user</option>
                      <option value="ACCESS">acceso</option>
                      <option value="ADMIN">admin</option>
                      <option value="SUDO">sudo</option>
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Rol</Label>
                    <div className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                      {editingUser ? getRoleLabel(editingUser.role) : "user"}
                    </div>
                  </div>
                )}
                {canManageAllUsers && (
                  <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-card px-4 py-3">
                    <div>
                      <Label htmlFor="userEnabled">Estado</Label>
                      <p className="text-sm text-muted-foreground">
                        {userForm.enabled ? "Activo" : "Inactivo"}
                      </p>
                    </div>
                    <button
                      id="userEnabled"
                      type="button"
                      role="switch"
                      aria-checked={userForm.enabled}
                      className={cn(
                        "inline-flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors",
                        userForm.enabled
                          ? "border-emerald-500 bg-emerald-500"
                          : "border-border bg-muted"
                      )}
                      onClick={() => setUserForm({ ...userForm, enabled: !userForm.enabled })}
                    >
                      <span
                        className={cn(
                          "size-5 rounded-full bg-white shadow-sm transition-transform",
                          userForm.enabled ? "translate-x-5" : "translate-x-0"
                        )}
                      />
                    </button>
                  </div>
                )}
                {editingUser && canManageAllUsers && (
                  <div className="space-y-2">
                    <Label htmlFor="userToken">Token</Label>
                    <div className="flex gap-2">
                      <Input
                        id="userToken"
                        value={
                          isLoadingUserToken
                            ? "Cargando token..."
                            : userToken || "Token no disponible"
                        }
                        readOnly
                        className="font-mono text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={copyUserToken}
                        disabled={!userToken || isLoadingUserToken}
                        aria-label="Copiar token"
                        title="Copiar token"
                      >
                        <Copy className="size-4" />
                      </Button>
                    </div>
                    {userTokenError && (
                      <p className="text-sm text-destructive">{userTokenError}</p>
                    )}
                  </div>
                )}
                {formError && <p className="text-sm text-destructive">{formError}</p>}
                <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Guardando..." : "Guardar"}
                  </Button>
                </div>
              </form>
            </SheetContent>
          </Sheet>

          <Sheet
            open={Boolean(tokenViewerUser)}
            onOpenChange={(open) => {
              if (!open) {
                closeTokenViewer();
              }
            }}
          >
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader className="border-b pr-12">
                <SheetTitle>Token de {displayUserName(tokenViewerUser)}</SheetTitle>
                <SheetDescription>
                  Token de acceso disponible solo para usuarios con rol sudo.
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-4 px-4 pb-4">
                <div className="space-y-2">
                  <Label htmlFor="tokenViewerToken">Token</Label>
                  <div className="flex gap-2">
                    <Input
                      id="tokenViewerToken"
                      value={
                        isLoadingTokenViewer
                          ? "Cargando token..."
                          : tokenViewerToken || "Token no disponible"
                      }
                      readOnly
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={copyTokenViewerToken}
                      disabled={!tokenViewerToken || isLoadingTokenViewer}
                      aria-label="Copiar token"
                      title="Copiar token"
                    >
                      <Copy className="size-4" />
                    </Button>
                  </div>
                  {tokenViewerError && (
                    <p className="text-sm text-destructive">{tokenViewerError}</p>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-2xl" />
              ))}
            </div>
          ) : users.length ? (
            <div className="-mt-1">
              {users.map((user) => (
                <div
                  key={user.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 border-b border-border/70 py-4 last:border-b-0 md:grid-cols-[minmax(12rem,1fr)_6rem_7.5rem_minmax(0,25rem)] md:gap-4 md:py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        user.enabled ? "bg-tone-2 text-tone-2-foreground" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {getInitials(displayUserName(user))}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate font-medium">{displayUserName(user)}</h3>
                      <p className="truncate text-sm text-muted-foreground">
                        @{user.username}
                        <span className="md:hidden"> · {getRoleLabel(user.role)}</span>
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="hidden w-fit md:inline-flex">
                    {getRoleLabel(user.role)}
                  </Badge>
                  <div className="flex items-center gap-2">
                    {renderEnabledSwitch(user)}
                    {canManageAllUsers && (
                      <span className="hidden text-sm text-muted-foreground md:inline">
                        {user.enabled ? "Activo" : "Inactivo"}
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 md:justify-end">
                    {canViewUserTokens && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => openTokenViewer(user)}
                      >
                        <KeyRound className="size-4" />
                        Token
                      </Button>
                    )}
                    {canImpersonateUser(user) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => handleImpersonateUser(user)}
                        disabled={impersonatingUserId === user.id}
                      >
                        <LogIn className="size-4" />
                        {impersonatingUserId === user.id ? (
                          "Entrando..."
                        ) : (
                          <>
                            Entrar<span className="hidden md:inline"> como</span>
                          </>
                        )}
                      </Button>
                    )}
                    {canEditUser(user) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => openEditForm(user)}
                      >
                        <Pencil className="size-4" />
                        Editar
                      </Button>
                    )}
                    {canDeleteUsers && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive max-md:ml-auto max-md:w-8 max-md:px-0"
                        aria-label={`Eliminar ${displayUserName(user)}`}
                        title="Eliminar usuario"
                        onClick={() => {
                          setDeleteTarget(user);
                          setDeleteError(null);
                        }}
                      >
                        <Trash2 className="size-4" />
                        <span className="hidden md:inline">Eliminar</span>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No hay usuarios registrados.</p>
          )}
        </div>
      </PageCard>

      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar usuario"
        description={`Esta acción eliminará a ${
          deleteTarget ? displayUserName(deleteTarget) : "este usuario"
        }.`}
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
