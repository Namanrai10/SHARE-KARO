import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const cityCenter = {
  Delhi: [28.6139, 77.209], 'New Delhi': [28.6139, 77.209], Mumbai: [19.076, 72.8777],
  Bengaluru: [12.9716, 77.5946], Bangalore: [12.9716, 77.5946], Chennai: [13.0827, 80.2707],
  Kolkata: [22.5726, 88.3639], Hyderabad: [17.385, 78.4867], Pune: [18.5204, 73.8567],
  Jaipur: [26.9124, 75.7873], Ahmedabad: [23.0225, 72.5714], Lucknow: [26.8467, 80.9462],
  Bhopal: [23.2599, 77.4126], Indore: [22.7196, 75.8577], Guwahati: [26.1445, 91.7362],
  'New York': [40.7128, -74.006],
};

export default function MapPreview({ lat, lng, city, label }) {
  const center = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
    ? [Number(lat), Number(lng)] : cityCenter[city] || [20.5937, 78.9629];
  return <div className="map-preview">
    <MapContainer center={center} zoom={Number.isFinite(Number(lat)) ? 14 : cityCenter[city] ? 11 : 4} scrollWheelZoom={false}>
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {(Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) && <CircleMarker center={center} radius={10} pathOptions={{ color: '#ff7a1a', fillColor: '#ff7a1a', fillOpacity: 0.8 }}><Tooltip>{label}</Tooltip></CircleMarker>}
    </MapContainer>
  </div>;
}
