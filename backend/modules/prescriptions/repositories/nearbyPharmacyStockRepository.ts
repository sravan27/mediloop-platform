import { postgresService } from "../../../shared/services/postgresService.ts";
import type { MedicationCodeSystem } from "../types/index.ts";

export interface RemainingPrescriptionItemRow {
  prescriptionItemId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
}

export interface CrossPharmacyStockAggregateRow {
  pharmacyTenantId: string;
  pharmacyName: string;
  addressSummary: string | null;
  visitLat: number;
  visitLng: number;
  availableItemCount: number;
  totalItemCount: number;
}

export class NearbyPharmacyStockRepository {
  async listRemainingItemsForLookup(
    patientUserId: string,
    notificationId: string,
    pharmacyOrderId: string | null,
  ): Promise<RemainingPrescriptionItemRow[]> {
    const params: unknown[] = [patientUserId, notificationId];
    let orderClause = "";
    if (pharmacyOrderId) {
      params.push(pharmacyOrderId);
      orderClause = `
        OR (
          n.pharmacy_order_id = $3
          AND n.id != $2
        )`;
    }

    const { rows } = await postgresService.query(
      `SELECT DISTINCT
              pi.id::text AS prescription_item_id,
              pi.medication_code,
              pi.medication_code_system,
              pi.medication_name
         FROM pharmacy_shortage_notifications n
         JOIN prescription_items pi ON pi.id = n.prescription_item_id
        WHERE n.patient_user_id = $1
          AND n.status = 'acknowledged'
          AND n.patient_choice = 'request_other_pharmacy'
          AND n.reason IN (
            'out_of_stock',
            'partial_stock',
            'under_order',
            'discontinued',
            'unavailable'
          )
          AND (
            n.id = $2
            ${orderClause}
          )`,
      params,
    );

    return rows.map((row) => ({
      prescriptionItemId: String(
        (row as Record<string, unknown>).prescription_item_id,
      ),
      medicationCode: String((row as Record<string, unknown>).medication_code),
      medicationCodeSystem: String(
        (row as Record<string, unknown>).medication_code_system,
      ) as MedicationCodeSystem,
      medicationName: String(
        (row as Record<string, unknown>).medication_name,
      ),
    }));
  }

  async aggregateStockAcrossPharmacies(
    excludePharmacyTenantId: string,
    codes: ReadonlyArray<{
      code: string;
      codeSystem: MedicationCodeSystem;
    }>,
  ): Promise<CrossPharmacyStockAggregateRow[]> {
    if (codes.length === 0) return [];

    const params: unknown[] = [excludePharmacyTenantId];
    const tuples: string[] = [];
    for (const c of codes) {
      params.push(c.code);
      params.push(c.codeSystem);
      tuples.push(`($${params.length - 1}, $${params.length})`);
    }

    const { rows } = await postgresService.query(
      `WITH wanted(medication_code, medication_code_system) AS (
         VALUES ${tuples.join(", ")}
       ),
       per_pharmacy_item AS (
         SELECT
           t.id::text AS pharmacy_tenant_id,
           t.name AS pharmacy_name,
           t.visit_address_line AS address_summary,
           t.visit_lat,
           t.visit_lng,
           w.medication_code,
           w.medication_code_system,
           COALESCE(
             SUM(
               GREATEST(
                 si.quantity_available - COALESCE(si.quantity_reserved, 0),
                 0
               )
             ),
             0
           ) > 0 AS item_in_stock
         FROM public.tenants t
         CROSS JOIN wanted w
         LEFT JOIN pharmacy_stock_items si
           ON si.pharmacy_tenant_id = t.id
          AND si.medication_code = w.medication_code
          AND si.medication_code_system = w.medication_code_system
          AND si.availability_status NOT IN ('not_stocked_anymore', 'discontinued')
         WHERE t.tenant_type = 'pharmacy'
           AND COALESCE(t.is_active, true) = true
           AND t.id != $1::uuid
           AND t.visit_lat IS NOT NULL
           AND t.visit_lng IS NOT NULL
         GROUP BY
           t.id,
           t.name,
           t.visit_address_line,
           t.visit_lat,
           t.visit_lng,
           w.medication_code,
           w.medication_code_system
       )
       SELECT
         pharmacy_tenant_id,
         pharmacy_name,
         address_summary,
         visit_lat,
         visit_lng,
         COUNT(*) FILTER (WHERE item_in_stock)::int AS available_item_count,
         COUNT(*)::int AS total_item_count
       FROM per_pharmacy_item
       GROUP BY
         pharmacy_tenant_id,
         pharmacy_name,
         address_summary,
         visit_lat,
         visit_lng`,
      params,
    );

    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        pharmacyTenantId: String(r.pharmacy_tenant_id),
        pharmacyName: String(r.pharmacy_name ?? "Pharmacy"),
        addressSummary: r.address_summary != null
          ? String(r.address_summary)
          : null,
        visitLat: Number(r.visit_lat),
        visitLng: Number(r.visit_lng),
        availableItemCount: Number(r.available_item_count),
        totalItemCount: Number(r.total_item_count),
      };
    });
  }

  async findPharmacyAnchor(
    pharmacyTenantId: string,
  ): Promise<{ lat: number; lng: number } | null> {
    const { rows } = await postgresService.query(
      `SELECT visit_lat, visit_lng
         FROM public.tenants
        WHERE id = $1::uuid
          AND tenant_type = 'pharmacy'
        LIMIT 1`,
      [pharmacyTenantId],
    );
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    if (row.visit_lat == null || row.visit_lng == null) return null;
    return {
      lat: Number(row.visit_lat),
      lng: Number(row.visit_lng),
    };
  }
}

export const nearbyPharmacyStockRepository = new NearbyPharmacyStockRepository();
