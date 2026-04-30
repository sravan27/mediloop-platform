import {
  clearV2SessionStorageKeys,
  persistV2SessionFromBackendLogin,
} from "@/lib/auth/v2SessionStorage";
import { buildAuthHeaders, clearStoredActiveContext } from "@/lib/activeContext";
import {
  ConnectivityError,
  assertInternetReachable,
  assertNavigatorOnline,
  isLikelyConnectivityFailure,
  isUnreachableHttpStatus,
  toConnectivityError,
} from "@/lib/network/connectivity";

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

interface LoginResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  session_id: string;
  user: {
    id: string;
    email: string;
    role: string;
    full_name: string;
    tenant_id?: string;
  };
}

/** Registration often returns no JWT until email is verified. */
interface RegisterResponse {
  success?: boolean;
  message?: string;
  user?: { id: string; email: string };
  requiresVerification?: boolean;
  invitations_accepted?: number;
  access_token?: string;
  refresh_token?: string;
}

interface TokenVerification {
  valid: boolean;
  payload?: {
    sub: string;
    email: string;
    role: string;
    tenant_id?: string;
  };
}

async function throwFromAuthErrorResponse(
  response: Response,
  fallbackMessage: string,
): Promise<never> {
  if (isUnreachableHttpStatus(response.status)) {
    throw new ConnectivityError(
      "Can't reach the server right now. Check your connection and try again.",
    );
  }

  try {
    const raw = await response.text();
    const payload = raw.trim()
      ? (JSON.parse(raw) as { error?: string })
      : {};
    throw new Error(payload.error || fallbackMessage);
  } catch (e) {
    if (e instanceof ConnectivityError) throw e;
    if (e instanceof Error && !(e instanceof SyntaxError)) throw e;
    throw new ConnectivityError(
      "Can't reach the server or the response was invalid. Check your connection.",
      e instanceof Error ? { cause: e } : undefined,
    );
  }
}

class AuthClient {
  private token: string | null = null;

  constructor() {
    // Load token from localStorage on initialization
    this.token = localStorage.getItem("auth_token");
  }

  /**
   * Store tokens in BOTH legacy and V2 formats for compatibility
   */
  private storeTokens(data: LoginResponse | RegisterResponse): void {
    const access = "access_token" in data ? data.access_token : undefined;
    if (!access || typeof access !== "string") {
      this.token = null;
      // Never persist literal "undefined" — `localStorage.setItem` stringifies undefined.
      localStorage.removeItem("auth_token");
      clearV2SessionStorageKeys();
      localStorage.removeItem("mediloop_session_sync");
      localStorage.removeItem("mediloop_v2_user");
      console.log(
        "ℹ️ No access_token in response — session not stored (e.g. verify email first)",
      );
      return;
    }

    this.token = access;

    // ✅ Store in LEGACY format (for backward compatibility)
    localStorage.setItem("auth_token", this.token);

    const user = "user" in data && data.user ? data.user : null;
    if (user?.id) {
      const v2Session = {
        accessToken: access,
        refreshToken:
          ("refresh_token" in data && data.refresh_token) || access,
        userId: user.id,
        timestamp: Date.now(),
      };
      localStorage.setItem("mediloop_session_sync", JSON.stringify(v2Session));
      localStorage.setItem("mediloop_v2_user", JSON.stringify(user));
      persistV2SessionFromBackendLogin({
        accessToken: access,
        refreshToken:
          "refresh_token" in data ? data.refresh_token : undefined,
        userId: user.id,
      });
    }

    console.log("✅ Tokens stored in both legacy and V2 format");
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    assertNavigatorOnline();
    await assertInternetReachable();
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
    } catch (e) {
      if (isLikelyConnectivityFailure(e)) throw toConnectivityError(e);
      throw e;
    }

    if (!response.ok) {
      await throwFromAuthErrorResponse(response, "Login failed");
    }

    const data: LoginResponse = await response.json();
    this.storeTokens(data); // ✅ Use new storage method
    return data;
  }

  async register(
    email: string,
    password: string,
    fullName: string,
    role: string = "patient",
  ): Promise<RegisterResponse> {
    assertNavigatorOnline();
    await assertInternetReachable();
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, fullName, role }),
      });
    } catch (e) {
      if (isLikelyConnectivityFailure(e)) throw toConnectivityError(e);
      throw e;
    }

    if (!response.ok) {
      await throwFromAuthErrorResponse(response, "Registration failed");
    }

    const data: RegisterResponse = await response.json();
    this.storeTokens(data);
    return data;
  }

  async testProtectedRoute(): Promise<any> {
    if (!this.token) {
      throw new Error("No authentication token available");
    }

    const response = await fetch(`${API_BASE_URL}/api/protected`, {
      method: "GET",
      headers: buildAuthHeaders({
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Protected route access failed");
    }

    return await response.json();
  }

  async getProfile(): Promise<any> {
    if (!this.token) {
      throw new Error("No authentication token available");
    }

    const response = await fetch(`${API_BASE_URL}/api/me`, {
      method: "GET",
      headers: buildAuthHeaders({
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Profile fetch failed");
    }

    return await response.json();
  }

  // OAuth methods
  initiateGoogleAuth(): void {
    window.location.href = `${API_BASE_URL}/api/oauth/google`;
  }

  initiateFranceConnectAuth(): void {
    window.location.href = `${API_BASE_URL}/api/oauth/franceconnect`;
  }

  handleOAuthCallback(token: string): void {
    this.token = token;
    localStorage.setItem("auth_token", token);
    // Note: OAuth callback should ideally provide full user data to use storeTokens()
  }

  async verifyToken(): Promise<TokenVerification> {
    if (!this.token) {
      return { valid: false };
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/verify-token`, {
        method: "POST",
        headers: buildAuthHeaders({
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        }),
      });

      if (!response.ok) {
        return { valid: false };
      }

      const data = await response.json();
      return {
        valid: true,
        payload: data.payload,
      };
    } catch (error) {
      return { valid: false };
    }
  }

  logout(): void {
    this.token = null;

    // ✅ Clear BOTH legacy and V2 storage
    localStorage.removeItem("auth_token");
    localStorage.removeItem("mediloop_session_sync");
    localStorage.removeItem("mediloop_v2_user");
    clearV2SessionStorageKeys();
    clearStoredActiveContext();

    console.log("✅ Logged out - cleared all auth data");
  }

  getToken(): string | null {
    return this.token;
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }
}

export const authClient = new AuthClient();
