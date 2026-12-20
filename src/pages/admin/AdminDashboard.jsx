import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminSidebar from '../../components/AdminSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const DEFAULT_FLEET = [
  { id: 1, name: 'Honda Click 160', category: 'scooter', price: 450, status: 'Available' },
  { id: 2, name: 'Yamaha NMAX 155', category: 'maxi-scooter', price: 900, status: 'Available' },
  { id: 3, name: 'Honda XR 150 CC Trail', category: 'dual sport motorcycle', price: 650, status: 'Available' },
  { id: 4, name: 'Kawasaki Ninja 250 SL', category: 'sport bike', price: 1000, status: 'Available' },
  { id: 5, name: 'Honda Click 125i', category: 'scooter', price: 450, status: 'Available' },
  { id: 6, name: 'Yamaha YBR 125', category: 'motorcycle', price: 700, status: 'Available' },
];

const normalizeFleetItem = (bike, idx = 0) => {
  const fallback = DEFAULT_FLEET[idx % DEFAULT_FLEET.length];
  return {
    ...fallback,
    ...bike,
    id: bike.id ?? fallback.id,
    name: bike.name || fallback.name,
    category: bike.category || fallback.category,
    price: Number(bike.price ?? bike.daily_rate ?? fallback.price) || 450,
    status: bike.status || 'Available',
  };
};

const normalizeReservationItem = (r) => {
  const numericAmount =
    r.totalAmount ??
    r.total_amount ??
    parseInt(String(r.amount || '0').replace(/[^0-9]/g, ''), 10) ??
    450;

  return {
    ...r,
    id: r.id,
    referenceNo: r.reference_no || r.referenceNo || r.id || '',
    customerName: r.customerName || r.customer_name || 'Customer',
    motorcycle: r.motorcycle || r.motorcycle_name || '',
    pickupDate: r.pickupDate || r.pickup_date || '',
    returnDate: r.returnDate || r.return_date || '',
    amount: r.amount || `₱ ${Number(numericAmount || 450).toLocaleString()}`,
    status: r.status || 'Pending',
  };
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [fleet, setFleet] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    const storedFleet = (JSON.parse(localStorage.getItem('fleetData')) || DEFAULT_FLEET).map(
      normalizeFleetItem
    );
    setFleet(storedFleet);

    const storedReservations = (
      JSON.parse(localStorage.getItem('adminReservations')) || []
    ).map(normalizeReservationItem);
    setReservations(storedReservations);

    const fetchDashboardData = async () => {
      try {
        const [motoRes, resvRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/motorcycles`),
          fetch(`${API_BASE_URL}/api/reservations`),
        ]);

        if (motoRes.ok) {
          const dbFleet = await motoRes.json();
          if (Array.isArray(dbFleet) && dbFleet.length > 0) {
            const normalizedFleet = dbFleet.map(normalizeFleetItem);
            setFleet(normalizedFleet);
            localStorage.setItem('fleetData', JSON.stringify(normalizedFleet));
          }
        }

        if (resvRes.ok) {
          const dbReservations = await resvRes.json();
          if (Array.isArray(dbReservations)) {
            const normalizedReservations = dbReservations.map(normalizeReservationItem);
            setReservations(normalizedReservations);
            localStorage.setItem('adminReservations', JSON.stringify(normalizedReservations));
          }
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage dashboard data:', err);
      }
    };

    fetchDashboardData();
  }, []);

  const saveReservations = (updated) => {
    setReservations(updated);
    localStorage.setItem('adminReservations', JSON.stringify(updated));
  };

  const handleStatusUpdate = async (id, newStatus) => {
    const updated = reservations.map((r) => (r.id === id ? { ...r, status: newStatus } : r));
    saveReservations(updated);

    try {
      await fetch(`${API_BASE_URL}/api/reservations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (err) {
      console.warn('Backend API unreachable; kept status update in localStorage:', err);
    }
  };

  const pendingList = reservations.filter((r) => r.status === 'Pending');
  const activeRentalsCount = reservations.filter(
    (r) => r.status === 'Rented' || r.status === 'Active'
  ).length;
  const availableBikesCount = fleet.filter((b) => b.status === 'Available').length;
  const rentedBikesCount = fleet.filter((b) => b.status === 'Rented').length;
  const maintenanceBikesCount = fleet.filter((b) => b.status === 'Maintenance').length;
  const totalFleetCount = fleet.length || 1;

  const totalRevenue = reservations
    .filter((r) => r.status === 'Completed' || r.status === 'Returned')
    .reduce((acc, curr) => {
      const num = parseInt(String(curr.amount || '0').replace(/[^0-9]/g, ''), 10);
      return acc + (isNaN(num) ? 450 : num);
    }, 0);

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return reservations.filter((item) => {
      const status = item.status || 'Pending';
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;

      return [item.referenceNo, item.id, item.customerName, item.motorcycle, status]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [reservations, searchQuery, statusFilter]);

  const getStatusBadgeClass = (status) => {
    if (status === 'Pending') return 'bg-amber-50 text-amber-600 border-amber-200';
    if (status === 'Confirmed') return 'bg-sky-50 text-sky-600 border-sky-200';
    if (status === 'Rented' || status === 'Active')
      return 'bg-indigo-50 text-indigo-600 border-indigo-200';
    if (status === 'Cancelled') return 'bg-rose-50 text-rose-600 border-rose-200';
    return 'bg-emerald-50 text-emerald-600 border-emerald-200';
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <AdminSidebar />

      <main className="flex-1 px-4 pt-5 pb-12 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5 sm:mb-8">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Dashboard
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5 sm:mt-1">
              Catarman Motor Rental — Management System
            </p>
          </div>
          <div className="self-start sm:self-auto flex items-center space-x-2 text-xs font-bold text-emerald-600 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>System Online · Dec 2026</span>
          </div>
        </header>

        <section
          aria-label="Admin summary metrics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 mb-5 sm:mb-8 max-w-7xl"
        >
          <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start gap-1">
              <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
                Total Revenue
              </p>
              <span className="text-base sm:text-lg">💰</span>
            </div>
            <div className="mt-2 sm:my-3">
              <h2 className="text-xl sm:text-3xl font-black text-emerald-600 truncate">
                ₱ {totalRevenue.toLocaleString()}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">
                From completed rentals
              </p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start gap-1">
              <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
                Pending Approval
              </p>
              <span className="text-base sm:text-lg">⏳</span>
            </div>
            <div className="mt-2 sm:my-3">
              <h2 className="text-xl sm:text-3xl font-black text-amber-500">
                {pendingList.length}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">Awaiting review</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start gap-1">
              <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
                Currently Rented
              </p>
              <span className="text-base sm:text-lg">🏍️</span>
            </div>
            <div className="mt-2 sm:my-3">
              <h2 className="text-xl sm:text-3xl font-black text-indigo-600">
                {activeRentalsCount}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">Active rentals</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start gap-1">
              <p className="text-slate-400 text-[10px] sm:text-[11px] font-extrabold uppercase">
                Available Bikes
              </p>
              <span className="text-base sm:text-lg">✅</span>
            </div>
            <div className="mt-2 sm:my-3">
              <h2 className="text-xl sm:text-3xl font-black text-slate-800">
                {availableBikesCount}
              </h2>
              <p className="text-[11px] text-slate-400 font-bold mt-1">Ready to rent</p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 mb-5 sm:mb-8 max-w-7xl">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center gap-2 mb-4">
                <h3 className="font-extrabold text-slate-800 text-base">
                  Pending Reservations
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/admin/reservations')}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100 transition-all shrink-0"
                >
                  View all →
                </button>
              </div>
              {pendingList.length === 0 ? (
                <div className="py-10 sm:py-12 text-center text-slate-400 text-xs font-semibold">
                  No pending reservations.
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingList.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 sm:p-4 rounded-2xl border border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-800 text-sm truncate">
                          {item.customerName || 'Customer'}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {item.motorcycle} · {item.pickupDate}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleStatusUpdate(item.id, 'Confirmed')}
                          className="flex-1 sm:flex-initial min-h-[38px] px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 font-bold rounded-xl text-xs transition-all active:scale-95"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusUpdate(item.id, 'Cancelled')}
                          className="flex-1 sm:flex-initial min-h-[38px] px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold rounded-xl text-xs transition-all active:scale-95"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6">
            <div className="flex justify-between items-center gap-2 mb-4">
              <h3 className="font-extrabold text-slate-800 text-base">
                Motorcycles Status
              </h3>
              <button
                type="button"
                onClick={() => navigate('/admin/motorcycles')}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100 transition-all shrink-0"
              >
                Manage →
              </button>
            </div>
            <div className="space-y-4 text-xs font-semibold text-slate-600 pt-2">
              <div>
                <div className="flex justify-between mb-1.5">
                  <span>Available</span>
                  <span className="font-bold text-slate-800">
                    {availableBikesCount} bikes (
                    {Math.round((availableBikesCount / totalFleetCount) * 100)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{ width: `${(availableBikesCount / totalFleetCount) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span>Rented</span>
                  <span className="font-bold text-slate-800">
                    {rentedBikesCount} bikes (
                    {Math.round((rentedBikesCount / totalFleetCount) * 100)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 h-full rounded-full transition-all"
                    style={{ width: `${(rentedBikesCount / totalFleetCount) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span>Maintenance</span>
                  <span className="font-bold text-slate-800">
                    {maintenanceBikesCount} bikes (
                    {Math.round((maintenanceBikesCount / totalFleetCount) * 100)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all"
                    style={{ width: `${(maintenanceBikesCount / totalFleetCount) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <span>Unavailable</span>
                  <span className="font-bold text-slate-800">0 bikes (0%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-slate-300 h-full rounded-full" style={{ width: '0%' }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 max-w-7xl">
          <div className="border-b border-slate-100 pb-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-800 text-base">
                All Recent Reservations
              </h3>
              <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                Showing {filteredReservations.length} of {reservations.length} total records
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-72">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Verify ref #, rider, motorcycle..."
                  aria-label="Search reservations by reference number, rider, or motorcycle"
                  className="w-full min-h-[38px] pl-3.5 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear admin search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter reservations by status"
                className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="All">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Rented">Rented</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {filteredReservations.length === 0 ? (
            <div className="py-10 sm:py-12 text-center text-slate-400 text-xs font-medium">
              {searchQuery.trim() || statusFilter !== 'All'
                ? 'No reservations match your current search or filter.'
                : 'No recent reservations found.'}
            </div>
          ) : (
            <>
              <div className="md:hidden space-y-3">
                {filteredReservations.map((item) => {
                  const status = item.status || 'Pending';
                  return (
                    <article
                      key={item.id}
                      className="border border-slate-200/80 rounded-2xl p-4 bg-slate-50/60 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-extrabold text-indigo-600 block">
                            {item.referenceNo || item.id}
                          </span>
                          <h4 className="font-extrabold text-slate-800 text-sm truncate">
                            {item.customerName || 'Customer'}
                          </h4>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.motorcycle}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border flex-shrink-0 ${getStatusBadgeClass(
                            status
                          )}`}
                        >
                          {status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/70 text-[11px]">
                        <div>
                          <span className="text-slate-400 block font-semibold">Pickup</span>
                          <span className="font-bold text-slate-700">{item.pickupDate}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold">Return</span>
                          <span className="font-bold text-slate-700">{item.returnDate}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400 block font-semibold">Amount</span>
                          <span className="font-black text-slate-900">
                            {item.amount || '₱ 450'}
                          </span>
                        </div>
                      </div>

                      {status === 'Pending' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(item.id, 'Confirmed')}
                            className="flex-1 min-h-[40px] px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 font-bold rounded-xl text-xs active:scale-95"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(item.id, 'Cancelled')}
                            className="flex-1 min-h-[40px] px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold rounded-xl text-xs active:scale-95"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {status === 'Confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleStatusUpdate(item.id, 'Rented')}
                          className="w-full min-h-[40px] px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 font-bold rounded-xl text-xs active:scale-95"
                        >
                          Mark Rented
                        </button>
                      )}
                      {status === 'Rented' && (
                        <button
                          type="button"
                          onClick={() => handleStatusUpdate(item.id, 'Completed')}
                          className="w-full min-h-[40px] px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 font-bold rounded-xl text-xs active:scale-95"
                        >
                          Mark Returned
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-400">
                      <th className="py-3 px-4">ID / Ref #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Motorcycle</th>
                      <th className="py-3 px-4">Pickup</th>
                      <th className="py-3 px-4">Return</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-semibold text-slate-700 divide-y divide-slate-100">
                    {filteredReservations.map((item) => {
                      const status = item.status || 'Pending';
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 px-4 font-bold text-indigo-600">
                            {item.referenceNo || item.id}
                          </td>
                          <td className="py-4 px-4 font-bold text-slate-800">
                            {item.customerName || 'Customer'}
                          </td>
                          <td className="py-4 px-4 text-slate-600">{item.motorcycle}</td>
                          <td className="py-4 px-4 text-slate-500">{item.pickupDate}</td>
                          <td className="py-4 px-4 text-slate-500">{item.returnDate}</td>
                          <td className="py-4 px-4 font-black text-slate-800">
                            {item.amount || '₱ 450'}
                          </td>
                          <td className="py-4 px-4">
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-extrabold border ${getStatusBadgeClass(
                                status
                              )}`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-right space-x-2">
                            {status === 'Pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatusUpdate(item.id, 'Confirmed')}
                                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 font-bold rounded-xl text-xs"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusUpdate(item.id, 'Cancelled')}
                                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold rounded-xl text-xs"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {status === 'Confirmed' && (
                              <button
                                type="button"
                                onClick={() => handleStatusUpdate(item.id, 'Rented')}
                                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 font-bold rounded-xl text-xs"
                              >
                                Mark Rented
                              </button>
                            )}
                            {status === 'Rented' && (
                              <button
                                type="button"
                                onClick={() => handleStatusUpdate(item.id, 'Completed')}
                                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 font-bold rounded-xl text-xs"
                              >
                                Mark Returned
                              </button>
                            )}
                            {(status === 'Completed' ||
                              status === 'Returned' ||
                              status === 'Cancelled') && (
                              <span className="text-slate-400 font-normal italic">
                                No action needed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}