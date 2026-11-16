import { ChevronDown, LogOut, Moon, Search, ShieldCheck, Sun, X } from "@/next/components/icons";
import { SidebarTrigger } from "@/next/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/next/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/next/components/ui/dropdown-menu";
import { getRoleLabel } from "@/lib/roles";

function getInitials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const iconButtonClass =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function AppHeader({
  title,
  isDark,
  onToggleTheme,
  searchValue = "",
  onSearchChange,
  showSearch = false,
  showSidebarTrigger = true,
  isImpersonating = false,
  impersonator,
  user,
  onLogout,
  onStopImpersonation,
}) {
  const impersonatorName = impersonator?.name || impersonator?.username || "sudo";
  const userName = user?.name || user?.username || "usuario";
  const roleLabel = user ? getRoleLabel(user.role) : "";

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-6 lg:px-8">
      {showSidebarTrigger && (
        <SidebarTrigger className="-ml-1 size-10 rounded-full border bg-card shadow-xs lg:hidden" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="truncate text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{title}</h1>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {showSearch && (
          <div className="relative hidden md:block md:w-64 xl:w-80">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchValue}
              onChange={(event) => onSearchChange?.(event.target.value)}
              placeholder="Buscar cliente o producto"
              aria-label="Buscar cliente o producto"
              className="h-10 w-full rounded-full border border-border bg-card pr-10 pl-10 text-sm shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchValue && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => onSearchChange?.("")}
                className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        )}

        {isImpersonating && (
          <div className="flex h-10 items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 pr-1 pl-3 text-xs text-amber-700 dark:text-amber-200">
            <ShieldCheck className="size-4 shrink-0" />
            <span className="hidden max-w-48 truncate sm:inline">
              {impersonatorName} como {userName}
            </span>
            <button
              type="button"
              onClick={onStopImpersonation}
              aria-label="Volver a sudo"
              title="Volver a sudo"
              className="inline-flex size-8 items-center justify-center rounded-full hover:bg-amber-500/20"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          title={isDark ? "Modo claro" : "Modo oscuro"}
          onClick={onToggleTheme}
          className={iconButtonClass}
        >
          {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>

        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex items-center gap-1.5 rounded-full p-0.5 pr-2 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Menú de usuario"
            >
              <Avatar className="size-10">
                <AvatarFallback className="bg-tone-2 text-sm font-medium text-tone-2-foreground">
                  {getInitials(userName)}
                </AvatarFallback>
              </Avatar>
              <ChevronDown className="size-4 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-56 rounded-2xl p-1.5">
              <div className="px-2 py-1.5">
                <div className="truncate text-sm font-medium text-foreground">{userName}</div>
                <div className="truncate text-xs font-normal text-muted-foreground">
                  {[user.username && `@${user.username}`, roleLabel].filter(Boolean).join(" · ")}
                </div>
              </div>
              {onLogout && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={onLogout}
                    className="rounded-xl px-2 py-1.5"
                  >
                    <LogOut className="size-4" />
                    Cerrar sesión
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {showSearch && (
        <div className="relative w-full md:hidden">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange?.(event.target.value)}
            placeholder="Buscar cliente o producto"
            aria-label="Buscar cliente o producto"
            className="h-10 w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </div>
      )}
    </header>
  );
}

export default AppHeader;
