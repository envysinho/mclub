import { clearSession, getStoredSession } from "@/lib/auth";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8082";

async function parseJsonResponse(res) {
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      payload && typeof payload.message === "string"
        ? payload.message
        : payload && typeof payload.error === "string"
          ? payload.error
          : "Error en la petición";
    throw new Error(message);
  }
  return payload;
}

export async function apiFetch(path, options = {}, onUnauthorized) {
  const session = getStoredSession();
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearSession();
    onUnauthorized?.();
    throw new Error("Sesión expirada");
  }

  if (res.status === 204) {
    return null;
  }

  return parseJsonResponse(res);
}

export async function getDashboard(onUnauthorized) {
  return apiFetch("/api/dashboard", {}, onUnauthorized);
}

export async function listMovements(limit = 20, onUnauthorized) {
  return apiFetch(`/api/movements?limit=${limit}`, {}, onUnauthorized);
}

export async function listClients(onUnauthorized) {
  return apiFetch("/api/clients", {}, onUnauthorized);
}

export async function getClient(id, onUnauthorized) {
  return apiFetch(`/api/clients/${id}`, {}, onUnauthorized);
}

export async function createClient(data, onUnauthorized) {
  return apiFetch(
    "/api/clients",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateClient(id, data, onUnauthorized) {
  return apiFetch(
    `/api/clients/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteClient(id, onUnauthorized) {
  return apiFetch(
    `/api/clients/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function listClientAttendances(clientId, onUnauthorized) {
  return apiFetch(`/api/clients/${clientId}/attendances`, {}, onUnauthorized);
}

export async function registerClientAttendance(clientId, onUnauthorized) {
  return apiFetch(
    `/api/clients/${clientId}/attendances`,
    { method: "POST" },
    onUnauthorized
  );
}

export async function listMembershipPlans(onUnauthorized) {
  return apiFetch("/api/membership-plans", {}, onUnauthorized);
}

export async function createMembershipPlan(data, onUnauthorized) {
  return apiFetch(
    "/api/membership-plans",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateMembershipPlan(id, data, onUnauthorized) {
  return apiFetch(
    `/api/membership-plans/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteMembershipPlan(id, onUnauthorized) {
  return apiFetch(
    `/api/membership-plans/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function assignMembership(data, onUnauthorized) {
  return apiFetch(
    "/api/memberships",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function renewMembership(data, onUnauthorized) {
  return apiFetch(
    "/api/memberships/renew",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateClientMembership(id, data, onUnauthorized) {
  return apiFetch(
    `/api/memberships/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createMembershipQrDownloadLink(membershipId, data, onUnauthorized) {
  return apiFetch(
    `/api/memberships/${membershipId}/qr-download-links`,
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function validateMembershipToken(data, onUnauthorized) {
  return apiFetch(
    "/api/memberships/validate",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function listProducts(onUnauthorized) {
  return apiFetch("/api/products", {}, onUnauthorized);
}

export async function createProduct(data, onUnauthorized) {
  return apiFetch(
    "/api/products",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateProduct(id, data, onUnauthorized) {
  return apiFetch(
    `/api/products/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteProduct(id, onUnauthorized) {
  return apiFetch(
    `/api/products/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function sellProduct(data, onUnauthorized) {
  return apiFetch(
    "/api/movements/product-sale",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteMovement(id, onUnauthorized) {
  return apiFetch(
    `/api/movements/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function getInventory(month, onUnauthorized) {
  const search = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiFetch(`/api/inventory${search}`, {}, onUnauthorized);
}

export async function getMonthlyReport(month, onUnauthorized) {
  const search = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiFetch(`/api/reports/monthly${search}`, {}, onUnauthorized);
}

export async function getDailyReport(date, onUnauthorized) {
  const search = date ? `?date=${encodeURIComponent(date)}` : "";
  return apiFetch(`/api/reports/daily${search}`, {}, onUnauthorized);
}

export async function getCashRegister(date, onUnauthorized) {
  const search = date ? `?date=${encodeURIComponent(date)}` : "";
  return apiFetch(`/api/cash-register${search}`, {}, onUnauthorized);
}

export async function saveCashRegister(data, onUnauthorized) {
  return apiFetch(
    "/api/cash-register",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createExpense(data, onUnauthorized) {
  return apiFetch(
    "/api/expenses",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createStockMovement(data, onUnauthorized) {
  return apiFetch(
    "/api/inventory/movements",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function listUsers(onUnauthorized) {
  return apiFetch("/api/users", {}, onUnauthorized);
}

export async function createUser(data, onUnauthorized) {
  return apiFetch(
    "/api/users",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function getUserToken(id, onUnauthorized) {
  return apiFetch(`/api/users/${id}/token`, {}, onUnauthorized);
}

export async function updateUser(id, data, onUnauthorized) {
  return apiFetch(
    `/api/users/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

/** The signed-in user's own name, phone and photo. */
export async function updateProfile(data, onUnauthorized) {
  return apiFetch("/api/users/me", { method: "PUT", body: JSON.stringify(data) }, onUnauthorized);
}

export async function getProfileStats(onUnauthorized) {
  return apiFetch("/api/users/me/stats", {}, onUnauthorized);
}

export async function impersonateUser(id, onUnauthorized) {
  return apiFetch(
    `/api/users/${id}/impersonate`,
    { method: "POST" },
    onUnauthorized
  );
}

export async function deleteUser(id, onUnauthorized) {
  return apiFetch(
    `/api/users/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

// --- Presence and support chat ---------------------------------------------------

/** "I'm still here": the server ignores it when a sudo is acting as someone else. */
export async function sendHeartbeat(onUnauthorized) {
  return apiFetch("/api/presence/heartbeat", { method: "POST" }, onUnauthorized);
}

/** "I'm leaving" (tab closing). `keepalive` lets the request finish while the page unloads. */
export async function sendOffline() {
  return apiFetch("/api/presence/offline", { method: "POST", keepalive: true });
}

/** Only the support account may call this: [{ userId, lastSeenAt, active }]. */
export async function getPresence(onUnauthorized) {
  return apiFetch("/api/presence", {}, onUnauthorized);
}

/** { agent, unread }: unread messages for me (or for every conversation, if I am support). */
export async function getSupportUnread(onUnauthorized) {
  return apiFetch("/api/support/unread", {}, onUnauthorized);
}

/** `after`: only newer messages (polling). `before`: the page just older (scrolling up). */
function cursorQuery(after, before) {
  if (before) return `?before=${encodeURIComponent(before)}`;
  return after ? `?after=${encodeURIComponent(after)}` : "";
}

export async function listMySupportMessages(after, onUnauthorized, before) {
  return apiFetch(`/api/support/messages${cursorQuery(after, before)}`, {}, onUnauthorized);
}

export async function sendSupportMessage(body, onUnauthorized) {
  return apiFetch("/api/support/messages", { method: "POST", body: JSON.stringify({ body }) }, onUnauthorized);
}

export async function markMySupportRead(onUnauthorized) {
  return apiFetch("/api/support/messages/read", { method: "POST" }, onUnauthorized);
}

export async function listSupportConversations(onUnauthorized) {
  return apiFetch("/api/support/conversations", {}, onUnauthorized);
}

export async function listSupportMessagesWith(userId, after, onUnauthorized, before) {
  return apiFetch(`/api/support/conversations/${userId}/messages${cursorQuery(after, before)}`, {}, onUnauthorized);
}

export async function replyToSupportConversation(userId, body, onUnauthorized) {
  return apiFetch(
    `/api/support/conversations/${userId}/messages`,
    { method: "POST", body: JSON.stringify({ body }) },
    onUnauthorized
  );
}

export async function markSupportConversationRead(userId, onUnauthorized) {
  return apiFetch(`/api/support/conversations/${userId}/read`, { method: "POST" }, onUnauthorized);
}
