/**
 * PR 2 — Stripe Connect onboarding for professional tenants (Rail A only).
 */

import { stripeConnectAccountRepository } from "../repositories/stripeConnectAccountRepository.ts";
import {
  assertStripeConnectEnabled,
  isStripeConnectEnabled,
} from "./stripeConnectConfig.ts";
import {
  type ConnectStripeClient,
  getDefaultConnectStripeClient,
} from "./stripeConnectClient.ts";
import {
  mapStripeAccountToOnboardingStatus,
  snapshotFromStripeAccount,
} from "./stripeConnectStatusMapper.ts";
import { auditStripeConnectLifecycle } from "./stripeConnectAudit.ts";
import type {
  StripeConnectAccountDto,
  StripeConnectOnboardingLinkResponse,
  StripeConnectStatusResponse,
} from "../types/stripeConnect.ts";
import { statusLabelFor as labelFor, toPublicConnectDto } from "../types/stripeConnect.ts";

export class ConnectOnboardingServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ConnectOnboardingServiceError";
  }
}

const CONNECT_MANAGER_ROLES = new Set([
  "pharmacy_owner",
  "pharmacist",
  "pharmacy_manager",
  "doctor",
  "doctor_owner",
  "cabinet_owner",
  "supplier_admin",
  "supplier_owner",
  "delivery_admin",
  "delivery_partner_owner",
  "superadmin",
]);

export function isConnectManagerRole(role: string): boolean {
  return CONNECT_MANAGER_ROLES.has(role.trim().toLowerCase());
}

export class ConnectOnboardingService {
  private stripeClient: ConnectStripeClient | null = null;

  constructor(
    private readonly repo = stripeConnectAccountRepository,
    private readonly stripeFactory: () => ConnectStripeClient =
      getDefaultConnectStripeClient,
  ) {}

  private get stripe(): ConnectStripeClient {
    if (!this.stripeClient) {
      this.stripeClient = this.stripeFactory();
    }
    return this.stripeClient;
  }

  assertConnectManagerRole(role: string): void {
    if (!isConnectManagerRole(role)) {
      throw new ConnectOnboardingServiceError(
        403,
        "role_forbidden",
        "Payout setup is only available to professional workspace owners.",
      );
    }
  }

  async getStatus(tenantId: string): Promise<StripeConnectStatusResponse> {
    const existing = await this.repo.findByTenantId(tenantId);
    const account = existing ?? await this.defaultNotStarted(tenantId);
    return this.toStatusResponse(account);
  }

  async createOnboardingLink(input: {
    tenantId: string;
    actorUserId: string;
    returnUrl: string;
    refreshUrl: string;
    jurisdiction?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<StripeConnectOnboardingLinkResponse> {
    assertStripeConnectEnabled();

    const previous = await this.repo.findByTenantId(input.tenantId);
    const shell = previous ??
      await this.repo.upsertShell({
        tenantId: input.tenantId,
        jurisdiction: input.jurisdiction ?? "LU",
      });

    let stripeAccountId = shell.stripeConnectAccountId;
    if (!stripeAccountId) {
      const created = await this.stripe.createExpressAccount({
        tenantId: input.tenantId,
        jurisdiction: shell.jurisdiction,
      });
      stripeAccountId = created.id;
      const attached = await this.repo.attachStripeAccount(
        input.tenantId,
        stripeAccountId,
      );
      await auditStripeConnectLifecycle({
        actorUserId: input.actorUserId,
        tenantId: input.tenantId,
        stripeConnectAccountId: stripeAccountId,
        previousStatus: previous?.onboardingStatus ?? "not_started",
        newStatus: attached.onboardingStatus,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
    }

    const link = await this.stripe.createAccountLink({
      accountId: stripeAccountId,
      returnUrl: input.returnUrl,
      refreshUrl: input.refreshUrl,
    });

    const account = await this.repo.findByTenantId(input.tenantId);
    return {
      url: link.url,
      expiresAt: link.expiresAt,
      account: toPublicConnectDto(account ?? shell),
    };
  }

  async syncAccount(input: {
    tenantId: string;
    actorUserId: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<StripeConnectStatusResponse> {
    assertStripeConnectEnabled();

    const existing = await this.repo.findByTenantId(input.tenantId);
    if (!existing?.stripeConnectAccountId) {
      return this.getStatus(input.tenantId);
    }

    const raw = await this.stripe.retrieveAccount(existing.stripeConnectAccountId);
    const snapshot = snapshotFromStripeAccount(raw);
    const onboardingStatus = mapStripeAccountToOnboardingStatus(
      snapshot,
      existing.onboardingStatus,
    );

    const updated = await this.repo.updateFromSync(input.tenantId, {
      onboardingStatus,
      chargesEnabled: snapshot.chargesEnabled,
      payoutsEnabled: snapshot.payoutsEnabled,
      requirementsCurrentlyDue: snapshot.requirementsCurrentlyDue,
    });

    if (onboardingStatus !== existing.onboardingStatus) {
      await auditStripeConnectLifecycle({
        actorUserId: input.actorUserId,
        tenantId: input.tenantId,
        stripeConnectAccountId: existing.stripeConnectAccountId,
        previousStatus: existing.onboardingStatus,
        newStatus: onboardingStatus,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
    }

    return this.toStatusResponse(updated);
  }

  async syncByStripeAccountId(stripeAccountId: string): Promise<void> {
    if (!isStripeConnectEnabled()) return;

    const existing = await this.repo.findByStripeAccountId(stripeAccountId);
    if (!existing?.stripeConnectAccountId) return;

    await this.syncAccount({
      tenantId: existing.tenantId,
      actorUserId: "00000000-0000-4000-8000-000000000000",
    });
  }

  private async defaultNotStarted(
    tenantId: string,
  ): Promise<StripeConnectAccountDto> {
    return {
      tenantId,
      jurisdiction: "LU",
      connectAccountType: "express",
      stripeConnectAccountId: null,
      onboardingStatus: "not_started",
      chargesEnabled: false,
      payoutsEnabled: false,
      requirementsCurrentlyDue: [],
      lastConnectSyncAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private toStatusResponse(
    account: StripeConnectAccountDto,
  ): StripeConnectStatusResponse {
    return {
      account: toPublicConnectDto(account),
      statusLabel: labelFor(account.onboardingStatus),
      connectEnabled: isStripeConnectEnabled(),
    };
  }
}
