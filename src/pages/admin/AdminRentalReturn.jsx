import React, { useState, useEffect } from 'react';
import AdminSidebar from '../../components/AdminSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const OFFENSE_OPTIONS = [
  { id: 'scratches', label: 'Minor Scratches / Dents', fee: 200 },
  { id: 'mirror_light', label: 'Broken Mirror / Light', fee: 350 },
  { id: 'tire_damage', label: 'Tire / Rim Damage', fee: 450 },
  { id: 'late_return', label: 'Late Return Fee', fee: 150 },
  { id: 'low_fuel', label: 'Low / Unrefilled Fuel Tank', fee: 100 },
  { id: 'missing_item', label: 'Missing Helmet / Key / Accessory', fee: 300 },
];

const normalizeReservation = (r) => {
  const numericAmount =
    r.totalAmount ??
    r.total_amount ??
    parseInt((r.amount || '0').replace(/[^0-9]/g, ''), 10) ??
    0;

  return {
    ...r,
    id: r.id,
    customerName: r.customerName || r.customer_name || 'Customer',
    motorcycle: r.motorcycle || r.motorcycle_name || '',
    plateNumber: r.plateNumber || r.plate_number || '',
    pickupDate: r.pickupDate || r.pickup_date || '',
    returnDate: r.returnDate || r.return_date || '',
    securityDeposit: Number(r.securityDeposit ?? r.security_deposit ?? 500),
    depositStatus: r.depositStatus || r.deposit_status || 'Held',
    refundAmount: Number(r.refundAmount ?? r.refund_amount ?? 0),
    additionalCharge: Number(r.additionalCharge ?? r.additional_charge ?? 0),
    damageTotal: Number(r.damageTotal ?? r.damage_total ?? 0),
    returnCondition: r.returnCondition || r.return_condition || '',
    telemetryBefore: r.telemetryBefore || r.telemetry_before || null,
    telemetryAfter: r.telemetryAfter || r.telemetry_after || null,
    amount: r.amount || `₱ ${Number(numericAmount).toLocaleString()}`,
    status: r.status || 'Pending',
  };
};

const normalizeBike = (b) => ({
  ...b,
  id: b.id,
  name: b.name || '',
  plateNumber: b.plateNumber || b.plate_number || '',
  status: b.status || 'Available',
});

export default function AdminRentalReturn() {
  const [reservations, setReservations] = useState([]);
  const [fleet, setFleet] = useState([]);
  const [returnModalItem, setReturnModalItem] = useState(null);

  // Telemetry state (Before & After)
  const [odometerBefore, setOdometerBefore] = useState(1200);
  const [fuelBefore, setFuelBefore] = useState('Full');
  const [odometerAfter, setOdometerAfter] = useState(1200);
  const [fuelAfter, setFuelAfter] = useState('Full');

  // Condition, Offenses & Charges state
  const [returnCondition, setReturnCondition] = useState('Good Condition');
  const [selectedOffenses, setSelectedOffenses] = useState([]);
  const [customCharge, setCustomCharge] = useState(0);
  const [inspectionNote, setInspectionNote] = useState('');

  useEffect(() => {
    const localReservations = (JSON.parse(localStorage.getItem('adminReservations')) || []).map(
      normalizeReservation
    );
    setReservations(localReservations);

    const localFleet = (JSON.parse(localStorage.getItem('fleetData')) || []).map(normalizeBike);
    setFleet(localFleet);

    const fetchLiveRentalData = async () => {
      try {
        const [resvRes, motoRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/reservations`),
          fetch(`${API_BASE_URL}/api/motorcycles`),
        ]);

        if (resvRes.ok) {
          const dbReservations = await resvRes.json();
          if (Array.isArray(dbReservations)) {
            const normalizedResv = dbReservations.map(normalizeReservation);
            setReservations(normalizedResv);
            localStorage.setItem('adminReservations', JSON.stringify(normalizedResv));
          }
        }

        if (motoRes.ok) {
          const dbFleet = await motoRes.json();
          if (Array.isArray(dbFleet) && dbFleet.length > 0) {
            const normalizedBikes = dbFleet.map(normalizeBike);
            setFleet(normalizedBikes);
            localStorage.setItem('fleetData', JSON.stringify(normalizedBikes));
          }
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage rental/return data:', err);
      }
    };

    fetchLiveRentalData();
  }, []);

  const getPlateNumber = (item) => {
    if (item.plateNumber) return item.plateNumber;
    const matched = fleet.find(
      (b) => b.name?.toLowerCase() === item.motorcycle?.toLowerCase()
    );
    return matched?.plateNumber || 'N/A';
  };

  const syncBikeStatusInFleet = async (motorcycleName, plateNumber, nextBikeStatus) => {
    const currentFleet = (JSON.parse(localStorage.getItem('fleetData')) || fleet).map(
      normalizeBike
    );
    if (currentFleet.length === 0) return;

    let matchedBikeId = null;

    const updatedFleet = currentFleet.map((bike) => {
      const matchesPlate =
        plateNumber && plateNumber !== 'N/A' && bike.plateNumber === plateNumber;
      const matchesName =
        bike.name?.toLowerCase() === motorcycleName?.toLowerCase();
      if (matchesPlate || matchesName) {
        matchedBikeId = bike.id;
        return { ...bike, status: nextBikeStatus };
      }
      return bike;
    });

    setFleet(updatedFleet);
    localStorage.setItem('fleetData', JSON.stringify(updatedFleet));

    if (matchedBikeId) {
      try {
        await fetch(`${API_BASE_URL}/api/motorcycles/${encodeURIComponent(matchedBikeId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextBikeStatus }),
        });
      } catch (err) {
        console.warn('Backend API unreachable; kept bike status in localStorage:', err);
      }
    }
  };

  const handleMarkAsRented = async (item) => {
    const nextDepositStatus = item.depositStatus || 'Held';
    const beforeSnapshot = item.telemetryBefore || {
      odometerKm: 1200,
      fuelLevel: 'Full',
      condition: 'Good Condition',
      recordedAt: new Date().toISOString(),
    };

    const updated = reservations.map((r) =>
      r.id === item.id
        ? {
            ...r,
            status: 'Rented',
            depositStatus: nextDepositStatus,
            telemetryBefore: beforeSnapshot,
          }
        : r
    );
    setReservations(updated);
    localStorage.setItem('adminReservations', JSON.stringify(updated));

    await syncBikeStatusInFleet(item.motorcycle, getPlateNumber(item), 'Rented');

    try {
      await fetch(`${API_BASE_URL}/api/reservations/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Rented',
          depositStatus: nextDepositStatus,
          telemetryBefore: beforeSnapshot,
        }),
      });
    } catch (err) {
      console.warn('Backend API unreachable; kept Rented status in localStorage:', err);
    }
  };

  const openReturnModal = (item) => {
    const beforeOdo = Number(item.telemetryBefore?.odometerKm ?? 1200);
    const beforeFuel = item.telemetryBefore?.fuelLevel || 'Full';

    setReturnModalItem(item);
    setOdometerBefore(beforeOdo);
    setFuelBefore(beforeFuel);
    setOdometerAfter(beforeOdo);
    setFuelAfter(beforeFuel);
    setReturnCondition('Good Condition');
    setSelectedOffenses([]);
    setCustomCharge(0);
    setInspectionNote('');
  };

  const toggleOffense = (offenseId) => {
    setSelectedOffenses((prev) =>
      prev.includes(offenseId)
        ? prev.filter((id) => id !== offenseId)
        : [...prev, offenseId]
    );
  };

  // Live damage & deposit refund calculations
  const offenseChargesSum = OFFENSE_OPTIONS.filter((o) =>
    selectedOffenses.includes(o.id)
  ).reduce((sum, o) => sum + o.fee, 0);

  const extraChargeNum = Math.max(0, Number(customCharge) || 0);
  const totalDamageCharges = offenseChargesSum + extraChargeNum;
  const currentDeposit = returnModalItem?.securityDeposit ?? 500;
  const calculatedRefund = Math.max(0, currentDeposit - totalDamageCharges);
  const additionalBalanceDue = Math.max(0, totalDamageCharges - currentDeposit);
  const distanceTraveled = Math.max(0, (Number(odometerAfter) || 0) - (Number(odometerBefore) || 0));

  const handleConfirmReturnAndDeposit = async (e) => {
    e.preventDefault();
    if (!returnModalItem) return;

    let finalDepositStatus = 'Refunded';
    if (totalDamageCharges === 0 && returnCondition === 'Good Condition') {
      finalDepositStatus = 'Refunded';
    } else if (calculatedRefund > 0) {
      finalDepositStatus = 'Refunded (Partial Deduction)';
    } else {
      finalDepositStatus = 'Forfeited';
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const cleanNote = inspectionNote.trim();
    const appliedOffenses = OFFENSE_OPTIONS.filter((o) =>
      selectedOffenses.includes(o.id)
    ).map((o) => `${o.label} (₱${o.fee})`);

    const telemetryBefore = {
      odometerKm: Number(odometerBefore) || 0,
      fuelLevel: fuelBefore,
      condition: 'Good Condition',
    };

    const telemetryAfter = {
      odometerKm: Number(odometerAfter) || 0,
      fuelLevel: fuelAfter,
      distanceTraveledKm: distanceTraveled,
      condition: returnCondition,
      recordedAt: new Date().toISOString(),
    };

    const updated = reservations.map((r) =>
      r.id === returnModalItem.id
        ? {
            ...r,
            status: 'Completed',
            depositStatus: finalDepositStatus,
            refundAmount: calculatedRefund,
            damageTotal: totalDamageCharges,
            additionalCharge: additionalBalanceDue,
            returnCondition,
            offenses: appliedOffenses,
            telemetryBefore,
            telemetryAfter,
            refundDate: todayStr,
            returnInspectionNote: cleanNote,
          }
        : r
    );

    setReservations(updated);
    localStorage.setItem('adminReservations', JSON.stringify(updated));

    await syncBikeStatusInFleet(
      returnModalItem.motorcycle,
      getPlateNumber(returnModalItem),
      returnCondition === 'Major Damage / Offense' ? 'Maintenance' : 'Available'
    );

    try {
      await fetch(
        `${API_BASE_URL}/api/reservations/${encodeURIComponent(returnModalItem.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'Completed',
            depositStatus: finalDepositStatus,
            refundAmount: calculatedRefund,
            damageTotal: totalDamageCharges,
            additionalCharge: additionalBalanceDue,
            returnCondition,
            offenses: appliedOffenses,
            telemetryBefore,
            telemetryAfter,
            refundDate: todayStr,
            returnInspectionNote: cleanNote,
          }),
        }
      );
    } catch (err) {
      console.warn('Backend API unreachable; kept Completed return in localStorage:', err);
    }

    setReturnModalItem(null);
  };

  const readyForPickup = reservations.filter((r) => r.status === 'Confirmed');
  const currentlyRented = reservations.filter((r) => r.status === 'Rented');

  const renderRentalTableOrCards = (items, emptyText, mode) => {
    if (items.length === 0) {
      return <p className="text-xs text-slate-400 font-medium py-4">{emptyText}</p>;
    }

    const isPickup = mode === 'pickup';

    return (
      <>
        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-3">
          {items.map((item) => {
            const plate = getPlateNumber(item);
            const depositAmt = item.securityDeposit ?? 500;
            return (
              <article
                key={item.id}
                className="border border-slate-200/80 rounded-2xl p-4 bg-slate-50/60 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-extrabold text-indigo-600">
                        {item.id}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 text-[10px] font-extrabold">
                        {plate}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-slate-800 text-sm truncate mt-1">
                      {item.customerName}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">{item.motorcycle}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="font-black text-slate-900 text-sm block">
                      {item.amount}
                    </span>
                    <span className="text-[10px] font-bold text-teal-600">
                      Deposit: ₱{depositAmt}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-200/70 text-[11px]">
                  <div>
                    <span className="text-slate-400 block font-semibold">Pickup</span>
                    <span className="font-bold text-slate-700">{item.pickupDate}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Return</span>
                    <span className="font-bold text-slate-700">{item.returnDate}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (isPickup ? handleMarkAsRented(item) : openReturnModal(item))}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors active:scale-[0.98] ${
                    isPickup
                      ? 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100'
                      : 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {isPickup ? 'Mark as Rented' : 'Inspect, Telemetry & Return'}
                </button>
              </article>
            );
          })}
        </div>

        {/* Desktop Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-400">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Motorcycle &amp; Plate</th>
                <th className="py-3 px-4">Pickup</th>
                <th className="py-3 px-4">Return</th>
                <th className="py-3 px-4">Deposit</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Action</th>
              </tr>
            </thead>
            <tbody className="text-xs font-semibold text-slate-700 divide-y divide-slate-100">
              {items.map((item) => {
                const plate = getPlateNumber(item);
                const depositAmt = item.securityDeposit ?? 500;
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-4 px-4 font-bold text-indigo-600">{item.id}</td>
                    <td className="py-4 px-4 font-bold text-slate-800">{item.customerName}</td>
                    <td className="py-4 px-4">
                      <span className="font-bold text-slate-800">{item.motorcycle}</span>
                      <span className="ml-2 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 text-[10px] font-extrabold">
                        {plate}
                      </span>
                    </td>
                    <td className="py-4 px-4">{item.pickupDate}</td>
                    <td className="py-4 px-4">{item.returnDate}</td>
                    <td className="py-4 px-4">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-700 border border-teal-200">
                        ₱{depositAmt} ({item.depositStatus || 'Held'})
                      </span>
                    </td>
                    <td className="py-4 px-4 font-bold">{item.amount}</td>
                    <td className="py-4 px-4">
                      <button
                        type="button"
                        onClick={() => (isPickup ? handleMarkAsRented(item) : openReturnModal(item))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          isPickup
                            ? 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100'
                            : 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        {isPickup ? 'Mark as Rented' : 'Inspect & Return'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <AdminSidebar />

      <main className="flex-1 px-4 pt-5 pb-12 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 mb-5 sm:mb-8">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Rental / Return
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5 sm:mt-1">
              Catarman Motor Rental — Management System
            </p>
          </div>
          <div className="flex items-center space-x-2 text-xs font-bold text-emerald-600 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>System Online · Dec 2026</span>
          </div>
        </header>

        {/* Section 1: Ready for Pickup */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 mb-5 sm:mb-8 max-w-6xl">
          <div className="flex items-center space-x-2 mb-4">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <h2 className="font-extrabold text-slate-800 text-base">
              Ready for Pickup (Confirmed)
            </h2>
          </div>

          {renderRentalTableOrCards(
            readyForPickup,
            'No reservations ready for pickup right now.',
            'pickup'
          )}
        </section>

        {/* Section 2: Currently Rented */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 max-w-6xl">
          <div className="flex items-center space-x-2 mb-4">
            <span className="text-base">🛵</span>
            <h2 className="font-extrabold text-slate-800 text-base">Currently Rented</h2>
          </div>

          {renderRentalTableOrCards(
            currentlyRented,
            'No active rentals on the road right now.',
            'return'
          )}
        </section>

        {/* Return Inspection, Telemetry & Damage Calculation Modal */}
        {returnModalItem && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <form
              onSubmit={handleConfirmReturnAndDeposit}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-5 shadow-2xl border border-slate-200 text-xs"
            >
              <div>
                <span className="text-[11px] font-extrabold text-indigo-600 uppercase">
                  Return Inspection · Telemetry &amp; Damage Settlement
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-1">
                  {returnModalItem.motorcycle} ({getPlateNumber(returnModalItem)})
                </h3>
                <p className="text-slate-500 mt-1">
                  Rider: <span className="font-bold text-slate-800">{returnModalItem.customerName}</span> · Security Deposit Held:{' '}
                  <span className="font-extrabold text-teal-600">
                    ₱{currentDeposit.toLocaleString()}
                  </span>
                </p>
              </div>

              {/* Before & After Telemetry */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="space-y-2">
                  <p className="font-extrabold text-slate-700 uppercase text-[10px]">
                    Before Telemetry (Pickup)
                  </p>
                  <label className="block text-[10px] font-bold text-slate-500">
                    Odometer (km)
                    <input
                      type="number"
                      min="0"
                      value={odometerBefore}
                      onChange={(e) => setOdometerBefore(e.target.value)}
                      className="mt-1 w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                    />
                  </label>
                  <label className="block text-[10px] font-bold text-slate-500">
                    Fuel Level
                    <select
                      value={fuelBefore}
                      onChange={(e) => setFuelBefore(e.target.value)}
                      className="mt-1 w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                    >
                      <option value="Full">Full</option>
                      <option value="3/4">3/4</option>
                      <option value="1/2">1/2</option>
                      <option value="1/4">1/4</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2">
                  <p className="font-extrabold text-indigo-700 uppercase text-[10px]">
                    After Telemetry (Return)
                  </p>
                  <label className="block text-[10px] font-bold text-slate-500">
                    Odometer (km)
                    <input
                      type="number"
                      min={odometerBefore}
                      value={odometerAfter}
                      onChange={(e) => setOdometerAfter(e.target.value)}
                      className="mt-1 w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                    />
                  </label>
                  <label className="block text-[10px] font-bold text-slate-500">
                    Fuel Level
                    <select
                      value={fuelAfter}
                      onChange={(e) => setFuelAfter(e.target.value)}
                      className="mt-1 w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                    >
                      <option value="Full">Full</option>
                      <option value="3/4">3/4</option>
                      <option value="1/2">1/2</option>
                      <option value="1/4">1/4</option>
                      <option value="Empty / Reserve">Empty / Reserve</option>
                    </select>
                  </label>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-200 flex justify-between text-[11px]">
                  <span className="text-slate-500 font-semibold">Distance Traveled:</span>
                  <span className="font-black text-indigo-600">{distanceTraveled} km</span>
                </div>
              </div>

              {/* Condition Check */}
              <div className="space-y-2">
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase">
                  Motorcycle Return Condition
                </label>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                >
                  <option value="Good Condition">Good Condition (No Offense / Damage)</option>
                  <option value="Minor Damage / Offense">Minor Damage / Offense</option>
                  <option value="Major Damage / Offense">Major Damage / Offense (Set to Maintenance)</option>
                </select>
              </div>

              {/* Offense / Damage Checklist */}
              {returnCondition !== 'Good Condition' && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold text-slate-600 uppercase">
                    Damage / Offense Checklist
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OFFENSE_OPTIONS.map((item) => {
                      const checked = selectedOffenses.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-rose-50 border-rose-300 text-rose-800'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-semibold">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOffense(item.id)}
                              className="rounded text-rose-600"
                            />
                            {item.label}
                          </span>
                          <span className="font-extrabold">₱{item.fee}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Additional Charge */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase">
                  Additional Custom Charge (₱) — Optional
                </label>
                <input
                  type="number"
                  min="0"
                  value={customCharge}
                  onChange={(e) => setCustomCharge(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                />
              </div>

              {/* Automatic Damage & Refund Calculation Summary */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-300">Security Deposit Held</span>
                  <span className="font-bold">₱{currentDeposit.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Total Damage / Offense Charges</span>
                  <span className="font-bold text-rose-400">
                    - ₱{totalDamageCharges.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-700 text-sm">
                  <span className="font-bold">Deposit Refund to Rider</span>
                  <span className="font-black text-emerald-400">
                    ₱{calculatedRefund.toLocaleString()}
                  </span>
                </div>
                {additionalBalanceDue > 0 && (
                  <div className="flex justify-between text-sm text-amber-300 font-black pt-1">
                    <span>Additional Balance Due</span>
                    <span>₱{additionalBalanceDue.toLocaleString()}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase">
                  Return Inspection Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Returned clean, full tank, no scratches"
                  value={inspectionNote}
                  onChange={(e) => setInspectionNote(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnModalItem(null)}
                  className="w-1/2 min-h-[42px] py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 min-h-[42px] py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all"
                >
                  Complete Return ✓
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}