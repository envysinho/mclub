import { clearSession, getStoredSession } from "@/lib/auth";
import type {
  AssignMembershipRequest,
  CashRegisterResponse,
  ClientAttendanceResponse,
  ClientResponse,
  CreateClientRequest,
  CreateExpenseRequest,
  CreateMembershipPlanRequest,
  CreateMembershipQrLinkRequest,
  CreateProductRequest,
  CreateStockMovementRequest,
  CreateUserRequest,
  DailyReportResponse,
  DashboardResponse,
  ExpenseResponse,
  ImpersonationResponse,
  InventoryResponse,
  MembershipAssignmentResponse,
  MembershipPlanResponse,
  MembershipQrLinkResponse,
  MembershipValidationResponse,
  MonthlyReportResponse,
  MovementResponse,
  PresenceResponse,
  ProductResponse,
  ProductSaleRequest,
  ProfileStatsResponse,
  RenewMembershipRequest,
  SaveCashRegisterRequest,
  StockMovementResponse,
  SupportConversationResponse,
  SupportMessageResponse,
  SupportUnreadResponse,
  ChangePasswordRequest,
  UpdateClientMembershipRequest,
  UpdateClientRequest,
  UpdateMembershipPlanRequest,
  UpdateProductRequest,
  UpdateProfileRequest,
  UpdateUserRequest,
  UpdateUserResponse,
  UserResponse,
  UserTokenResponse,
  ValidateMembershipTokenRequest,
} from "@/types/api";

const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8082";

/** Called when the server says the session is over (401), so the app can show the login. */
export type OnUnauthorized = (() => void) | undefined;

async function parseJsonResponse<T>(res: Response): Promise<T> {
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
  return payload as T;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  onUnauthorized?: OnUnauthorized
): Promise<T> {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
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
    return null as T;
  }

  return parseJsonResponse<T>(res);
}

export async function getDashboard(onUnauthorized?: OnUnauthorized): Promise<DashboardResponse> {
  return apiFetch<DashboardResponse>("/api/dashboard", {}, onUnauthorized);
}

export async function listMovements(limit = 20, onUnauthorized?: OnUnauthorized): Promise<MovementResponse[]> {
  return apiFetch<MovementResponse[]>(`/api/movements?limit=${limit}`, {}, onUnauthorized);
}

export async function listClients(onUnauthorized?: OnUnauthorized): Promise<ClientResponse[]> {
  return apiFetch<ClientResponse[]>("/api/clients", {}, onUnauthorized);
}

export async function getClient(id: number, onUnauthorized?: OnUnauthorized): Promise<ClientResponse> {
  return apiFetch<ClientResponse>(`/api/clients/${id}`, {}, onUnauthorized);
}

export async function createClient(data: Partial<CreateClientRequest>, onUnauthorized?: OnUnauthorized): Promise<ClientResponse> {
  return apiFetch<ClientResponse>(
    "/api/clients",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateClient(id: number, data: Partial<UpdateClientRequest>, onUnauthorized?: OnUnauthorized): Promise<ClientResponse> {
  return apiFetch<ClientResponse>(
    `/api/clients/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteClient(id: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(
    `/api/clients/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function listClientAttendances(clientId: number, onUnauthorized?: OnUnauthorized): Promise<ClientAttendanceResponse[]> {
  return apiFetch<ClientAttendanceResponse[]>(`/api/clients/${clientId}/attendances`, {}, onUnauthorized);
}

export async function registerClientAttendance(clientId: number, onUnauthorized?: OnUnauthorized): Promise<ClientAttendanceResponse> {
  return apiFetch<ClientAttendanceResponse>(
    `/api/clients/${clientId}/attendances`,
    { method: "POST" },
    onUnauthorized
  );
}

export async function listMembershipPlans(onUnauthorized?: OnUnauthorized): Promise<MembershipPlanResponse[]> {
  return apiFetch<MembershipPlanResponse[]>("/api/membership-plans", {}, onUnauthorized);
}

export async function createMembershipPlan(data: Partial<CreateMembershipPlanRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipPlanResponse> {
  return apiFetch<MembershipPlanResponse>(
    "/api/membership-plans",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateMembershipPlan(id: number, data: Partial<UpdateMembershipPlanRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipPlanResponse> {
  return apiFetch<MembershipPlanResponse>(
    `/api/membership-plans/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteMembershipPlan(id: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(
    `/api/membership-plans/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function assignMembership(data: Partial<AssignMembershipRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipAssignmentResponse> {
  return apiFetch<MembershipAssignmentResponse>(
    "/api/memberships",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function renewMembership(data: Partial<RenewMembershipRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipAssignmentResponse> {
  return apiFetch<MembershipAssignmentResponse>(
    "/api/memberships/renew",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateClientMembership(id: number, data: Partial<UpdateClientMembershipRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipAssignmentResponse> {
  return apiFetch<MembershipAssignmentResponse>(
    `/api/memberships/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createMembershipQrDownloadLink(membershipId: number, data: Partial<CreateMembershipQrLinkRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipQrLinkResponse> {
  return apiFetch<MembershipQrLinkResponse>(
    `/api/memberships/${membershipId}/qr-download-links`,
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function validateMembershipToken(data: Partial<ValidateMembershipTokenRequest>, onUnauthorized?: OnUnauthorized): Promise<MembershipValidationResponse> {
  return apiFetch<MembershipValidationResponse>(
    "/api/memberships/validate",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function listProducts(onUnauthorized?: OnUnauthorized): Promise<ProductResponse[]> {
  return apiFetch<ProductResponse[]>("/api/products", {}, onUnauthorized);
}

export async function createProduct(data: Partial<CreateProductRequest>, onUnauthorized?: OnUnauthorized): Promise<ProductResponse> {
  return apiFetch<ProductResponse>(
    "/api/products",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function updateProduct(id: number, data: Partial<UpdateProductRequest>, onUnauthorized?: OnUnauthorized): Promise<ProductResponse> {
  return apiFetch<ProductResponse>(
    `/api/products/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteProduct(id: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(
    `/api/products/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function sellProduct(data: Partial<ProductSaleRequest>, onUnauthorized?: OnUnauthorized): Promise<MovementResponse> {
  return apiFetch<MovementResponse>(
    "/api/movements/product-sale",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function deleteMovement(id: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(
    `/api/movements/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

export async function getInventory(month?: string, onUnauthorized?: OnUnauthorized): Promise<InventoryResponse> {
  const search = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiFetch<InventoryResponse>(`/api/inventory${search}`, {}, onUnauthorized);
}

export async function getMonthlyReport(month?: string, onUnauthorized?: OnUnauthorized): Promise<MonthlyReportResponse> {
  const search = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiFetch<MonthlyReportResponse>(`/api/reports/monthly${search}`, {}, onUnauthorized);
}

export async function getDailyReport(date?: string, onUnauthorized?: OnUnauthorized): Promise<DailyReportResponse> {
  const search = date ? `?date=${encodeURIComponent(date)}` : "";
  return apiFetch<DailyReportResponse>(`/api/reports/daily${search}`, {}, onUnauthorized);
}

export async function getCashRegister(date?: string, onUnauthorized?: OnUnauthorized): Promise<CashRegisterResponse> {
  const search = date ? `?date=${encodeURIComponent(date)}` : "";
  return apiFetch<CashRegisterResponse>(`/api/cash-register${search}`, {}, onUnauthorized);
}

export async function saveCashRegister(data: Partial<SaveCashRegisterRequest>, onUnauthorized?: OnUnauthorized): Promise<CashRegisterResponse> {
  return apiFetch<CashRegisterResponse>(
    "/api/cash-register",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createExpense(data: Partial<CreateExpenseRequest>, onUnauthorized?: OnUnauthorized): Promise<ExpenseResponse> {
  return apiFetch<ExpenseResponse>(
    "/api/expenses",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function createStockMovement(data: Partial<CreateStockMovementRequest>, onUnauthorized?: OnUnauthorized): Promise<StockMovementResponse> {
  return apiFetch<StockMovementResponse>(
    "/api/inventory/movements",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function listUsers(onUnauthorized?: OnUnauthorized): Promise<UserResponse[]> {
  return apiFetch<UserResponse[]>("/api/users", {}, onUnauthorized);
}

export async function createUser(data: Partial<CreateUserRequest>, onUnauthorized?: OnUnauthorized): Promise<UserResponse> {
  return apiFetch<UserResponse>(
    "/api/users",
    { method: "POST", body: JSON.stringify(data) },
    onUnauthorized
  );
}

export async function getUserToken(id: number, onUnauthorized?: OnUnauthorized): Promise<UserTokenResponse> {
  return apiFetch<UserTokenResponse>(`/api/users/${id}/token`, {}, onUnauthorized);
}

export async function updateUser(id: number, data: Partial<UpdateUserRequest>, onUnauthorized?: OnUnauthorized): Promise<UpdateUserResponse> {
  return apiFetch<UpdateUserResponse>(
    `/api/users/${id}`,
    { method: "PUT", body: JSON.stringify(data) },
    onUnauthorized
  );
}

/** The signed-in user's own name, phone and photo. */
export async function updateProfile(data: Partial<UpdateProfileRequest>, onUnauthorized?: OnUnauthorized): Promise<UpdateUserResponse> {
  return apiFetch<UpdateUserResponse>("/api/users/me", { method: "PUT", body: JSON.stringify(data) }, onUnauthorized);
}

/** Changes the signed-in user's own password; the current one must be correct. */
export async function changePassword(data: ChangePasswordRequest, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>("/api/users/me/password", { method: "PUT", body: JSON.stringify(data) }, onUnauthorized);
}

export async function getProfileStats(onUnauthorized?: OnUnauthorized): Promise<ProfileStatsResponse> {
  return apiFetch<ProfileStatsResponse>("/api/users/me/stats", {}, onUnauthorized);
}

export async function impersonateUser(id: number, onUnauthorized?: OnUnauthorized): Promise<ImpersonationResponse> {
  return apiFetch<ImpersonationResponse>(
    `/api/users/${id}/impersonate`,
    { method: "POST" },
    onUnauthorized
  );
}

export async function deleteUser(id: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(
    `/api/users/${id}`,
    { method: "DELETE" },
    onUnauthorized
  );
}

// --- Presence and support chat ---------------------------------------------------

/** "I'm still here": the server ignores it when a sudo is acting as someone else. */
export async function sendHeartbeat(onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>("/api/presence/heartbeat", { method: "POST" }, onUnauthorized);
}

/** "I'm leaving" (tab closing). `keepalive` lets the request finish while the page unloads. */
export async function sendOffline(): Promise<void> {
  return apiFetch<void>("/api/presence/offline", { method: "POST", keepalive: true });
}

/** Only the support account may call this: [{ userId, lastSeenAt, active }]. */
export async function getPresence(onUnauthorized?: OnUnauthorized): Promise<PresenceResponse[]> {
  return apiFetch<PresenceResponse[]>("/api/presence", {}, onUnauthorized);
}

/** { agent, unread }: unread messages for me (or for every conversation, if I am support). */
export async function getSupportUnread(onUnauthorized?: OnUnauthorized): Promise<SupportUnreadResponse> {
  return apiFetch<SupportUnreadResponse>("/api/support/unread", {}, onUnauthorized);
}

/** `after`: only newer messages (polling). `before`: the page just older (scrolling up). */
function cursorQuery(after?: number | null, before?: number | null): string {
  if (before) return `?before=${encodeURIComponent(before)}`;
  return after ? `?after=${encodeURIComponent(after)}` : "";
}

export async function listMySupportMessages(after?: number | null, onUnauthorized?: OnUnauthorized, before?: number | null): Promise<SupportMessageResponse[]> {
  return apiFetch<SupportMessageResponse[]>(`/api/support/messages${cursorQuery(after, before)}`, {}, onUnauthorized);
}

export async function sendSupportMessage(body: string, onUnauthorized?: OnUnauthorized): Promise<SupportMessageResponse> {
  return apiFetch<SupportMessageResponse>("/api/support/messages", { method: "POST", body: JSON.stringify({ body }) }, onUnauthorized);
}

export async function markMySupportRead(onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>("/api/support/messages/read", { method: "POST" }, onUnauthorized);
}

export async function listSupportConversations(onUnauthorized?: OnUnauthorized): Promise<SupportConversationResponse[]> {
  return apiFetch<SupportConversationResponse[]>("/api/support/conversations", {}, onUnauthorized);
}

export async function listSupportMessagesWith(userId: number, after?: number | null, onUnauthorized?: OnUnauthorized, before?: number | null): Promise<SupportMessageResponse[]> {
  return apiFetch<SupportMessageResponse[]>(`/api/support/conversations/${userId}/messages${cursorQuery(after, before)}`, {}, onUnauthorized);
}

export async function replyToSupportConversation(userId: number, body: string, onUnauthorized?: OnUnauthorized): Promise<SupportMessageResponse> {
  return apiFetch<SupportMessageResponse>(
    `/api/support/conversations/${userId}/messages`,
    { method: "POST", body: JSON.stringify({ body }) },
    onUnauthorized
  );
}

export async function markSupportConversationRead(userId: number, onUnauthorized?: OnUnauthorized): Promise<void> {
  return apiFetch<void>(`/api/support/conversations/${userId}/read`, { method: "POST" }, onUnauthorized);
}
