import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isSecuredRefillOnApproveEnabled,
  resolveSecuredRefillMintDecision,
} from "../../../backend/modules/prescriptions/services/securedRefillPolicy.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({ name: "securedRefillPolicy: flag off skips mint", ...testOpts }, () => {
  const prev = Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE");
  Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", "0");
  try {
    assertEquals(isSecuredRefillOnApproveEnabled(), false);
    assertEquals(
      resolveSecuredRefillMintDecision(
        { securedRefillMode: "required" },
        true,
      ),
      { action: "skip" },
    );
  } finally {
    if (prev === undefined) Deno.env.delete("MEDILOOP_SECURED_REFILL_ON_APPROVE");
    else Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", prev);
  }
});

Deno.test({ name: "securedRefillPolicy: inherit without source skips", ...testOpts }, () => {
  const prev = Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE");
  Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", "1");
  try {
    assertEquals(
      resolveSecuredRefillMintDecision({ securedRefillMode: "inherit" }, false),
      { action: "skip" },
    );
    assertEquals(
      resolveSecuredRefillMintDecision({ securedRefillMode: "inherit" }, true),
      { action: "mint", required: false },
    );
    assertEquals(
      resolveSecuredRefillMintDecision({ securedRefillMode: "off" }, true),
      { action: "skip" },
    );
    assertEquals(
      resolveSecuredRefillMintDecision({ securedRefillMode: "required" }, false),
      { action: "mint", required: true },
    );
  } finally {
    if (prev === undefined) Deno.env.delete("MEDILOOP_SECURED_REFILL_ON_APPROVE");
    else Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", prev);
  }
});
