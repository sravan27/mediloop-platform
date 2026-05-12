/**
 * WebSocket Notification Handler
 * Real-time notification delivery to web browsers
 */

import { enhancedJwtService } from "../../auth/services/enhancedJwtService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Store active WebSocket connections
const connections = new Map<string, Set<WebSocket>>();

/**
 * Register WebSocket connection for user
 */
export function registerConnection(userId: string, ws: WebSocket) {
  if (!connections.has(userId)) {
    connections.set(userId, new Set());
  }

  connections.get(userId)!.add(ws);

  console.log(
    `📡 WebSocket connected for user ${userId} (${connections.get(userId)!.size} active connections)`,
  );

  // Handle disconnection
  ws.addEventListener("close", () => {
    unregisterConnection(userId, ws);
  });
}

/**
 * Unregister WebSocket connection
 */
export function unregisterConnection(userId: string, ws: WebSocket) {
  const userConnections = connections.get(userId);

  if (userConnections) {
    userConnections.delete(ws);

    if (userConnections.size === 0) {
      connections.delete(userId);
      console.log(
        `📡 WebSocket disconnected for user ${userId} (no more active connections)`,
      );
    } else {
      console.log(
        `📡 WebSocket disconnected for user ${userId} (${userConnections.size} remaining)`,
      );
    }
  }
}

/**
 * Send notification to user via WebSocket
 */
export function sendNotificationToUser(
  userId: string,
  notification: {
    id?: string;
    title: string;
    body: string;
    imageUrl?: string;
    data?: Record<string, any>;
    actions?: Array<{ id: string; title: string }>;
    priority?: string;
    sentAt?: string;
  },
) {
  const userConnections = connections.get(userId);

  if (!userConnections || userConnections.size === 0) {
    console.log(`⚠️ No active WebSocket connections for user ${userId}`);
    return { success: false, reason: "no_active_connections" };
  }

  const message = JSON.stringify({
    type: "notification",
    payload: notification,
  });

  let successCount = 0;
  let failureCount = 0;

  userConnections.forEach((ws) => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        successCount++;
      } else {
        failureCount++;
        // Clean up dead connections
        userConnections.delete(ws);
      }
    } catch (error) {
      console.error(
        `❌ Error sending WebSocket message to user ${userId}:`,
        error,
      );
      failureCount++;
      userConnections.delete(ws);
    }
  });

  console.log(
    `📡 WebSocket notification sent to user ${userId}: ${successCount} success, ${failureCount} failed`,
  );

  return {
    success: successCount > 0,
    successCount,
    failureCount,
  };
}

function sendWsPayloadToUser(userId: string, payload: unknown): boolean {
  const userConnections = connections.get(userId);
  if (!userConnections || userConnections.size === 0) return false;
  const message = JSON.stringify(payload);
  let sent = false;
  userConnections.forEach((ws) => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        sent = true;
      }
    } catch {
      userConnections.delete(ws);
    }
  });
  return sent;
}

/**
 * Broadcast notification to all connected users
 */
export function broadcastNotification(notification: {
  title: string;
  body: string;
  imageUrl?: string;
  data?: Record<string, any>;
  priority?: string;
}) {
  const message = JSON.stringify({
    type: "broadcast",
    payload: notification,
  });

  let totalSuccess = 0;
  let totalFailure = 0;

  connections.forEach((userConnections, userId) => {
    userConnections.forEach((ws) => {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(message);
          totalSuccess++;
        } else {
          totalFailure++;
          userConnections.delete(ws);
        }
      } catch (error) {
        console.error(`❌ Error broadcasting to user ${userId}:`, error);
        totalFailure++;
        userConnections.delete(ws);
      }
    });
  });

  console.log(
    `📡 Broadcast sent: ${totalSuccess} success, ${totalFailure} failed`,
  );

  return {
    success: totalSuccess > 0,
    successCount: totalSuccess,
    failureCount: totalFailure,
  };
}

/**
 * Get active connection count
 */
export function getActiveConnectionCount(): {
  totalUsers: number;
  totalConnections: number;
} {
  let totalConnections = 0;

  connections.forEach((userConnections) => {
    totalConnections += userConnections.size;
  });

  return {
    totalUsers: connections.size,
    totalConnections,
  };
}

/**
 * Check if user is online (has active WebSocket connection)
 */
export function isUserOnline(userId: string): boolean {
  const userConnections = connections.get(userId);
  return userConnections ? userConnections.size > 0 : false;
}

/**
 * Create WebSocket endpoint handler for Oak
 */
export function createWebSocketHandler() {
  return async (ctx: any) => {
    const userIdRaw = ctx.request.url.searchParams.get("userId");
    const token = ctx.request.url.searchParams.get("token");

    if (!userIdRaw || !UUID_RE.test(userIdRaw.trim())) {
      ctx.response.status = 400;
      ctx.response.body = { error: "userId query parameter must be a valid UUID" };
      return;
    }
    const userId = userIdRaw.trim();

    if (!token) {
      ctx.response.status = 401;
      ctx.response.body = {
        error: "token query parameter required (same JWT as Authorization)",
      };
      return;
    }

    const verification = await enhancedJwtService.verifyToken(
      token,
      "websocket",
    );
    if (
      !verification.valid ||
      !verification.payload ||
      verification.payload.sub !== userId
    ) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Invalid or expired token" };
      return;
    }

    // Upgrade to WebSocket
    if (!ctx.isUpgradable) {
      ctx.response.status = 400;
      ctx.response.body = { error: "WebSocket upgrade required" };
      return;
    }

    const ws = await ctx.upgrade();

    // Register connection
    registerConnection(userId, ws);

    const sendJson = (payload: unknown) => {
      try {
        if (ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify(payload));
      } catch (e) {
        console.warn(
          `[notifications] WebSocket send skipped for user ${userId}:`,
          e,
        );
        unregisterConnection(userId, ws);
      }
    };

    // Deno/Oak: socket may still be CONNECTING right after upgrade — wait for OPEN
    // before sending, otherwise `InvalidStateError: readyState not OPEN`.
    const sendConnected = () => {
      sendJson({
        type: "connected",
        payload: {
          userId,
          timestamp: new Date().toISOString(),
        },
      });
    };
    if (ws.readyState === WebSocket.OPEN) {
      sendConnected();
    } else {
      ws.addEventListener("open", () => sendConnected(), { once: true });
    }

    // Handle incoming messages (e.g., acknowledgments, read receipts)
    ws.addEventListener("message", (event: MessageEvent) => {
      try {
        const message = JSON.parse(String(event.data));

        if (message.type === "ping") {
          sendJson({
            type: "pong",
            timestamp: new Date().toISOString(),
          });
        } else if (message.type === "notification_read") {
          // Handle notification read receipt
          console.log(
            `📖 User ${userId} read notification: ${message.notificationId}`,
          );
        } else if (message.type === "teleconsultation_typing") {
          const payload = (message.payload ?? {}) as Record<string, unknown>;
          const teleconsultationId = typeof payload.teleconsultationId === "string"
            ? payload.teleconsultationId.trim()
            : "";
          const isTyping = Boolean(payload.isTyping);
          if (!UUID_RE.test(teleconsultationId)) return;

          void (async () => {
            try {
              const tc = await postgresService.query(
                `SELECT id::text AS id, patient_id::text AS patient_id, doctor_id::text AS doctor_id
                 FROM public.teleconsultations
                 WHERE id = $1::uuid
                 LIMIT 1`,
                [teleconsultationId],
              );
              const row = tc.rows[0] as
                | { patient_id?: string; doctor_id?: string }
                | undefined;
              if (!row) return;
              const patientId = String(row.patient_id ?? "");
              const doctorId = String(row.doctor_id ?? "");
              const senderRole = userId === doctorId
                ? "doctor"
                : userId === patientId
                ? "patient"
                : null;
              if (!senderRole) return;
              const recipientUserId = senderRole === "doctor" ? patientId : doctorId;
              if (!UUID_RE.test(recipientUserId)) return;

              sendWsPayloadToUser(recipientUserId, {
                type: "teleconsultation_typing",
                payload: {
                  teleconsultationId,
                  senderUserId: userId,
                  senderRole,
                  isTyping,
                  timestamp: new Date().toISOString(),
                },
              });
            } catch (e) {
              console.warn("[notifications] typing relay failed", e);
            }
          })();
        }
      } catch (error) {
        console.error(
          `❌ Error handling WebSocket message from user ${userId}:`,
          error,
        );
      }
    });

    ws.addEventListener("error", (evt: Event) => {
      console.error(`❌ WebSocket error for user ${userId}:`, evt);
      unregisterConnection(userId, ws);
    });
  };
}
