import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { loadFhirConfig } from "../fhir.config.ts";

const router = new Router();

type JwtUser = {
  id?: string;
  role?: string;
};

function requireAdminOrSuperadmin(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user || !["superadmin", "admin"].includes(user.role ?? "")) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Admin access required" };
    return null;
  }
  return user;
}

/**
 * GET /api/admin/fhir/health
 * Returns HAPI FHIR server health status.
 */
router.get("/api/admin/fhir/health", async (ctx: Context) => {
  if (!requireAdminOrSuperadmin(ctx)) return;

  const config = loadFhirConfig();

  if (!config.enabled) {
    ctx.response.status = 200;
    ctx.response.body = {
      status: "disabled",
      message: "FHIR integration is disabled",
    };
    return;
  }

  try {
    const response = await fetch(`${config.baseUrl}/metadata`, {
      method: "GET",
      headers: { Accept: "application/fhir+json" },
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const metadata = await response.json();
      ctx.response.status = 200;
      ctx.response.body = {
        status: "healthy",
        fhirVersion: metadata.fhirVersion ?? config.defaultVersion,
        serverName: metadata.software?.name ?? "HAPI FHIR",
        serverVersion: metadata.software?.version ?? "unknown",
        baseUrl: config.baseUrl,
      };
    } else {
      ctx.response.status = 503;
      ctx.response.body = {
        status: "unhealthy",
        httpStatus: response.status,
        message: `HAPI FHIR returned ${response.status}`,
      };
    }
  } catch (error) {
    ctx.response.status = 503;
    ctx.response.body = {
      status: "unreachable",
      message: error instanceof Error ? error.message : "Connection failed",
      baseUrl: config.baseUrl,
    };
  }
});

/**
 * GET /api/admin/fhir/resources/:type/:id
 * Reads a specific FHIR resource (admin debugging only).
 */
router.get("/api/admin/fhir/resources/:type/:id", async (ctx: Context) => {
  if (!requireAdminOrSuperadmin(ctx)) return;

  const config = loadFhirConfig();

  if (!config.enabled) {
    ctx.response.status = 400;
    ctx.response.body = { error: "FHIR integration is disabled" };
    return;
  }

  const resourceType = (ctx as unknown as { params: Record<string, string> }).params.type;
  const resourceId = (ctx as unknown as { params: Record<string, string> }).params.id;

  try {
    const response = await fetch(
      `${config.baseUrl}/${resourceType}/${resourceId}`,
      {
        method: "GET",
        headers: {
          Accept: "application/fhir+json",
          ...(config.internalToken
            ? { Authorization: `Bearer ${config.internalToken}` }
            : {}),
        },
        signal: AbortSignal.timeout(10000),
      },
    );

    const body = await response.json();
    ctx.response.status = response.status;
    ctx.response.body = body;
  } catch (error) {
    ctx.response.status = 502;
    ctx.response.body = {
      error: "Failed to reach HAPI FHIR",
      message: error instanceof Error ? error.message : String(error),
    };
  }
});

export const fhirAdminRoutes = router;
