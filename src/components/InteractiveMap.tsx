import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ProviderCard } from '../types';

interface InteractiveMapProps {
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  providers: ProviderCard[];
  onSelectProvider?: (providerId: number) => void;
  onMapPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  centerLat,
  centerLng,
  radiusKm,
  providers,
  onSelectProvider,
  onMapPickLocation,
  heightClass = 'h-80',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    if (onMapPickLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onMapPickLocation(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      });
    }

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const lg = layerGroupRef.current;
    if (!map || !lg) return;

    lg.clearLayers();
    map.setView([centerLat, centerLng], radiusKm <= 5 ? 13 : radiusKm <= 15 ? 12 : 11);

    // Search radius circle
    L.circle([centerLat, centerLng], {
      radius: radiusKm * 1000,
      color: '#0D9488',
      fillColor: '#14B8A6',
      fillOpacity: 0.1,
      weight: 2,
    }).addTo(lg);

    // User selected center pin
    L.circleMarker([centerLat, centerLng], {
      radius: 8,
      color: '#0A192F',
      fillColor: '#0D9488',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup('<strong>Your Selected Area</strong>')
      .addTo(lg);

    // Provider markers (approximate area coordinates; private residential addresses never exposed)
    providers.forEach((p) => {
      const lat = p.location.latitude;
      const lng = p.location.longitude;
      if (lat == null || lng == null) return;

      const marker = L.circleMarker([lat, lng], {
        radius: 9,
        color: '#ffffff',
        fillColor: p.is_available_now ? '#0D9488' : '#0A192F',
        fillOpacity: 0.95,
        weight: 2,
      });

      const profLabel = p.professions.map((pr) => pr.display_name).slice(0, 2).join(', ');
      const popupHtml = `
        <div style="min-width:170px;font-family:sans-serif">
          <div style="font-weight:700;color:#0A192F;font-size:13px">${p.display_name}</div>
          <div style="font-size:11px;color:#0D9488;margin-top:2px">${profLabel}</div>
          <div style="font-size:11px;color:#475569;margin-top:4px">
            ★ ${p.avg_rating.toFixed(1)} (${p.total_reviews} reviews) • ${p.distance_km != null ? p.distance_km + ' km' : p.location.public_area_label}
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      if (onSelectProvider) {
        marker.on('click', () => onSelectProvider(p.id));
      }
      marker.addTo(lg);
    });
  }, [centerLat, centerLng, radiusKm, providers, onSelectProvider]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-sm bg-slate-100 dark:bg-slate-900">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      {onMapPickLocation && (
        <div className="px-3 py-1.5 text-[11px] font-medium bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-between">
          <span>Click anywhere on the map to set your search center</span>
          <span className="font-mono text-teal-600 dark:text-teal-400">
            {centerLat.toFixed(4)}, {centerLng.toFixed(4)} ({radiusKm} km)
          </span>
        </div>
      )}
    </div>
  );
};
