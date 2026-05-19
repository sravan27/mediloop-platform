
export interface OverpassResult {
  elements: Array<{
    id: number;
    lat: number;
    lon: number;
    tags: {
      name?: string;
      'addr:street'?: string;
      'addr:housenumber'?: string;
      'addr:postcode'?: string;
      'addr:city'?: string;
      'contact:phone'?: string;
      'contact:email'?: string;
      email?: string;
      opening_hours?: string;
      'healthcare'?: string;
      'healthcare:speciality'?: string;
      operator?: string;
      phone?: string;
    };
  }>;
}

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  coordinates: Coordinates;
}

export interface Pharmacy extends Location {
  distance: string | number;
  hours: string;
  phone?: string;
  email?: string;
  source?: "database" | "overpass";
  /** Mediloop pharmacy tenant id when source === database */
  tenantId?: string;
  city?: string;
  postal_code?: string;
}

export interface Doctor {
  id: string;
  full_name: string;
  city?: string;
  license_number?: string;
  address?: string;
  phone?: string;
  email?: string;
  hours?: string;
  distance?: number | string;
  source?: 'database' | 'overpass';
  coordinates?: {
    lat: number;
    lon: number;
  } | null;
}
