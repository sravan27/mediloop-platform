/**
 * Healthcare API Module - Providers, Appointments, Prescriptions
 * Uses PostgreSQL for all healthcare-related data
 */

import * as db from './db.ts';

// Healthcare Provider interface
export interface HealthcareProvider {
  id: string;
  type: 'doctor' | 'clinic' | 'hospital' | 'pharmacy' | 'laboratory';
  name: string;
  description?: string;
  specialties?: string[];
  email?: string;
  phone?: string;
  website?: string;
  address: string;
  city: string;
  postal_code?: string;
  country: string;
  coordinates?: { lat: number; lng: number };
  operating_hours?: any;
  accepts_telehealth: boolean;
  accepts_walk_ins: boolean;
  languages_spoken?: string[];
  insurance_accepted?: string[];
  rating: number;
  review_count: number;
  profile_image_url?: string;
  images?: string[];
  is_verified: boolean;
  is_accepting_patients: boolean;
  status: 'active' | 'inactive' | 'suspended';
  created_at: string;
  updated_at: string;
}

// Appointment interface
export interface Appointment {
  id: string;
  patient_id: string;
  provider_id: string;
  appointment_type: 'in_person' | 'telehealth' | 'phone';
  specialty?: string;
  reason: string;
  notes?: string;
  scheduled_at: string;
  duration_minutes: number;
  status: 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
  meeting_link?: string;
  meeting_id?: string;
  follow_up_required: boolean;
  follow_up_notes?: string;
  cancelled_at?: string;
  cancelled_by?: string;
  cancellation_reason?: string;
  created_at: string;
  updated_at: string;
}

// Prescription interface
export interface Prescription {
  id: string;
  patient_id: string;
  doctor_id: string;
  appointment_id?: string;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity?: number;
  refills_allowed: number;
  refills_remaining: number;
  instructions?: string;
  special_instructions?: string;
  status: 'active' | 'filled' | 'expired' | 'cancelled';
  pharmacy_id?: string;
  filled_at?: string;
  issued_at: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

// =====================================================
// HEALTHCARE PROVIDERS
// =====================================================

// Get all healthcare providers with filtering
export async function getProviders(filters: {
  type?: string;
  city?: string;
  specialty?: string;
  acceptsTelehealth?: boolean;
  search?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}) {
  try {
    let query = 'SELECT * FROM healthcare_providers WHERE status = $1';
    const params: any[] = ['active'];
    let paramCount = 1;

    if (filters.type) {
      paramCount++;
      query += ` AND type = $${paramCount}`;
      params.push(filters.type);
    }

    if (filters.city) {
      paramCount++;
      query += ` AND city ILIKE $${paramCount}`;
      params.push(`%${filters.city}%`);
    }

    if (filters.specialty) {
      paramCount++;
      query += ` AND $${paramCount} = ANY(specialties)`;
      params.push(filters.specialty);
    }

    if (filters.acceptsTelehealth !== undefined) {
      paramCount++;
      query += ` AND accepts_telehealth = $${paramCount}`;
      params.push(filters.acceptsTelehealth);
    }

    if (filters.search) {
      paramCount++;
      query += ` AND (name ILIKE $${paramCount} OR description ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    // Add sorting
    const sortBy = filters.sortBy || 'rating';
    const order = filters.order === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${sortBy} ${order}`;

    // Get total count
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
    const countResult = await db.getOne(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Add pagination
    if (filters.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    if (filters.offset) {
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(filters.offset);
    }

    const providers = await db.getAll(query, params);

    return {
      providers,
      pagination: {
        total,
        limit: filters.limit,
        offset: filters.offset || 0,
        hasMore: filters.limit && filters.offset ? filters.offset + filters.limit < total : false
      }
    };
  } catch (error) {
    console.error('Error fetching providers:', error);
    throw error;
  }
}

// Get provider by ID
export async function getProvider(providerId: string) {
  try {
    return await db.getOne('SELECT * FROM healthcare_providers WHERE id = $1 AND status = $2', [providerId, 'active']);
  } catch (error) {
    console.error('Error fetching provider:', error);
    throw error;
  }
}

// Create provider
export async function createProvider(providerData: Partial<HealthcareProvider>) {
  try {
    const providerId = `provider_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    const provider = await db.insertOne(`
      INSERT INTO healthcare_providers 
      (id, type, name, description, specialties, email, phone, website, address, city, 
       postal_code, country, coordinates, operating_hours, accepts_telehealth, 
       accepts_walk_ins, languages_spoken, insurance_accepted, profile_image_url, 
       images, is_verified, is_accepting_patients, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
      RETURNING *
    `, [
      providerId,
      providerData.type,
      providerData.name,
      providerData.description || null,
      JSON.stringify(providerData.specialties || []),
      providerData.email || null,
      providerData.phone || null,
      providerData.website || null,
      providerData.address,
      providerData.city,
      providerData.postal_code || null,
      providerData.country,
      providerData.coordinates ? JSON.stringify(providerData.coordinates) : null,
      providerData.operating_hours ? JSON.stringify(providerData.operating_hours) : null,
      providerData.accepts_telehealth || false,
      providerData.accepts_walk_ins || false,
      JSON.stringify(providerData.languages_spoken || []),
      JSON.stringify(providerData.insurance_accepted || []),
      providerData.profile_image_url || null,
      JSON.stringify(providerData.images || []),
      providerData.is_verified || false,
      providerData.is_accepting_patients !== undefined ? providerData.is_accepting_patients : true,
      providerData.status || 'active'
    ]);

    return provider;
  } catch (error) {
    console.error('Error creating provider:', error);
    throw error;
  }
}

// Get provider reviews
export async function getProviderReviews(providerId: string, limit?: number) {
  try {
    let query = 'SELECT * FROM provider_reviews WHERE provider_id = $1 AND status = $2 ORDER BY created_at DESC';
    const params: any[] = [providerId, 'approved'];

    if (limit) {
      query += ` LIMIT $3`;
      params.push(limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching provider reviews:', error);
    throw error;
  }
}

// Add provider review
export async function addProviderReview(
  providerId: string,
  userId: string,
  userName: string,
  rating: number,
  title?: string,
  comment?: string,
  visitDate?: string,
  verifiedVisit: boolean = false
) {
  try {
    const review = await db.insertOne(`
      INSERT INTO provider_reviews 
      (provider_id, user_id, user_name, rating, title, comment, visit_date, verified_visit, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [providerId, userId, userName, rating, title || null, comment || '', visitDate || null, verifiedVisit, 'pending']);

    // Update provider rating and review count
    await db.query(`
      UPDATE healthcare_providers 
      SET rating = (
        SELECT AVG(rating)::numeric(3,2) 
        FROM provider_reviews 
        WHERE provider_id = $1 AND status = 'approved'
      ),
      review_count = (
        SELECT COUNT(*) 
        FROM provider_reviews 
        WHERE provider_id = $1 AND status = 'approved'
      )
      WHERE id = $1
    `, [providerId]);

    return review;
  } catch (error) {
    console.error('Error adding provider review:', error);
    throw error;
  }
}

// =====================================================
// APPOINTMENTS
// =====================================================

// Get appointments for patient
export async function getPatientAppointments(
  patientId: string,
  filters?: {
    status?: string;
    upcoming?: boolean;
    past?: boolean;
    limit?: number;
  }
) {
  try {
    let query = 'SELECT * FROM appointments WHERE patient_id = $1';
    const params: any[] = [patientId];
    let paramCount = 1;

    if (filters?.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    }

    if (filters?.upcoming) {
      paramCount++;
      query += ` AND scheduled_at > NOW() AND status IN ('scheduled', 'confirmed')`;
    }

    if (filters?.past) {
      paramCount++;
      query += ` AND scheduled_at < NOW()`;
    }

    query += ' ORDER BY scheduled_at DESC';

    if (filters?.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching patient appointments:', error);
    throw error;
  }
}

// Get appointments for provider
export async function getProviderAppointments(
  providerId: string,
  filters?: {
    date?: string;
    status?: string;
    limit?: number;
  }
) {
  try {
    let query = 'SELECT * FROM appointments WHERE provider_id = $1';
    const params: any[] = [providerId];
    let paramCount = 1;

    if (filters?.date) {
      paramCount++;
      query += ` AND DATE(scheduled_at) = $${paramCount}`;
      params.push(filters.date);
    }

    if (filters?.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    }

    query += ' ORDER BY scheduled_at ASC';

    if (filters?.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching provider appointments:', error);
    throw error;
  }
}

// Create appointment
export async function createAppointment(appointmentData: Partial<Appointment>) {
  try {
    const appointmentId = `appt_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    const appointment = await db.insertOne(`
      INSERT INTO appointments 
      (id, patient_id, provider_id, appointment_type, specialty, reason, notes, 
       scheduled_at, duration_minutes, status, meeting_link, meeting_id, follow_up_required)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `, [
      appointmentId,
      appointmentData.patient_id,
      appointmentData.provider_id,
      appointmentData.appointment_type,
      appointmentData.specialty || null,
      appointmentData.reason,
      appointmentData.notes || null,
      appointmentData.scheduled_at,
      appointmentData.duration_minutes || 30,
      appointmentData.status || 'scheduled',
      appointmentData.meeting_link || null,
      appointmentData.meeting_id || null,
      appointmentData.follow_up_required || false
    ]);

    return appointment;
  } catch (error) {
    console.error('Error creating appointment:', error);
    throw error;
  }
}

// Update appointment
export async function updateAppointment(appointmentId: string, updates: Partial<Appointment>) {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = [
      'status', 'notes', 'follow_up_required', 'follow_up_notes',
      'cancelled_at', 'cancelled_by', 'cancellation_reason', 'meeting_link'
    ];

    for (const field of allowedFields) {
      if (updates[field as keyof Appointment] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        values.push(updates[field as keyof Appointment]);
        paramCount++;
      }
    }

    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(appointmentId);
    return await db.updateOne(`
      UPDATE appointments 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);
  } catch (error) {
    console.error('Error updating appointment:', error);
    throw error;
  }
}

// Cancel appointment
export async function cancelAppointment(
  appointmentId: string,
  cancelledBy: string,
  cancellationReason?: string
) {
  try {
    return await db.updateOne(`
      UPDATE appointments 
      SET status = 'cancelled',
          cancelled_at = NOW(),
          cancelled_by = $2,
          cancellation_reason = $3
      WHERE id = $1
      RETURNING *
    `, [appointmentId, cancelledBy, cancellationReason || null]);
  } catch (error) {
    console.error('Error cancelling appointment:', error);
    throw error;
  }
}

// =====================================================
// PRESCRIPTIONS
// =====================================================

// Get prescriptions for patient
export async function getPatientPrescriptions(
  patientId: string,
  filters?: {
    status?: string;
    active?: boolean;
    limit?: number;
  }
) {
  try {
    let query = 'SELECT * FROM prescriptions WHERE patient_id = $1';
    const params: any[] = [patientId];
    let paramCount = 1;

    if (filters?.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    }

    if (filters?.active) {
      query += ` AND status = 'active' AND (expires_at IS NULL OR expires_at > NOW())`;
    }

    query += ' ORDER BY issued_at DESC';

    if (filters?.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching patient prescriptions:', error);
    throw error;
  }
}

// Create prescription
export async function createPrescription(prescriptionData: Partial<Prescription>) {
  try {
    const prescriptionId = `rx_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    const prescription = await db.insertOne(`
      INSERT INTO prescriptions 
      (id, patient_id, doctor_id, appointment_id, medication_name, dosage, frequency, 
       duration, quantity, refills_allowed, refills_remaining, instructions, 
       special_instructions, status, pharmacy_id, issued_at, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *
    `, [
      prescriptionId,
      prescriptionData.patient_id,
      prescriptionData.doctor_id,
      prescriptionData.appointment_id || null,
      prescriptionData.medication_name,
      prescriptionData.dosage,
      prescriptionData.frequency,
      prescriptionData.duration,
      prescriptionData.quantity || null,
      prescriptionData.refills_allowed || 0,
      prescriptionData.refills_allowed || 0, // refills_remaining starts same as allowed
      prescriptionData.instructions || null,
      prescriptionData.special_instructions || null,
      prescriptionData.status || 'active',
      prescriptionData.pharmacy_id || null,
      prescriptionData.issued_at || new Date().toISOString(),
      prescriptionData.expires_at || null
    ]);

    return prescription;
  } catch (error) {
    console.error('Error creating prescription:', error);
    throw error;
  }
}

// Fill prescription (mark as filled and decrement refills)
export async function fillPrescription(prescriptionId: string, pharmacyId?: string) {
  try {
    return await db.updateOne(`
      UPDATE prescriptions 
      SET status = 'filled',
          filled_at = NOW(),
          refills_remaining = GREATEST(0, refills_remaining - 1),
          pharmacy_id = COALESCE($2, pharmacy_id)
      WHERE id = $1
      RETURNING *
    `, [prescriptionId, pharmacyId || null]);
  } catch (error) {
    console.error('Error filling prescription:', error);
    throw error;
  }
}

// Update prescription status
export async function updatePrescriptionStatus(
  prescriptionId: string,
  status: 'active' | 'filled' | 'expired' | 'cancelled'
) {
  try {
    return await db.updateOne(`
      UPDATE prescriptions 
      SET status = $2
      WHERE id = $1
      RETURNING *
    `, [prescriptionId, status]);
  } catch (error) {
    console.error('Error updating prescription status:', error);
    throw error;
  }
}
