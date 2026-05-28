
import { useState, useEffect, useCallback } from 'react';
import InteractiveMapComponent from './InteractiveMapComponent';

interface PharmacyFinderMapProps {
  pharmacies: any[];
  userLocation: { lat: number; lon: number } | null;
  useLocationFilter: boolean;
}

export function PharmacyFinderMap({ 
  pharmacies, 
  userLocation, 
  useLocationFilter 
}: PharmacyFinderMapProps) {
  const [filteredPharmacies, setFilteredPharmacies] = useState<any[]>([]);
  
  // Initialize with all pharmacies
  useEffect(() => {
    console.log('PharmacyFinderMap: Setting filtered pharmacies', pharmacies.length);
    setFilteredPharmacies(pharmacies);
  }, [pharmacies]);
  
  // Handle pharmacies filtered by the map
  const handlePharmaciesInShape = useCallback((inShapePharmacies: any[]) => {
    console.log(`Map filtered ${inShapePharmacies.length} pharmacies`);
    // Update filtered pharmacies
    setFilteredPharmacies(inShapePharmacies);
  }, []);
  
  const mapCenter = (() => {
    if (userLocation) return userLocation;
    const p = pharmacies.find(
      (x) => x.coordinates?.lat != null && x.coordinates?.lon != null,
    );
    if (p?.coordinates) {
      const lat = Number(p.coordinates.lat);
      const lon = Number(p.coordinates.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
    }
    return { lat: 49.8153, lon: 6.1296 };
  })();

  return (
    <div className="w-full h-full">
      <InteractiveMapComponent
        pharmacies={pharmacies}
        userLocation={mapCenter}
        showUserLocation={Boolean(useLocationFilter && userLocation)}
        onPharmaciesInShape={handlePharmaciesInShape}
      />
    </div>
  );
}
