import type { Role } from "@/types/api";

const ROLE_LABELS: Record<Role, string> = {
  SUDO: "sudo",
  ADMIN: "admin",
  USER: "user",
  ACCESS: "acceso",
};

export function getRoleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[role as Role] ?? role?.toLowerCase() ?? "";
}

export { ROLE_LABELS };
