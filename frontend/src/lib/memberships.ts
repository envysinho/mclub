import { fullName } from "@/lib/constants";
import type { ClientResponse } from "@/types/api";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Days until the client's active membership ends (Infinity when there is none). */
export function getMembershipDaysRemaining(client: ClientResponse): number {
  if (!client.activeMembership?.endDate) {
    return Number.POSITIVE_INFINITY;
  }

  const endTime = new Date(client.activeMembership.endDate).getTime();
  if (Number.isNaN(endTime)) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.ceil((endTime - Date.now()) / DAY_IN_MS);
}

function normalizeWhatsappPhone(phone: string | null | undefined): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");

  if (!digits) {
    return null;
  }

  if (digits.length === 9) {
    return `51${digits}`;
  }

  if (digits.startsWith("51")) {
    return digits;
  }

  return null;
}

function formatReminderDate(dateString: string | null | undefined): string {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
  }).format(new Date(dateString));
}

/** wa.me link with the renewal reminder, or null when the client has no usable phone/membership. */
export function buildWhatsappReminderUrl(client: ClientResponse): string | null {
  const phone = normalizeWhatsappPhone(client.phone);
  const membership = client.activeMembership;

  if (!phone || !membership) {
    return null;
  }

  const message = `Hola ${fullName(client)}. Le recordamos que su mensualidad está próxima a vencer el ${formatReminderDate(membership.endDate)}. Le invitamos a renovar su membresía para continuar entrenando sin interrupciones.

Gracias por confiar en nosotros. ¡Lo esperamos!

M CLUB GYM
Crea tu mejor versión.`;
  const params = new URLSearchParams({ text: message });

  return `https://wa.me/${phone}?${params.toString()}`;
}
