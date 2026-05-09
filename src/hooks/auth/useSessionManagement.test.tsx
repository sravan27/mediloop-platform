/* @vitest-environment jsdom */
/**
 * Unit tests for `hydrateV2FromStorage` — the cold-start path that decides
 * whether to trust the JWT / user_id sitting in localStorage.
 *
 * The new drift checks here are the frontend half of the stale-tab security
 * fix (the backend half lives in `enhancedJwtService.verifyToken`). We must
 * never accept a `/api/auth/profile` response whose identity differs from the
 * one in localStorage, because that's the exact gap that let a former-doctor
 * tab keep its surface after the DB was re-seeded with the same email under a
 * different role.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { RecoilRoot } from "recoil";
import type { ReactNode } from "react";

import {
  V2_SESSION_STORAGE_KEYS,
  persistV2SessionFromBackendLogin,
} from "@/lib/auth/v2SessionStorage";
import { useSessionManagement } from "./useSessionManagement";
import * as profileFetchModule from "./useProfileFetch";
import type { UserProfile } from "@/types/user";

const wrapper = ({ children }: { children: ReactNode }) => (
  <RecoilRoot>{children}</RecoilRoot>
);

function seedStorage({
  userId,
  email,
  role,
}: {
  userId: string;
  email: string;
  role: string;
}) {
  persistV2SessionFromBackendLogin({
    accessToken: "stub-access-token",
    refreshToken: "stub-refresh-token",
    userId,
  });
  localStorage.setItem(
    "mediloop_v2_user",
    JSON.stringify({ id: userId, email, role }),
  );
  localStorage.setItem("mediloop_session_sync", JSON.stringify({}));
  localStorage.setItem("auth_token", "stub-access-token");
}

function profileFixture(over: Partial<UserProfile>): UserProfile {
  return {
    id: "user-1",
    role: "doctor",
    role_id: null,
    full_name: "Old Doctor",
    email: "doc@example.com",
    avatar_url: null,
    date_of_birth: null,
    city: null,
    auth_method: "password",
    is_blocked: false,
    doctor_logo_url: null,
    doctor_signature_url: null,
    pharmacist_stamp_url: null,
    pharmacist_signature_url: null,
    cns_card_front: null,
    cns_card_back: null,
    cns_number: null,
    deleted_at: null,
    created_at: null,
    updated_at: null,
    license_number: null,
    phone_number: null,
    address: null,
    pharmacy_id: null,
    pharmacy_name: null,
    pharmacy_logo_url: null,
    email_verified: null,
    ...over,
  };
}

describe("useSessionManagement.hydrateV2FromStorage — drift checks", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "debug").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  it("returns false and skips the network when no tokens are stored", async () => {
    const spy = vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt");
    const { result } = renderHook(() => useSessionManagement(), { wrapper });

    let value: boolean | undefined;
    await act(async () => {
      value = await result.current.hydrateV2FromStorage();
    });

    expect(value).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it("clears every V2 storage key on 401/403 from /api/auth/profile", async () => {
    seedStorage({
      userId: "user-1",
      email: "doc@example.com",
      role: "doctor",
    });
    vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt").mockResolvedValue({
      status: "unauthorized",
    });

    const { result } = renderHook(() => useSessionManagement(), { wrapper });

    let value: boolean | undefined;
    await act(async () => {
      value = await result.current.hydrateV2FromStorage();
    });

    expect(value).toBe(false);
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.REFRESH_TOKEN)).toBeNull();
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBeNull();
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("mediloop_session_sync")).toBeNull();
    expect(localStorage.getItem("mediloop_v2_user")).toBeNull();
  });

  it(
    "clears storage when /api/auth/profile returns a different user id (id drift)",
    async () => {
      seedStorage({
        userId: "user-1",
        email: "doc@example.com",
        role: "doctor",
      });
      vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt").mockResolvedValue({
        status: "ok",
        profile: profileFixture({ id: "someone-else", email: "doc@example.com" }),
        permissions: [],
      });

      const { result } = renderHook(() => useSessionManagement(), { wrapper });

      let value: boolean | undefined;
      await act(async () => {
        value = await result.current.hydrateV2FromStorage();
      });

      expect(value).toBe(false);
      expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBeNull();
      expect(localStorage.getItem("mediloop_v2_user")).toBeNull();
    },
  );

  it(
    "clears storage when fetched email differs from cached email (re-registered same id, different identity)",
    async () => {
      seedStorage({
        userId: "user-1",
        email: "ridam57@yahoo.fr",
        role: "doctor",
      });
      // Server returns the right user id but a totally different email — this
      // is the post-truncate swap scenario.
      vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt").mockResolvedValue({
        status: "ok",
        profile: profileFixture({
          id: "user-1",
          email: "benou004@hotmail.com",
          role: "patient",
        }),
        permissions: [],
      });

      const { result } = renderHook(() => useSessionManagement(), { wrapper });

      let value: boolean | undefined;
      await act(async () => {
        value = await result.current.hydrateV2FromStorage();
      });

      expect(value).toBe(false);
      expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBeNull();
      expect(localStorage.getItem("mediloop_v2_user")).toBeNull();
    },
  );

  it("hydrates and keeps storage when id + email both match", async () => {
    seedStorage({
      userId: "user-1",
      email: "doc@example.com",
      role: "doctor",
    });
    vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt").mockResolvedValue({
      status: "ok",
      profile: profileFixture({ id: "user-1", email: "doc@example.com" }),
      permissions: ["read:dashboard"],
    });

    const { result } = renderHook(() => useSessionManagement(), { wrapper });

    let value: boolean | undefined;
    await act(async () => {
      value = await result.current.hydrateV2FromStorage();
    });

    expect(value).toBe(true);
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBe("user-1");
    expect(localStorage.getItem("mediloop_v2_user")).not.toBeNull();
  });

  it("treats email comparison as case-insensitive (no false positives)", async () => {
    seedStorage({
      userId: "user-1",
      email: "Doc@Example.COM",
      role: "doctor",
    });
    vi.spyOn(profileFetchModule, "fetchProfileForV2Jwt").mockResolvedValue({
      status: "ok",
      profile: profileFixture({ id: "user-1", email: "doc@example.com" }),
      permissions: [],
    });

    const { result } = renderHook(() => useSessionManagement(), { wrapper });

    let value: boolean | undefined;
    await act(async () => {
      value = await result.current.hydrateV2FromStorage();
    });

    expect(value).toBe(true);
    expect(localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID)).toBe("user-1");
  });
});
