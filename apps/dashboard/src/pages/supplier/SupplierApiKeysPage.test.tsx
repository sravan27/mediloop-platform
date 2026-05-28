/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockList = vi.fn();
const mockCreate = vi.fn();
const mockRevoke = vi.fn();
vi.mock("@/services/supplierApiKeysApi", () => ({
  listSupplierApiKeys: (...args: unknown[]) => mockList(...args),
  createSupplierApiKey: (...args: unknown[]) => mockCreate(...args),
  revokeSupplierApiKey: (...args: unknown[]) => mockRevoke(...args),
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

import SupplierApiKeysPage from "./SupplierApiKeysPage";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SupplierApiKeysPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierApiKeysPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ userRole: "supplier_admin" });
    mockList.mockResolvedValue({
      items: [{
        id: "k1",
        supplierTenantId: "s1",
        name: "Import bot",
        keyPrefix: "mlsup_ab12",
        maskedKey: "mlsup_ab12****",
        scopes: ["supplier.catalog.import"],
        status: "active",
        revokedAt: null,
        lastUsedAt: null,
        createdByUserId: "u1",
        createdAt: "2026-05-28T02:00:00.000Z",
        updatedAt: "2026-05-28T02:00:00.000Z",
      }],
    });
    mockCreate.mockResolvedValue({
      key: {
        id: "k2",
        supplierTenantId: "s1",
        name: "New key",
        keyPrefix: "mlsup_zz99",
        maskedKey: "mlsup_zz99****",
        scopes: ["supplier.catalog.import"],
        status: "active",
        revokedAt: null,
        lastUsedAt: null,
        createdByUserId: "u1",
        createdAt: "2026-05-28T03:00:00.000Z",
        updatedAt: "2026-05-28T03:00:00.000Z",
      },
      apiKey: "mlsup_raw_key_visible_once",
      message: "once",
    });
    mockRevoke.mockResolvedValue({
      key: { id: "k1", status: "revoked" },
    });
  });

  it("renders API keys list with masked key only", async () => {
    renderPage();
    expect(await screen.findByTestId("api-keys-table")).toBeTruthy();
    expect(screen.getByText("mlsup_ab12****")).toBeTruthy();
    expect(screen.queryByText("mlsup_raw_key_visible_once")).toBeNull();
  });

  it("create modal displays raw key once", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId("open-create-key-modal"));
    await user.type(screen.getByTestId("api-key-name-input"), "New key");
    await user.click(screen.getByTestId("create-api-key-submit"));
    expect(await screen.findByTestId("new-raw-key")).toBeTruthy();
    expect(screen.getByText("mlsup_raw_key_visible_once")).toBeTruthy();
  });

  it("no raw key appears after refresh-like reopen", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId("open-create-key-modal"));
    await user.click(screen.getByTestId("close-create-key-modal"));
    await user.click(screen.getByTestId("open-create-key-modal"));
    expect(screen.queryByTestId("new-raw-key")).toBeNull();
  });

  it("revoke action works for admin", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId("revoke-key-k1"));
    expect(mockRevoke.mock.calls[0]?.[0]).toBe("k1");
  });

  it("supplier_staff sees no create/revoke actions", async () => {
    mockUseAuth.mockReturnValue({ userRole: "supplier_staff" });
    renderPage();
    await screen.findByTestId("api-keys-table");
    expect(screen.queryByTestId("open-create-key-modal")).toBeNull();
    expect(screen.queryByTestId("revoke-key-k1")).toBeNull();
  });
});

