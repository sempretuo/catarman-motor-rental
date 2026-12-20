import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomerSidebar from '../../components/CustomerSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const normalizeReservation = (r) => ({
  ...r,
  id: r.id,
  referenceNo: r.reference_no || r.referenceNo || r.id || '',
  email: r.email || r.customer_email || r.userEmail || r.user_email || '',
  motorcycle: r.motorcycle || r.motorcycle_name || '',
  plateNumber: r.plateNumber || r.plate_number || '',
  pickupDate: r.pickupDate || r.pickup_date || '',
  returnDate: r.returnDate || r.return_date || '',
  status: r.status || 'Pending',
});

const normalizeBike = (b) => ({
  ...b,
  id: b.id,
  name: b.name || '',
  plateNumber: b.plateNumber || b.plate_number || '',
});

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState({ fullName: 'Customer', email: '' });
  const [reservations, setReservations] = useState([]);
  const [fleet, setFleet] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (user) {
      setCurrentUser(user);
    }

    const storedFleet = (JSON.parse(localStorage.getItem('fleetData')) || []).map(normalizeBike);
    setFleet(storedFleet);

    const allReservations = (JSON.parse(localStorage.getItem('adminReservations')) || []).map(
      normalizeReservation
    );

    if (user && user.email) {
      const userSpecific = allReservations.filter(
        (r) =>
          r.email?.toLowerCase() === user.email.toLowerCase() ||
          r.userEmail?.toLowerCase() === user.email.toLowerCase()
      );
      setReservations(userSpecific);
    } else {
      setReservations([]);
    }

    const fetchCustomerDashboardData = async () => {
      try {
        const requests = [fetch(`${API_BASE_URL}/api/motorcycles`)];
        if (user && user.email) {
          requests.push(
            fetch(`${API_BASE_URL}/api/reservations?email=${encodeURIComponent(user.email)}`)
          );
        }

        const [motoRes, resvRes] = await Promise.all(requests);

        if (motoRes && motoRes.ok) {
          const dbFleet = await motoRes.json();
          if (Array.isArray(dbFleet) && dbFleet.length > 0) {
            const normalizedFleet = dbFleet.map(normalizeBike);
            setFleet(normalizedFleet);
            localStorage.setItem('fleetData', JSON.stringify(normalizedFleet));
          }
        }

        if (resvRes && resvRes.ok && user && user.email) {
          const dbReservations = await resvRes.json();
          if (Array.isArray(dbReservations)) {
            const normalizedUserResv = dbReservations
              .map(normalizeReservation)
              .filter(
                (r) =>
                  !r.email ||
                  r.email.toLowerCase() === user.email.toLowerCase() ||
                  r.userEmail?.toLowerCase() === user.email.toLowerCase()
              );
            setReservations(normalizedUserResv);
          }
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage customer dashboard:', err);
      }
    };

    fetchCustomerDashboardData();
  }, []);

  const fleetByName = useMemo(() => {
    const map = new Map();
    fleet.forEach((b) => {
      if (b.name) map.set(b.name.toLowerCase(), b.plateNumber || 'N/A');
    });
    return map;
  }, [fleet]);

  const getPlateNumber = (item) => {
    if (item.plateNumber) return item.plateNumber;
    return fleetByName.get(item.motorcycle?.toLowerCase()) || 'N/A';
  };

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reservations;

    return reservations.filter((item) => {
      const plate =
        item.plateNumber || fleetByName.get(item.motorcycle?.toLowerCase()) || 'N/A';
      return [item.referenceNo, item.id, item.motorcycle, plate, item.status]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [reservations, fleetByName, searchQuery]);

  const activeRentalsCount = reservations.filter(
    (r) => r.status === 'Rented' || r.status === 'Active'
  ).length;
  const pendingCount = reservations.filter((r) => r.status === 'Pending').length;
  const completedCount = reservations.filter(
    (r) => r.status === 'Completed' || r.status === 'Returned'
  ).length;
  const totalRentalsCount = reservations.length;

  const activeReservationObj =
    reservations.find((r) => r.status === 'Confirmed' || r.status === 'Active') ||
    reservations[0];
  const pendingReservationObj = reservations.find((r) => r.status === 'Pending');

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <CustomerSidebar />

      <main className="flex-1 px-4 pt-5 pb-24 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3.5 sm:gap-4 mb-5 md:mb-8">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Dashboard
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5">
              Welcome back, {currentUser.fullName || 'Customer'}!
            </p>
          </div>
          <button
            onClick={() => navigate('/customer/make-reservation')}
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 transition-all active:scale-[0.98] text-xs"
          >
            + New Reservation
          </button>
        </header>

        <section
          aria-label="Rental summary statistics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 mb-5 md:mb-8"
        >
          <div className="bg-white p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
              Active Rental
            </p>
            <div className="mt-2 md:my-3">
              <h2 className="text-2xl md:text-3xl font-black text-indigo-600">
                {activeRentalsCount}
              </h2>
              <p className="text-[11px] text-slate-500 font-bold mt-1 truncate">
                {activeReservationObj
                  ? `${activeReservationObj.motorcycle} (${getPlateNumber(activeReservationObj)})`
                  : 'No active rentals'}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
              Pending
            </p>
            <div className="mt-2 md:my-3">
              <h2 className="text-2xl md:text-3xl font-black text-amber-500">
                {pendingCount}
              </h2>
              <p className="text-[11px] text-slate-500 font-bold mt-1 truncate">
                {pendingReservationObj
                  ? `${pendingReservationObj.id} Awaiting Approval`
                  : 'No pending requests'}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
              Total Rentals
            </p>
            <div className="mt-2 md:my-3">
              <h2 className="text-2xl md:text-3xl font-black text-slate-800">
                {totalRentalsCount}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">
                Activity recorded
              </p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
              Completed
            </p>
            <div className="mt-2 md:my-3">
              <h2 className="text-2xl md:text-3xl font-black text-emerald-600">
                {completedCount}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">
                All returned on time
              </p>
            </div>
          </div>
        </section>

        {activeReservationObj && (
          <section
            aria-label="Active reservation highlight"
            className="bg-sky-50/80 border border-sky-100 rounded-2xl p-4 mb-5 md:mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 text-xs"
          >
            <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto">
              <div
                aria-hidden="true"
                className="w-10 h-10 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center text-lg flex-shrink-0"
              >
                🏍️
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-extrabold text-slate-800 text-sm">
                    {activeReservationObj.motorcycle}
                  </p>
                  <span className="px-2 py-0.5 rounded-md bg-white text-indigo-600 border border-sky-200 text-[10px] font-extrabold">
                    Plate: {getPlateNumber(activeReservationObj)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Pickup: {activeReservationObj.pickupDate} · Return: {activeReservationObj.returnDate}
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/customer/my-reservations')}
              className="w-full sm:w-auto min-h-[40px] px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs shadow-xs transition-all active:scale-95 text-center"
            >
              View Details
            </button>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-8">
          <section className="md:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-5 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3.5 sm:mb-4">
              <h2 className="font-extrabold text-slate-800 text-base">
                My Reservations
              </h2>

              <div className="relative w-full sm:w-64">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ref #, bike, plate, status..."
                  aria-label="Search my reservations"
                  className="w-full min-h-[38px] pl-3 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear reservation search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {filteredReservations.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs font-semibold">
                {searchQuery.trim()
                  ? `No reservations matching "${searchQuery.trim()}".`
                  : 'No recent reservations found for this account.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReservations.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="border border-slate-100 rounded-2xl p-3.5 sm:p-4 bg-slate-50/50 flex flex-col xs:flex-row sm:flex-row sm:items-center justify-between text-xs gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="font-bold text-slate-800 text-sm truncate">
                          {item.motorcycle}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 text-[10px] font-extrabold flex-shrink-0">
                          {getPlateNumber(item)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 truncate">
                        {item.referenceNo || item.id} · {item.pickupDate} → {item.returnDate}
                      </p>
                    </div>

                    <span
                      className={`self-start sm:self-center px-2.5 py-1 rounded-full text-[10px] font-extrabold border flex-shrink-0 ${
                        item.status === 'Cancelled'
                          ? 'bg-rose-50 text-rose-600 border-rose-200'
                          : item.status === 'Confirmed' || item.status === 'Active'
                          ? 'bg-sky-50 text-sky-600 border-sky-200'
                          : item.status === 'Pending'
                          ? 'bg-amber-50 text-amber-600 border-amber-200'
                          : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                      }`}
                    >
                      {item.status || 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-5 md:p-6">
            <h2 className="font-extrabold text-slate-800 text-base mb-3.5 sm:mb-4">
              Quick Actions
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-1 gap-2.5 sm:gap-3 text-xs font-bold text-slate-700">
              <button
                onClick={() => navigate('/customer/browse')}
                className="min-h-[48px] p-3.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 transition-all active:scale-95 text-left"
              >
                <span aria-hidden="true" className="text-lg sm:text-base">🏍️</span>
                <span className="leading-tight">Browse Motorcycles</span>
              </button>

              <button
                onClick={() => navigate('/customer/make-reservation')}
                className="min-h-[48px] p-3.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 transition-all active:scale-95 text-left"
              >
                <span aria-hidden="true" className="text-lg sm:text-base">📝</span>
                <span className="leading-tight">Make Reservation</span>
              </button>

              <button
                onClick={() => navigate('/customer/my-reservations')}
                className="min-h-[48px] p-3.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 transition-all active:scale-95 text-left"
              >
                <span aria-hidden="true" className="text-lg sm:text-base">📋</span>
                <span className="leading-tight">Reservation Status</span>
              </button>

              <button
                onClick={() => navigate('/customer/rental-history')}
                className="min-h-[48px] p-3.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 transition-all active:scale-95 text-left"
              >
                <span aria-hidden="true" className="text-lg sm:text-base">🕒</span>
                <span className="leading-tight">Rental History</span>
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}