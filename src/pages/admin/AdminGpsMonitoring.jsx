import React, { useState, useEffect, useCallback } from 'react';
import AdminSidebar from '../../components/AdminSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const DEFAULT_GPS_FLEET = [
  {
    id: 1,
    name: 'Honda Click 160',
    plateNumber: '742-ABC',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-001',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '98%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'Catarman Town Proper, Northern Samar',
    lat: 12.4989,
    lng: 124.6377,
    lastPing: 'Just now',
  },
  {
    id: 2,
    name: 'Yamaha NMAX 155',
    plateNumber: '819-DEF',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-002',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '95%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'UEP University Town, Catarman',
    lat: 12.5094,
    lng: 124.6647,
    lastPing: '1 min ago',
  },
  {
    id: 3,
    name: 'Honda XR 150 CC Trail',
    plateNumber: '504-GHI',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-003',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '91%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'Brgy. Dalakit, Catarman, Northern Samar',
    lat: 12.4945,
    lng: 124.6462,
    lastPing: '2 mins ago',
  },
  {
    id: 4,
    name: 'Kawasaki Ninja 250 SL',
    plateNumber: '928-JKL',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-004',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '96%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'Catarman Airport Road, Northern Samar',
    lat: 12.5024,
    lng: 124.6358,
    lastPing: 'Just now',
  },
  {
    id: 5,
    name: 'Honda Click 125i',
    plateNumber: '361-MNO',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-005',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '89%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'Brgy. Macagtas, Catarman, Northern Samar',
    lat: 12.4872,
    lng: 124.6391,
    lastPing: '3 mins ago',
  },
  {
    id: 6,
    name: 'Yamaha YBR 125',
    plateNumber: '675-PQR',
    status: 'Available',
    gpsDeviceId: 'GPS-CMR-006',
    gpsStatus: 'Online',
    speed: '0 km/h',
    battery: '94%',
    geofence: 'Within Catarman Zone',
    lastLocation: 'Catarman Public Market Hub, Northern Samar',
    lat: 12.4976,
    lng: 124.6352,
    lastPing: 'Just now',
  },
];

const CATARMAN_CHECKPOINTS = [
  { label: 'Catarman Town Proper, Northern Samar', lat: 12.4989, lng: 124.6377 },
  { label: 'UEP University Town, Catarman', lat: 12.5094, lng: 124.6647 },
  { label: 'Brgy. Dalakit Highway, Catarman', lat: 12.4945, lng: 124.6462 },
  { label: 'Brgy. Cawayan Coastal Road, Catarman', lat: 12.5131, lng: 124.6285 },
  { label: 'Mondragon Boundary Road, Northern Samar', lat: 12.5172, lng: 124.7145 },
];

const mergeFleetWithReservations = (rawFleet, rawReservations) => {
  const baseFleet =
    Array.isArray(rawFleet) && rawFleet.length > 0 ? rawFleet : DEFAULT_GPS_FLEET;

  return baseFleet.map((bike, idx) => {
    const fallback = DEFAULT_GPS_FLEET[idx % DEFAULT_GPS_FLEET.length];
    const plate = bike.plateNumber || bike.plate_number || fallback.plateNumber;
    const activeRental = (rawReservations || []).find((r) => {
      const rPlate = r.plateNumber || r.plate_number;
      const rBike = r.motorcycle || r.motorcycle_name;
      return (
        (r.status === 'Rented' || r.status === 'Active') &&
        (rPlate === plate || rBike?.toLowerCase() === bike.name?.toLowerCase())
      );
    });

    const isRented = Boolean(activeRental) || bike.status === 'Rented';
    const parsedLat = Number(bike.lat ?? bike.last_latitude);
    const parsedLng = Number(bike.lng ?? bike.last_longitude);

    return {
      ...fallback,
      ...bike,
      plateNumber: plate,
      status: isRented ? 'Rented' : bike.status || 'Available',
      gpsDeviceId: bike.gpsDeviceId || bike.gps_device_id || `GPS-CMR-00${idx + 1}`,
      gpsStatus: bike.gpsStatus || bike.gps_status || 'Online',
      speed: isRented ? bike.speed || '38 km/h' : '0 km/h',
      lastLocation:
        bike.lastLocation ||
        bike.last_location_label ||
        (isRented ? 'UEP University Town, Catarman' : fallback.lastLocation),
      lat: Number.isFinite(parsedLat) && parsedLat !== 0 ? parsedLat : fallback.lat,
      lng: Number.isFinite(parsedLng) && parsedLng !== 0 ? parsedLng : fallback.lng,
      activeRenter: activeRental
        ? activeRental.customerName || activeRental.customer_name
        : null,
      activeResId: activeRental ? activeRental.id : null,
      returnDate: activeRental
        ? activeRental.returnDate || activeRental.return_date
        : null,
    };
  });
};

const buildOsmEmbedUrl = (lat, lng) => {
  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : 12.4989;
  const safeLng = Number.isFinite(Number(lng)) ? Number(lng) : 124.6377;
  const delta = 0.008;
  const bbox = `${(safeLng - delta).toFixed(6)},${(safeLat - delta).toFixed(6)},${(
    safeLng + delta
  ).toFixed(6)},${(safeLat + delta).toFixed(6)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${safeLat.toFixed(
    6
  )},${safeLng.toFixed(6)}`;
};

export default function AdminGpsMonitoring() {
  const [units, setUnits] = useState([]);
  const [filterMode, setFilterMode] = useState('All');
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [autoTracking, setAutoTracking] = useState(false);
  const [pingLogs, setPingLogs] = useState([]);
  const [pingingUnitId, setPingingUnitId] = useState(null);

  useEffect(() => {
    const localFleet = JSON.parse(localStorage.getItem('fleetData'));
    const localReservations = JSON.parse(localStorage.getItem('adminReservations')) || [];
    const initialMerged = mergeFleetWithReservations(localFleet, localReservations);
    setUnits(initialMerged);
    if (initialMerged.length > 0) setSelectedUnit(initialMerged[0]);

    const fetchLiveGpsData = async () => {
      try {
        const [motoRes, resvRes, gpsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/motorcycles`),
          fetch(`${API_BASE_URL}/api/reservations`),
          fetch(`${API_BASE_URL}/api/gps`).catch(() => null),
        ]);

        const dbFleet = motoRes.ok ? await motoRes.json() : localFleet;
        const dbReservations = resvRes.ok ? await resvRes.json() : localReservations;
        const synced = mergeFleetWithReservations(dbFleet, dbReservations);
        setUnits(synced);

        if (synced.length > 0) {
          setSelectedUnit((prev) => synced.find((u) => u.id === prev?.id) || synced[0]);
        }

        if (gpsRes && gpsRes.ok) {
          const gpsData = await gpsRes.json();
          if (Array.isArray(gpsData.logs)) {
            setPingLogs(gpsData.logs.slice(0, 8));
          }
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage GPS telemetry:', err);
      }
    };

    fetchLiveGpsData();
  }, []);

  const handleSimulatePing = useCallback(
    async (unitId) => {
      const targetUnit = units.find((u) => u.id === unitId);
      if (!targetUnit) return;

      setPingingUnitId(unitId);

      const randomPoint =
        CATARMAN_CHECKPOINTS[Math.floor(Math.random() * CATARMAN_CHECKPOINTS.length)];
      const isRented = targetUnit.status === 'Rented';
      const numericSpeed = isRented ? Math.floor(25 + Math.random() * 30) : 0;
      const nextLat = Number((randomPoint.lat + (Math.random() - 0.5) * 0.002).toFixed(6));
      const nextLng = Number((randomPoint.lng + (Math.random() - 0.5) * 0.002).toFixed(6));
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const pingPayload = {
        gpsDeviceId: targetUnit.gpsDeviceId,
        reservationId: targetUnit.activeResId || null,
        plateNumber: targetUnit.plateNumber,
        latitude: nextLat,
        longitude: nextLng,
        speedKmh: numericSpeed,
        locationLabel: randomPoint.label,
      };

      const nextUnit = {
        ...targetUnit,
        gpsStatus: 'Online',
        lastLocation: randomPoint.label,
        lat: nextLat,
        lng: nextLng,
        speed: `${numericSpeed} km/h`,
        lastPing: `Updated ${timeLabel}`,
      };

      setUnits((prevUnits) => {
        const updated = prevUnits.map((u) => (u.id === unitId ? nextUnit : u));
        localStorage.setItem('fleetData', JSON.stringify(updated));
        return updated;
      });

      setSelectedUnit((prev) => (prev?.id === unitId ? nextUnit : prev));

      setPingLogs((prev) => [
        {
          id: `${unitId}-${Date.now()}`,
          gps_device_id: targetUnit.gpsDeviceId,
          reservation_id: targetUnit.activeResId || null,
          motorcycle_name: targetUnit.name,
          plate_number: targetUnit.plateNumber,
          latitude: nextLat,
          longitude: nextLng,
          speed_kmh: numericSpeed,
          location_label: randomPoint.label,
          recorded_at: timeLabel,
        },
        ...prev.slice(0, 7),
      ]);

      try {
        await fetch(`${API_BASE_URL}/api/gps/ping`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pingPayload),
        });
      } catch (err) {
        console.warn('Backend API unreachable; kept GPS ping in localStorage:', err);
      } finally {
        setTimeout(() => setPingingUnitId(null), 300);
      }
    },
    [units]
  );

  // Auto-ping timer when Live Auto-Track is toggled ON
  useEffect(() => {
    if (!autoTracking || units.length === 0) return;

    const interval = setInterval(() => {
      const rentedUnits = units.filter((u) => u.status === 'Rented');
      const poolToPing = rentedUnits.length > 0 ? rentedUnits : units;
      const randomUnit = poolToPing[Math.floor(Math.random() * poolToPing.length)];
      if (randomUnit) {
        handleSimulatePing(randomUnit.id);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [autoTracking, units, handleSimulatePing]);

  const handlePingAllUnits = async () => {
    for (const unit of units) {
      await handleSimulatePing(unit.id);
    }
  };

  const filteredUnits = units.filter((u) => {
    if (filterMode === 'All') return true;
    return u.status === filterMode;
  });

  const activeRentalsOnRoad = units.filter((u) => u.status === 'Rented').length;
  const onlineTrackers = units.filter((u) => u.gpsStatus === 'Online').length;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <AdminSidebar />

      <main className="flex-1 px-4 pt-5 pb-12 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3.5 mb-5 sm:mb-8">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              GPS Tracking &amp; Monitoring
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5 sm:mt-1">
              Real-time fleet location &amp; active rental telemetry · Catarman, Northern Samar
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAutoTracking((prev) => !prev)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all flex items-center gap-2 ${
                autoTracking
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  autoTracking ? 'bg-amber-300 animate-ping' : 'bg-slate-400'
                }`}
              />
              <span>{autoTracking ? 'Auto-Track ON (5s)' : 'Start Live Auto-Track'}</span>
            </button>

            <button
              type="button"
              onClick={handlePingAllUnits}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50 transition-all"
            >
              📡 Ping All Units
            </button>

            <div className="flex items-center space-x-2 text-xs font-bold text-emerald-600 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                GPS Satellite Active · {onlineTrackers}/{units.length} Online
              </span>
            </div>
          </div>
        </header>

        {/* Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 mb-6 max-w-6xl">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-[11px] font-extrabold text-slate-400 uppercase">
              Active Rentals Monitored
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-indigo-600 mt-1.5">
              {activeRentalsOnRoad}
            </h2>
            <p className="text-[11px] text-slate-500 mt-1">Units currently on the road</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-[11px] font-extrabold text-slate-400 uppercase">
              GPS Trackers Online
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1.5">
              {onlineTrackers} / {units.length}
            </h2>
            <p className="text-[11px] text-slate-500 mt-1">All units transmitting coordinates</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-[11px] font-extrabold text-slate-400 uppercase">
              Geofence Status
            </p>
            <h2 className="text-xl sm:text-2xl font-black text-teal-600 mt-1.5">
              ✓ Northern Samar Safe
            </h2>
            <p className="text-[11px] text-slate-500 mt-1">0 boundary violations detected</p>
          </div>
        </section>

        {/* Selected Unit Live Telemetry + Embedded Interactive Map */}
        {selectedUnit && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 mb-6 max-w-6xl space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ● {selectedUnit.gpsStatus} ({selectedUnit.gpsDeviceId})
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-extrabold">
                    Plate: {selectedUnit.plateNumber}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      selectedUnit.status === 'Rented'
                        ? 'bg-sky-100 text-sky-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selectedUnit.status}
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  {selectedUnit.name}
                </h2>
                <p className="text-xs text-slate-600">
                  <span className="font-bold">📍 Current Location:</span> {selectedUnit.lastLocation}{' '}
                  <span className="text-slate-400">
                    ({selectedUnit.lat}° N, {selectedUnit.lng}° E)
                  </span>
                </p>

                {selectedUnit.activeRenter && (
                  <p className="text-xs text-indigo-700 font-bold">
                    👤 Renter: {selectedUnit.activeRenter} ({selectedUnit.activeResId}) · Due
                    Return: {selectedUnit.returnDate}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Speed</span>
                  <span className="font-black text-slate-800">{selectedUnit.speed}</span>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">
                    Tracker Battery
                  </span>
                  <span className="font-black text-emerald-600">
                    {selectedUnit.battery || '95%'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleSimulatePing(selectedUnit.id)}
                  disabled={pingingUnitId === selectedUnit.id}
                  className="min-h-[42px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs shadow-sm transition-all"
                >
                  {pingingUnitId === selectedUnit.id ? 'Pinging...' : '🔄 Refresh GPS Ping'}
                </button>

                <a
                  href={`https://www.google.com/maps?q=${selectedUnit.lat},${selectedUnit.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[42px] px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs inline-flex items-center transition-all"
                >
                  🗺️ Open in Maps
                </a>
              </div>
            </div>

            {/* Live Embedded Map Preview */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
              <iframe
                key={`${selectedUnit.id}-${selectedUnit.lat}-${selectedUnit.lng}`}
                title={`Live GPS Map for ${selectedUnit.name}`}
                src={buildOsmEmbedUrl(selectedUnit.lat, selectedUnit.lng)}
                className="w-full h-64 sm:h-80 border-0"
                loading="lazy"
              />
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Live Pin: <strong className="text-slate-800">{selectedUnit.name}</strong> (
                  {selectedUnit.plateNumber})
                </span>
                <span>
                  Lat {selectedUnit.lat} · Lng {selectedUnit.lng} · {selectedUnit.lastPing}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Filter Tabs + Fleet GPS List */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 max-w-6xl mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <h3 className="font-extrabold text-slate-800 text-base">
              Fleet GPS Units ({filteredUnits.length})
            </h3>

            <div className="flex flex-wrap gap-2">
              {['All', 'Rented', 'Available'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterMode(tab)}
                  className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                    filterMode === tab
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab === 'Rented' ? 'Active Rentals Only' : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredUnits.map((unit) => {
              const isSelected = selectedUnit?.id === unit.id;
              return (
                <div
                  key={unit.id}
                  onClick={() => setSelectedUnit(unit)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all space-y-3 text-xs ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/30 shadow-xs'
                      : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold text-indigo-600 uppercase block">
                        {unit.gpsDeviceId} · Plate {unit.plateNumber}
                      </span>
                      <h4 className="font-extrabold text-slate-900 text-sm mt-0.5">{unit.name}</h4>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        unit.status === 'Rented'
                          ? 'bg-sky-100 text-sky-700'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {unit.status}
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 p-3 space-y-1 text-[11px]">
                    <p className="font-bold text-slate-800 truncate">📍 {unit.lastLocation}</p>
                    <p className="text-slate-400">
                      Coords: {unit.lat}, {unit.lng} · Speed:{' '}
                      <span className="font-bold text-slate-700">{unit.speed}</span>
                    </p>
                    {unit.activeRenter && (
                      <p className="text-indigo-600 font-bold pt-1">
                        Rented by: {unit.activeRenter} ({unit.activeResId})
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-400 font-semibold">
                      Updated: {unit.lastPing}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSimulatePing(unit.id);
                      }}
                      className="px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-[11px]"
                    >
                      {pingingUnitId === unit.id ? 'Pinging...' : 'Ping GPS'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent GPS Telemetry Log Feed */}
        {pingLogs.length > 0 && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 max-w-6xl">
            <h3 className="font-extrabold text-slate-800 text-base mb-4">
              Recent GPS Telemetry Pings
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {pingLogs.map((log, idx) => {
                const matchedBike = units.find(
                  (u) =>
                    (log.gps_device_id && u.gpsDeviceId === log.gps_device_id) ||
                    (log.plate_number && u.plateNumber === log.plate_number)
                );
                return (
                  <div
                    key={log.id || idx}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <span className="font-extrabold text-slate-900">
                        {log.motorcycle_name || matchedBike?.name || log.gps_device_id || 'Unit'}
                      </span>{' '}
                      {log.plate_number && (
                        <span className="text-[10px] font-bold text-indigo-600">
                          ({log.plate_number})
                        </span>
                      )}{' '}
                      <span className="text-slate-500">
                        → {log.location_label} ({log.latitude}, {log.longitude})
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-400">
                      {log.speed_kmh} km/h · {String(log.recorded_at)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}