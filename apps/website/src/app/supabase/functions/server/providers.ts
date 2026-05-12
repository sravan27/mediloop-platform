/**
 * Healthcare Provider Management Module
 * Uses PostgreSQL for provider data
 */

import * as db from './db.ts';

export interface Provider {
  id: string;
  type: "doctor" | "pharmacy" | "clinic" | "hospital" | "laboratory";
  name: string;
  specialty?: string;
  phone?: string;
  email?: string;
  website?: string;
  address: string;
  city: string;
  postcode?: string;
  lat?: number;
  lon?: number;
  verified: boolean;
  isTenant: boolean;
  openingHours?: string;
  openSaturday?: boolean;
  isOnDuty?: boolean;
  lastUpdated?: string;
  description?: string;
  specialties?: string[];
  accepts_telehealth?: boolean;
  accepts_walk_ins?: boolean;
  languages_spoken?: string[];
  insurance_accepted?: string[];
  rating?: number;
  review_count?: number;
  profile_image_url?: string;
  is_accepting_patients?: boolean;
  status?: string;
}

export interface SearchParams {
  type?: "doctor" | "pharmacy" | "clinic" | "hospital" | "laboratory";
  location?: string;
  city?: string;
  name?: string;
  specialty?: string;
  radius?: number;
  openSaturday?: boolean;
  isOnDuty?: boolean;
  acceptsTelehealth?: boolean;
  lat?: number;
  lon?: number;
  limit?: number;
  offset?: number;
}

// Search providers with filters
export async function searchProviders(params: SearchParams): Promise<Provider[]> {
  try {
    let query = 'SELECT * FROM healthcare_providers WHERE status = $1';
    const values: any[] = ['active'];
    let paramCount = 1;

    if (params.type) {
      paramCount++;
      query += ` AND type = $${paramCount}`;
      values.push(params.type);
    }

    if (params.city) {
      paramCount++;
      query += ` AND city ILIKE $${paramCount}`;
      values.push(`%${params.city}%`);
    }

    if (params.name) {
      paramCount++;
      query += ` AND name ILIKE $${paramCount}`;
      values.push(`%${params.name}%`);
    }

    if (params.specialty) {
      paramCount++;
      query += ` AND $${paramCount} = ANY(specialties)`;
      values.push(params.specialty);
    }

    if (params.acceptsTelehealth !== undefined) {
      paramCount++;
      query += ` AND accepts_telehealth = $${paramCount}`;
      values.push(params.acceptsTelehealth);
    }

    query += ' ORDER BY rating DESC, review_count DESC';

    if (params.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      values.push(params.limit);
    }

    if (params.offset) {
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      values.push(params.offset);
    }

    const providers = await db.getAll(query, values);

    return providers.map((p: any) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      specialty: p.specialties?.[0],
      phone: p.phone,
      email: p.email,
      website: p.website,
      address: p.address,
      city: p.city,
      postcode: p.postal_code,
      lat: p.coordinates?.lat,
      lon: p.coordinates?.lng,
      verified: p.is_verified,
      isTenant: p.is_verified,
      openingHours: JSON.stringify(p.operating_hours),
      openSaturday: p.operating_hours?.saturday ? true : false,
      isOnDuty: false,
      lastUpdated: p.updated_at,
      description: p.description,
      specialties: p.specialties,
      accepts_telehealth: p.accepts_telehealth,
      accepts_walk_ins: p.accepts_walk_ins,
      languages_spoken: p.languages_spoken,
      insurance_accepted: p.insurance_accepted,
      rating: p.rating,
      review_count: p.review_count,
      profile_image_url: p.profile_image_url,
      is_accepting_patients: p.is_accepting_patients,
      status: p.status
    }));
  } catch (error) {
    console.error('Error searching providers:', error);
    throw error;
  }
}

// Get provider by ID
export async function getProviderById(providerId: string): Promise<Provider | null> {
  try {
    const provider = await db.getOne(
      'SELECT * FROM healthcare_providers WHERE id = $1 AND status = $2',
      [providerId, 'active']
    );

    if (!provider) {
      return null;
    }

    return {
      id: provider.id,
      type: provider.type,
      name: provider.name,
      specialty: provider.specialties?.[0],
      phone: provider.phone,
      email: provider.email,
      website: provider.website,
      address: provider.address,
      city: provider.city,
      postcode: provider.postal_code,
      lat: provider.coordinates?.lat,
      lon: provider.coordinates?.lng,
      verified: provider.is_verified,
      isTenant: provider.is_verified,
      openingHours: JSON.stringify(provider.operating_hours),
      openSaturday: provider.operating_hours?.saturday ? true : false,
      isOnDuty: false,
      lastUpdated: provider.updated_at,
      description: provider.description,
      specialties: provider.specialties,
      accepts_telehealth: provider.accepts_telehealth,
      accepts_walk_ins: provider.accepts_walk_ins,
      languages_spoken: provider.languages_spoken,
      insurance_accepted: provider.insurance_accepted,
      rating: provider.rating,
      review_count: provider.review_count,
      profile_image_url: provider.profile_image_url,
      is_accepting_patients: provider.is_accepting_patients,
      status: provider.status
    };
  } catch (error) {
    console.error('Error fetching provider by ID:', error);
    throw error;
  }
}

// Get providers by city
export async function getProvidersByCity(
  city: string,
  type?: "doctor" | "pharmacy" | "clinic" | "hospital"
): Promise<Provider[]> {
  try {
    let query = 'SELECT * FROM healthcare_providers WHERE city ILIKE $1 AND status = $2';
    const values: any[] = [`%${city}%`, 'active'];

    if (type) {
      query += ' AND type = $3';
      values.push(type);
    }

    query += ' ORDER BY rating DESC LIMIT 50';

    const providers = await db.getAll(query, values);

    return providers.map((p: any) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      specialty: p.specialties?.[0],
      phone: p.phone,
      email: p.email,
      website: p.website,
      address: p.address,
      city: p.city,
      postcode: p.postal_code,
      lat: p.coordinates?.lat,
      lon: p.coordinates?.lng,
      verified: p.is_verified,
      isTenant: p.is_verified,
      openingHours: JSON.stringify(p.operating_hours),
      openSaturday: p.operating_hours?.saturday ? true : false,
      isOnDuty: false,
      lastUpdated: p.updated_at,
      description: p.description,
      specialties: p.specialties,
      accepts_telehealth: p.accepts_telehealth,
      accepts_walk_ins: p.accepts_walk_ins,
      languages_spoken: p.languages_spoken,
      insurance_accepted: p.insurance_accepted,
      rating: p.rating,
      review_count: p.review_count,
      profile_image_url: p.profile_image_url,
      is_accepting_patients: p.is_accepting_patients,
      status: p.status
    }));
  } catch (error) {
    console.error('Error fetching providers by city:', error);
    throw error;
  }
}

// Get nearby providers (if coordinates are provided)
export async function getNearbyProviders(
  lat: number,
  lon: number,
  radius: number = 10,
  type?: "doctor" | "pharmacy" | "clinic" | "hospital"
): Promise<Provider[]> {
  try {
    // For now, just return all providers in the area
    // In production, you'd use PostGIS for actual distance calculations
    let query = 'SELECT * FROM healthcare_providers WHERE status = $1';
    const values: any[] = ['active'];

    if (type) {
      query += ' AND type = $2';
      values.push(type);
    }

    query += ' ORDER BY rating DESC LIMIT 50';

    const providers = await db.getAll(query, values);

    return providers.map((p: any) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      specialty: p.specialties?.[0],
      phone: p.phone,
      email: p.email,
      website: p.website,
      address: p.address,
      city: p.city,
      postcode: p.postal_code,
      lat: p.coordinates?.lat,
      lon: p.coordinates?.lng,
      verified: p.is_verified,
      isTenant: p.is_verified,
      openingHours: JSON.stringify(p.operating_hours),
      openSaturday: p.operating_hours?.saturday ? true : false,
      isOnDuty: false,
      lastUpdated: p.updated_at,
      description: p.description,
      specialties: p.specialties,
      accepts_telehealth: p.accepts_telehealth,
      accepts_walk_ins: p.accepts_walk_ins,
      languages_spoken: p.languages_spoken,
      insurance_accepted: p.insurance_accepted,
      rating: p.rating,
      review_count: p.review_count,
      profile_image_url: p.profile_image_url,
      is_accepting_patients: p.is_accepting_patients,
      status: p.status
    }));
  } catch (error) {
    console.error('Error fetching nearby providers:', error);
    throw error;
  }
}

// Create provider
export async function createProvider(providerData: Partial<Provider>): Promise<Provider> {
  try {
    const providerId = `provider_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    const provider = await db.insertOne(`
      INSERT INTO healthcare_providers 
      (id, type, name, description, specialties, email, phone, website, address, city, 
       postal_code, country, coordinates, operating_hours, accepts_telehealth, 
       accepts_walk_ins, languages_spoken, insurance_accepted, profile_image_url, 
       is_verified, is_accepting_patients, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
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
      providerData.postcode || null,
      'Luxembourg', // Default country
      providerData.lat && providerData.lon ? JSON.stringify({ lat: providerData.lat, lng: providerData.lon }) : null,
      null, // operating_hours
      providerData.accepts_telehealth || false,
      providerData.accepts_walk_ins || false,
      JSON.stringify(providerData.languages_spoken || []),
      JSON.stringify(providerData.insurance_accepted || []),
      providerData.profile_image_url || null,
      providerData.verified || false,
      providerData.is_accepting_patients !== undefined ? providerData.is_accepting_patients : true,
      'active'
    ]);

    return {
      id: provider.id,
      type: provider.type,
      name: provider.name,
      specialty: provider.specialties?.[0],
      phone: provider.phone,
      email: provider.email,
      website: provider.website,
      address: provider.address,
      city: provider.city,
      postcode: provider.postal_code,
      lat: provider.coordinates?.lat,
      lon: provider.coordinates?.lng,
      verified: provider.is_verified,
      isTenant: provider.is_verified,
      openingHours: JSON.stringify(provider.operating_hours),
      description: provider.description,
      specialties: provider.specialties,
      accepts_telehealth: provider.accepts_telehealth,
      accepts_walk_ins: provider.accepts_walk_ins,
      languages_spoken: provider.languages_spoken,
      insurance_accepted: provider.insurance_accepted,
      rating: provider.rating,
      review_count: provider.review_count,
      profile_image_url: provider.profile_image_url,
      is_accepting_patients: provider.is_accepting_patients,
      status: provider.status
    };
  } catch (error) {
    console.error('Error creating provider:', error);
    throw error;
  }
}
