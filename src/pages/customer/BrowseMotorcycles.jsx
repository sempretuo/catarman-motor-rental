import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomerSidebar from '../../components/CustomerSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export const DEFAULT_FLEET = [
  { id: 1, name: 'Honda Click 160', plateNumber: '742-ABC', category: 'scooter', power: '160 cc power', price: 450, status: 'Available', image: '/motorcycles/honda-click-160.jpg' },
  { id: 2, name: 'Yamaha NMAX 155', plateNumber: '819-DEF', category: 'maxi-scooter', power: '155 cc power', price: 900, status: 'Available', image: '/motorcycles/yamaha-nmax.jpg' },
  { id: 3, name: 'Honda XR 150 CC Trail', plateNumber: '504-GHI', category: 'sport', power: '149 cc power', price: 650, status: 'Available', image: '/motorcycles/honda-xr.jpg' },
  { id: 4, name: 'Kawasaki Ninja 250 SL', plateNumber: '928-JKL', category: 'sport', power: '250 cc power', price: 1000, status: 'Available', image: '/motorcycles/kawasaki-ninja.jpg' },
  { id: 5, name: 'Honda Click 125i', plateNumber: '361-MNO', category: 'scooter', power: '125 cc power', price: 450, status: 'Available', image: '/motorcycles/honda-click-125i.jpg' },
  { id: 6, name: 'Yamaha YBR 125', plateNumber: '675-PQR', category: 'motorcycles', power: '125 cc power', price: 700, status: 'Available', image: '/motorcycles/yamaha-ybr-125.jpg' },
];

const normalizeBike = (bike, idx = 0) => {
  const fallback = DEFAULT_FLEET[idx % DEFAULT_FLEET.length];
  return {
    ...fallback,
    ...bike,
    id: bike.id ?? fallback.id,
    name: bike.name || fallback.name,
    plateNumber: (
      bike.plateNumber ||
      bike.plate_number ||
      fallback.plateNumber ||
      'PENDING-PLATE'
    ).toUpperCase(),
    category: bike.category || fallback.category,
    power: bike.power || fallback.power,
    price: Number(bike.price ?? bike.daily_rate ?? fallback.price) || 450,
    status: bike.status || 'Available',
    image: bike.image || bike.image_url || fallback.image,
  };
};

export default function BrowseMotorcycles() {
  const navigate = useNavigate();
  const [fleet, setFleet] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('default');

  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem('fleetData'));
    const initialFleet =
      Array.isArray(stored) && stored.length > 0
        ? stored.map(normalizeBike)
        : DEFAULT_FLEET.map(normalizeBike);

    setFleet(initialFleet);
    localStorage.setItem('fleetData', JSON.stringify(initialFleet));

    const fetchFleetFromApi = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/motorcycles`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const normalizedDb = data.map(normalizeBike);
          setFleet(normalizedDb);
          localStorage.setItem('fleetData', JSON.stringify(normalizedDb));
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage fleet:', err);
      }
    };

    fetchFleetFromApi();
  }, []);

  const categories = ['All', 'Scooter', 'Maxi-Scooter', 'Sport', 'Motorcycles', 'Adventure Scooter'];

  const filteredFleet = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return fleet
      .filter((bike) => {
        const matchesCat =
          selectedCategory === 'All' ||
          bike.category?.toLowerCase() === selectedCategory.toLowerCase();
        if (!matchesCat) return false;
        if (!q) return true;

        return [bike.name, bike.plateNumber, bike.category, bike.power, bike.status]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        return 0;
      });
  }, [fleet, selectedCategory, searchQuery, sortBy]);

  const handleBookNow = (bike) => {
    localStorage.setItem('selectedBikeToBook', JSON.stringify(bike));
    navigate('/customer/make-reservation');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <CustomerSidebar />

      <main className="flex-1 px-4 pt-5 pb-24 sm:p-6 md:p-8 overflow-y-auto">
        <header className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Browse Motorcycle
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-1">
              Find your ride for Catarman
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search model, plate, cc..."
                aria-label="Search motorcycles"
                className="w-full min-h-[40px] pl-3.5 pr-8 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear motorcycle search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort motorcycles by rate"
              className="min-h-[40px] px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="default">Sort: Featured</option>
              <option value="price_asc">Rate: Low to High</option>
              <option value="price_desc">Rate: High to Low</option>
            </select>
          </div>
        </header>

        <div
          role="tablist"
          aria-label="Motorcycle categories"
          className="flex items-center gap-2 overflow-x-auto pb-2 mb-5 sm:mb-8 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(cat)}
                className={`flex-shrink-0 whitespace-nowrap min-h-[40px] px-4 sm:px-5 py-2 rounded-full text-xs font-extrabold transition-all active:scale-95 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                    : 'bg-white text-slate-600 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filteredFleet.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 sm:p-12 text-center text-slate-400 text-xs font-semibold border border-slate-200 max-w-4xl">
            No motorcycles found matching your search or category.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 max-w-6xl">
            {filteredFleet.map((bike) => (
              <article
                key={bike.id}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 flex flex-col justify-between hover:shadow-md transition-all"
              >
                <div>
                  <div className="h-40 sm:h-36 w-full flex items-center justify-center bg-slate-50 rounded-2xl mb-3.5 sm:mb-4 p-2">
                    <img
                      src={bike.image || '/motorcycles/honda-click-160.jpg'}
                      alt={bike.name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain"
                      onError={(e) => {
                        e.target.src = '/motorcycles/honda-click-160.jpg';
                      }}
                    />
                  </div>

                  <div className="flex justify-between items-start gap-2 mb-1">
                    <h2 className="font-extrabold text-slate-800 text-base sm:text-sm leading-snug">
                      {bike.name}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold flex-shrink-0 ${
                        bike.status === 'Available'
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                          : 'bg-amber-50 text-amber-600 border border-amber-200'
                      }`}
                    >
                      {bike.status}
                    </span>
                  </div>

                  <p className="text-xs sm:text-[11px] text-slate-400 capitalize mb-2">
                    {bike.category} · {bike.power}
                  </p>

                  <span className="inline-block text-[11px] sm:text-[10px] font-extrabold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-md border border-indigo-100 mb-3">
                    Plate: {bike.plateNumber || 'N/A'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3.5 sm:pt-4 border-t border-slate-100">
                  <div>
                    <span className="block sm:inline text-[11px] sm:text-xs text-slate-400 font-semibold">
                      Rate{' '}
                    </span>
                    <span className="font-black text-indigo-600 text-lg sm:text-base">
                      ₱{bike.price}
                    </span>
                    <span className="text-[11px] sm:text-[10px] text-slate-400">/day</span>
                  </div>

                  <button
                    disabled={bike.status !== 'Available'}
                    onClick={() => handleBookNow(bike)}
                    aria-label={`Rent ${bike.name}`}
                    className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                      bike.status === 'Available'
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-100'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    Rent Now
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}