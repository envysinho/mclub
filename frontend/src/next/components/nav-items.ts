import { BarChart3, Boxes, CreditCard, Home, Package, QrCode, Receipt, ScanLine, ShieldCheck, Users, WalletCards, type AppIcon } from "@/next/components/icons";

export type PageId =
  | "dashboard" | "clients" | "memberships" | "validation" | "qrAccess" | "products"
  | "inventory" | "movements" | "cash" | "reports" | "users" | "profile";

/** Set by the "+" menu or the Inicio; the target page opens its form and clears it. */
export type PendingAction = "sale" | "newClient" | "newProduct" | { type: "renew"; clientId: number };

/** What the "+" menu can ask for ("renew" only takes the user to the client list). */
export type CreateActionId = "sale" | "newClient" | "newProduct" | "renew";

/** Sections of the app, shared by the floating side menu, the bottom bar and the header. */
export type NavItem = {
  id: PageId;
  icon: AppIcon;
  label: string;
  /** Roles allowed to see the section; everyone when omitted. */
  roles?: readonly string[];
};

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", icon: Home, label: "Inicio" },
  { id: "clients", icon: Users, label: "Clientes" },
  { id: "memberships", icon: CreditCard, label: "Membresías" },
  { id: "validation", icon: ScanLine, label: "Validación" },
  { id: "qrAccess", icon: QrCode, label: "Modo kiosco", roles: ["SUDO", "ACCESS"] },
  { id: "products", icon: Package, label: "Productos" },
  { id: "inventory", icon: Boxes, label: "Inventario" },
  { id: "movements", icon: Receipt, label: "Movimientos" },
  { id: "cash", icon: WalletCards, label: "Caja" },
  { id: "reports", icon: BarChart3, label: "Reportes", roles: ["SUDO", "ADMIN"] },
  { id: "users", icon: ShieldCheck, label: "Usuarios", roles: ["SUDO", "ADMIN"] },
];
