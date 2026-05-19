
import { LocalCache } from './cache';
import { calculateDistance } from './utils/distance';
import type { OverpassResult, Pharmacy, Doctor } from './types/overpass.types';

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;
const BACKUP_API_URL = 'https://overpass.kumi.systems/api/interpreter';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchFromOverpass(query: string): Promise<OverpassResult> {
  let retries = MAX_RETRIES;
  let lastError;
  
  while (retries > 0) {
    try {
      const primaryResponse = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: query,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        }
      });

      if (!primaryResponse.ok) {
        throw new Error('Primary API failed');
      }

      return await primaryResponse.json();
    } catch (primaryError) {
      console.error(`Primary API error (${retries} retries left):`, primaryError);
      
      try {
        const backupResponse = await fetch(BACKUP_API_URL, {
          method: 'POST',
          body: query,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          }
        });

        if (!backupResponse.ok) {
          throw new Error('Backup API failed');
        }

        return await backupResponse.json();
      } catch (backupError) {
        lastError = backupError;
        retries--;
        if (retries > 0) {
          await delay(RETRY_DELAY);
        }
      }
    }
  }

  throw lastError;
}

export const searchPharmacies = async (lat: number, lon: number, radius: number = 5000): Promise<Pharmacy[]> => {
  const cacheKey = `pharmacies-${lat}-${lon}-${radius}`;
  const cached = LocalCache.get<Pharmacy[]>(cacheKey);
  if (cached) return cached;

  const query = `
    [out:json][timeout:25];
    area["ISO3166-1"="LU"][admin_level=2]->.luxembourg;
    (
      node["amenity"="pharmacy"](area.luxembourg);
      way["amenity"="pharmacy"](area.luxembourg);
      relation["amenity"="pharmacy"](area.luxembourg);
    );
    out body;
    >;
    out skel qt;
  `;

  try {
    const data = await fetchFromOverpass(query);
    
    if (!data || !Array.isArray(data.elements)) {
      console.error('Invalid Overpass API response structure for pharmacies:', data);
      return [];
    }
    
    const results = data.elements
      .filter(element => element && typeof element === 'object' && 'id' in element)
      .map(element => {
        const lat = typeof element.lat === 'number' ? element.lat : null;
        const lon = typeof element.lon === 'number' ? element.lon : null;
        const tags = element.tags || {};
        
        const pharmacy = {
          id: String(element.id || ''),
          name: tags?.name || 'Unnamed Pharmacy',
          address: [
            tags?.['addr:housenumber'],
            tags?.['addr:street'],
            tags?.['addr:city'],
            tags?.['addr:postcode']
          ].filter(Boolean).join(', ') || 'Address not available',
          distance: lat && lon ? calculateDistance(lat, lon, element.lat, element.lon) : 'Unknown',
          hours: tags?.opening_hours || 'Hours not available',
          phone: tags?.['contact:phone'] || '',
          email: tags?.['contact:email'] || tags?.email || '',
          source: "overpass" as const,
          coordinates: {
            lat: lat,
            lon: lon
          }
        };

        return pharmacy;
      })
      .filter(pharmacy => pharmacy.coordinates.lat !== null && pharmacy.coordinates.lon !== null);

    LocalCache.set(cacheKey, results);
    return results;
  } catch (error) {
    console.error('Failed to fetch pharmacies:', error);
    return [];
  }
};

// Note: previous versions of this file had `storePharmacyMetadata` and
// `storeDoctorMetadata` helpers that wrote OSM-derived rows back to Supabase.
// They were removed for two reasons:
//   1. Supabase is no longer the system of record (Mediloop is on Neon now);
//      the helpers caused console floods of net::ERR_NAME_NOT_RESOLVED.
//   2. `storeDoctorMetadata` was always broken: it wrote OSM string ids
//      (e.g. "12345") into a column FK'd to `auth.users(id)` (UUID), so every
//      upsert silently violated the FK. There is no useful Neon equivalent.
// Hours and addresses for OSM-discovered doctors/pharmacies are already
// returned in the same response and rendered directly by the UI, and Overpass
// responses are deduplicated for 5 min via `LocalCache`, so no server-side
// cache is needed.

export const searchDoctors = async (
  lat: number | null, 
  lon: number | null, 
  radius: number = 5000,
  countryCode: string = 'LU'
): Promise<Doctor[]> => {
  console.log(`searchDoctors called with lat: ${lat}, lon: ${lon}, radius: ${radius}, country: ${countryCode}`);
  
  const cacheKey = lat && lon 
    ? `doctors-${countryCode}-${lat}-${lon}-${radius}` 
    : `doctors-country-${countryCode}`;
    
  const cached = LocalCache.get<Doctor[]>(cacheKey);
  if (cached) {
    console.log(`Returning cached doctors results, count: ${cached.length}`);
    return cached;
  }

  let query;
  
  const doctorSelectors = (aroundOrArea: string) => `
        node["healthcare"="doctor"]${aroundOrArea};
        way["healthcare"="doctor"]${aroundOrArea};
        relation["healthcare"="doctor"]${aroundOrArea};
        node["amenity"="doctors"]${aroundOrArea};
        way["amenity"="doctors"]${aroundOrArea};
        relation["amenity"="doctors"]${aroundOrArea};
        node["healthcare"="clinic"]${aroundOrArea};
        way["healthcare"="clinic"]${aroundOrArea};
        relation["healthcare"="clinic"]${aroundOrArea};
        node["amenity"="clinic"]${aroundOrArea};
        way["amenity"="clinic"]${aroundOrArea};
        relation["amenity"="clinic"]${aroundOrArea};
        node["amenity"="hospital"]${aroundOrArea};
        way["amenity"="hospital"]${aroundOrArea};
        relation["amenity"="hospital"]${aroundOrArea};
        node["healthcare"="centre"]${aroundOrArea};
        way["healthcare"="centre"]${aroundOrArea};
        relation["healthcare"="centre"]${aroundOrArea};
        node["healthcare"~"physician|general_practitioner|specialist"]${aroundOrArea};
        way["healthcare"~"physician|general_practitioner|specialist"]${aroundOrArea};
        relation["healthcare"~"physician|general_practitioner|specialist"]${aroundOrArea};
  `;

  if (lat && lon) {
    query = `
      [out:json][timeout:90];
      (
        ${doctorSelectors(`(around:${radius},${lat},${lon})`)}
      );
      out tags center;
    `;
  } else {
    query = `
      [out:json][timeout:90];
      area["ISO3166-1"="${countryCode}"][admin_level=2]->.country;
      (
        ${doctorSelectors(`(area.country)`)}
      );
      out tags center;
    `;
  }

  console.log('Executing Overpass query for doctors...');

  try {
    const data = await fetchFromOverpass(query);
    
    if (!data || !Array.isArray(data.elements)) {
      console.error('Invalid Overpass API response structure for doctors:', data);
      return [];
    }
    
    console.log(`Found ${data.elements.length} raw elements from Overpass API`);
    
    const doctorMap = new Map();
    
    data.elements
      .filter(element => element && typeof element === 'object' && 'id' in element)
      .forEach(element => {
        if (doctorMap.has(String(element.id))) return;
        
        const elementLat =
          typeof element.lat === 'number'
            ? element.lat
            : typeof element.center?.lat === 'number'
              ? element.center.lat
              : null;
        const elementLon =
          typeof element.lon === 'number'
            ? element.lon
            : typeof element.center?.lon === 'number'
              ? element.center.lon
              : null;
        const tags = element.tags || {};
        
        const isMedicalFacility = 
          tags["healthcare"] === "doctor" || 
          tags["amenity"] === "doctors" ||
          tags["healthcare"] === "clinic" ||
          tags["amenity"] === "clinic" ||
          tags["amenity"] === "hospital" ||
          tags["healthcare"] === "centre" ||
          /physician|general_practitioner|specialist/.test(tags["healthcare"] || "");
          
        if (isMedicalFacility && (elementLat !== null && elementLon !== null)) {
          const address = [
            tags['addr:housenumber'],
            tags['addr:street'],
            tags['addr:city'],
            tags['addr:postcode']
          ].filter(Boolean).join(', ') || 'Address not available';
          
          let distance = undefined;
          if (lat !== null && lon !== null) {
            distance = calculateDistance(lat, lon, elementLat, elementLon);
            if (typeof distance === 'number') {
              distance = parseFloat(distance.toFixed(1));
            }
          }
          
          const doctorId = String(element.id || '');
          const hours = tags?.opening_hours || '';
          const city = tags?.['addr:city'] || '';
          
          const doctor = {
            id: doctorId,
            full_name: tags?.name || tags?.operator || 'Medical Facility',
            name: tags?.name || tags?.operator || 'Medical Facility',
            address,
            city,
            license_number: tags?.['healthcare:speciality'] || 'General Practice',
            phone: tags?.['contact:phone'] || tags?.phone || '',
            email: tags?.['contact:email'] || tags?.email || '',
            hours,
            coordinates: {
              lat: elementLat,
              lon: elementLon
            },
            distance,
            source: 'overpass' as const
          };
          
          doctorMap.set(String(element.id), doctor);
        }
      });

    const results = Array.from(doctorMap.values());
    console.log(`Processed ${results.length} unique doctors/medical facilities`);
    
    LocalCache.set(cacheKey, results, 300);
    return results;
  } catch (error) {
    console.error('Failed to fetch doctors:', error);
    return [];
  }
};
