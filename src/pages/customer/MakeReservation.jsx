import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomerSidebar from '../../components/CustomerSidebar';

export const DEFAULT_FLEET = [
  { id: 1, name: 'Honda Click 160', plateNumber: '742-ABC', category: 'scooter', power: '160 cc power', price: 450, status: 'Available', image: '/motorcycles/honda-click-160.jpg' },
  { id: 2, name: 'Yamaha NMAX 155', plateNumber: '819-DEF', category: 'maxi-scooter', power: '155 cc power', price: 900, status: 'Available', image: '/motorcycles/yamaha-nmax.jpg' },
  { id: 3, name: 'Honda XR 150 CC Trail', plateNumber: '504-GHI', category: 'sport', power: '149 cc power', price: 650, status: 'Available', image: '/motorcycles/honda-xr.jpg' },
  { id: 4, name: 'Kawasaki Ninja 250 SL', plateNumber: '928-JKL', category: 'sport', power: '250 cc power', price: 1000, status: 'Available', image: '/motorcycles/kawasaki-ninja.jpg' },
  { id: 5, name: 'Honda Click 125i', plateNumber: '361-MNO', category: 'scooter', power: '125 cc power', price: 450, status: 'Available', image: '/motorcycles/honda-click-125i.jpg' },
  { id: 6, name: 'Yamaha YBR 125', plateNumber: '675-PQR', category: 'motorcycles', power: '125 cc power', price: 700, status: 'Available', image: '/motorcycles/yamaha-ybr-125.jpg' },
];

const RESERVATION_FEE = 150;
const SECURITY_DEPOSIT = 500;
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const formatTime12h = (hhmm) => {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${period}`;
};

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const compressImageFile = async (file, maxDimension = 1024, quality = 0.72) => {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined') return rawDataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
};

const extractLikelyNameFromOcr = (text) => {
  const lines = (text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && /[A-Za-z]{2,}/.test(l));
  const ignored = /(republic|philippines|driver|license|identification|land|transportation|birth|address|nationality|republic of)/i;
  return lines.find((l) => !ignored.test(l)) || '';
};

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

export default function MakeReservation() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState(null);

  const [fleet, setFleet] = useState([]);
  const [user, setUser] = useState({ fullName: '', email: '', phone: '' });

  const [selectedBike, setSelectedBike] = useState(null);
  const [pickupDate, setPickupDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupTime, setPickupTime] = useState('10:00');
  const [returnTime, setReturnTime] = useState('10:00');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [gcashRefNumber, setGcashRefNumber] = useState('');
  const [gcashSenderNumber, setGcashSenderNumber] = useState('');
  const [gcashScreenshot, setGcashScreenshot] = useState('');
  const [gcashScreenshotName, setGcashScreenshotName] = useState('');

  // ID + OCR state
  const [idType, setIdType] = useState("Driver's License");
  const [idImage, setIdImage] = useState('');
  const [idImageName, setIdImageName] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrDetectedName, setOcrDetectedName] = useState('');
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');

  const [notes, setNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('currentUser'));
    if (storedUser) {
      setUser(storedUser);
      setFullName(storedUser.fullName || '');
      setPhone(storedUser.phone || '');
    }

    const storedFleet = JSON.parse(localStorage.getItem('fleetData'));
    const initialFleet =
      Array.isArray(storedFleet) && storedFleet.length > 0
        ? storedFleet.map(normalizeBike)
        : DEFAULT_FLEET.map(normalizeBike);

    setFleet(initialFleet);

    const bikeToBook = JSON.parse(localStorage.getItem('selectedBikeToBook'));
    const normalizedPreselected = bikeToBook ? normalizeBike(bikeToBook) : null;
    if (normalizedPreselected) {
      setSelectedBike(normalizedPreselected);
      localStorage.removeItem('selectedBikeToBook');
    } else if (initialFleet.length > 0) {
      setSelectedBike(initialFleet[0]);
    }

    const fetchLatestFleet = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/motorcycles`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const normalizedDb = data.map(normalizeBike);
          setFleet(normalizedDb);
          localStorage.setItem('fleetData', JSON.stringify(normalizedDb));

          setSelectedBike((prev) => {
            if (!prev) return normalizedDb[0];
            const refreshed = normalizedDb.find(
              (b) => String(b.id) === String(prev.id) || b.name === prev.name
            );
            return refreshed || prev;
          });
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage fleet:', err);
      }
    };

    fetchLatestFleet();
  }, []);

  const handleGcashUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    try {
      const compressedDataUrl = await compressImageFile(file, 1024, 0.72);
      setGcashScreenshot(compressedDataUrl);
      setGcashScreenshotName(file.name);
    } catch {
      setErrorMessage('Could not read GCash screenshot file.');
    }
  };

  const handleIdUploadAndOcr = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    setOcrStatus('');
    setOcrText('');
    setOcrDetectedName('');

    try {
      const compressedDataUrl = await compressImageFile(file, 1280, 0.78);
      setIdImage(compressedDataUrl);
      setIdImageName(file.name);

      setIsScanningOcr(true);
      setOcrStatus('Scanning ID with OCR...');

      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(compressedDataUrl);
      await worker.terminate();

      const cleaned = (data?.text || '').trim();
      setOcrText(cleaned);
      const guessedName = extractLikelyNameFromOcr(cleaned);
      setOcrDetectedName(guessedName);
      setOcrStatus(cleaned ? 'ID scanned successfully.' : 'No clear text detected; enter details manually.');
    } catch (err) {
      console.warn('OCR scan failed:', err);
      setOcrStatus('OCR unavailable in this environment; ID image is still attached.');
    } finally {
      setIsScanningOcr(false);
    }
  };

  const calculatePricing = () => {
    const dailyRate = Number(selectedBike?.price ?? selectedBike?.daily_rate) || 450;
    let days = 1;
    if (pickupDate && returnDate && selectedBike) {
      const start = new Date(pickupDate);
      const end = new Date(returnDate);
      const diffTime = Math.abs(end - start);
      days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
    }
    const rentalSubtotal = days * dailyRate;
    const total = rentalSubtotal + RESERVATION_FEE + SECURITY_DEPOSIT;
    return {
      days,
      dailyRate,
      rentalSubtotal,
      reservationFee: RESERVATION_FEE,
      securityDeposit: SECURITY_DEPOSIT,
      total,
    };
  };

  const { days, dailyRate, rentalSubtotal, reservationFee, securityDeposit, total } = calculatePricing();

  const handleFinalSubmit = async () => {
    const reservationId = `RES-${Math.floor(100 + Math.random() * 900)}`;
    const systemRef = `CMR-${Math.floor(100000 + Math.random() * 900000)}`;
    const plateNumber = (selectedBike?.plateNumber || selectedBike?.plate_number || 'N/A').toUpperCase();
    const cleanGcashRef = paymentMethod === 'GCash' ? gcashRefNumber.trim().toUpperCase() : 'N/A (Cash)';
    const cleanSenderNumber = paymentMethod === 'GCash' ? gcashSenderNumber.trim() : '';
    const paymentVerificationStatus =
      paymentMethod === 'GCash' ? 'Pending Verification' : 'Cash on Pickup';
    const customerEmail = user?.email || 'customer@gmail.com';
    const resolvedName = fullName || user?.fullName || 'Customer';
    const formattedPickupTime = formatTime12h(pickupTime);
    const formattedReturnTime = formatTime12h(returnTime);
    const finalGcashScreenshot = paymentMethod === 'GCash' ? gcashScreenshot : '';

    const newReservation = {
      id: reservationId,
      systemRef,
      system_ref: systemRef,
      gcashRefNumber: cleanGcashRef,
      gcash_ref_number: cleanGcashRef,
      gcashSenderNumber: cleanSenderNumber,
      gcash_sender_number: cleanSenderNumber,
      gcashScreenshot: finalGcashScreenshot,
      gcash_screenshot: finalGcashScreenshot,
      gcashScreenshotName: paymentMethod === 'GCash' ? gcashScreenshotName : '',
      idImage,
      id_image: idImage,
      paymentVerificationStatus,
      payment_verification_status: paymentVerificationStatus,
      riderDetails: {
        fullName: resolvedName,
        email: customerEmail,
        phone,
        idType,
        idImage,
        id_image: idImage,
        idImageName,
        ocrText,
        ocrDetectedName,
      },
      customerName: resolvedName,
      customer_name: resolvedName,
      email: customerEmail,
      customer_email: customerEmail,
      phone,
      motorcycle: selectedBike?.name || 'Motorcycle',
      motorcycle_name: selectedBike?.name || 'Motorcycle',
      plateNumber,
      plate_number: plateNumber,
      pickupDate,
      pickup_date: pickupDate,
      returnDate,
      return_date: returnDate,
      pickupTime: formattedPickupTime,
      pickup_time: formattedPickupTime,
      returnTime: formattedReturnTime,
      return_time: formattedReturnTime,
      paymentMethod,
      payment_method: paymentMethod,
      dailyRate,
      daily_rate: dailyRate,
      days,
      rentalSubtotal,
      rental_subtotal: rentalSubtotal,
      reservationFee,
      reservation_fee: reservationFee,
      securityDeposit,
      security_deposit: securityDeposit,
      depositStatus: 'Held',
      deposit_status: 'Held',
      refundAmount: 0,
      refund_amount: 0,
      totalAmount: total,
      total_amount: total,
      notes,
      amount: `₱ ${total.toLocaleString()}`,
      status: 'Pending',
    };

    const existing = JSON.parse(localStorage.getItem('adminReservations') || '[]');
    try {
      localStorage.setItem('adminReservations', JSON.stringify([newReservation, ...existing]));
    } catch (err) {
      console.warn('localStorage quota reached with images; saving lightweight fallback:', err);
      const lightweightReservation = {
        ...newReservation,
        gcashScreenshot: '',
        gcash_screenshot: '',
        idImage: '',
        id_image: '',
        riderDetails: {
          ...newReservation.riderDetails,
          idImage: '',
          id_image: '',
        },
      };
      try {
        localStorage.setItem(
          'adminReservations',
          JSON.stringify([lightweightReservation, ...existing])
        );
      } catch {
        // Ignore if localStorage is completely full
      }
    }

    const storedUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
    const authToken =
      localStorage.getItem('token') ||
      storedUser?.token ||
      localStorage.getItem('adminToken') ||
      '';

    const headers = {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/reservations`, {
        method: 'POST',
        headers,
        body: JSON.stringify(newReservation),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.warn('Reservation API returned non-OK status:', res.status, errData?.message);
      }
    } catch (err) {
      console.warn('Backend API unreachable; reservation saved in localStorage:', err);
    }

    setSubmittedData(newReservation);
    setIsSubmitted(true);
  };

  const handleNextStep = () => {
    setErrorMessage('');
    if (step === 1) {
      if (!selectedBike) {
        setErrorMessage('Please select a motorcycle.');
        return;
      }
      if (selectedBike.status !== 'Available') {
        setErrorMessage(`This motorcycle is currently under ${selectedBike.status} and cannot be reserved.`);
        return;
      }
    }
    if (step === 2 && (!pickupDate || !returnDate)) {
      setErrorMessage('Please select both pickup and return dates to check availability.');
      return;
    }
    if (step === 3) {
      if (!fullName || !phone) {
        setErrorMessage('Please enter your full name and phone number.');
        return;
      }
      if (paymentMethod === 'GCash' && gcashRefNumber.trim().length < 6) {
        setErrorMessage('Please enter a valid GCash Reference Number (at least 6 characters).');
        return;
      }
    }
    setStep((prev) => prev + 1);
  };

  const stepsList = [
    { num: 1, label: 'Motorcycle' },
    { num: 2, label: 'Dates' },
    { num: 3, label: 'Details' },
    { num: 4, label: 'Review' },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <CustomerSidebar />

      <main className="flex-1 px-4 pt-5 pb-24 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3.5 mb-5 sm:mb-6">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Make Reservation
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5 sm:mt-1">
              Welcome back, {user.fullName || 'Customer'}!
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsSubmitted(false);
              setSubmittedData(null);
              setStep(1);
            }}
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 transition-all active:scale-[0.98] text-xs"
          >
            + New Reservation
          </button>
        </header>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 md:p-8 max-w-4xl mx-auto">
          {isSubmitted ? (
            <div className="py-6 sm:py-8 text-center max-w-lg mx-auto space-y-6">
              <div className="w-16 h-16 bg-emerald-500 text-white rounded-full flex items-center justify-center text-3xl mx-auto shadow-lg shadow-emerald-200">
                ✓
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                  Reservation Submitted!
                </h2>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Your reservation is now{' '}
                  <span className="font-extrabold text-amber-500">Pending</span> and awaiting admin approval.
                </p>
              </div>
              <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl border border-slate-200 space-y-2.5 text-xs text-left">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">System Ref</span>
                  <span className="font-extrabold text-slate-800 text-right">{submittedData?.systemRef}</span>
                </div>
                {submittedData?.paymentMethod === 'GCash' && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400 font-semibold">GCash Ref No.</span>
                    <span className="font-extrabold text-sky-700 text-right">{submittedData?.gcashRefNumber}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">Motorcycle</span>
                  <span className="font-bold text-slate-800 text-right">
                    {submittedData?.motorcycle} ({submittedData?.plateNumber})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">Pickup</span>
                  <span className="font-bold text-slate-800 text-right">
                    {submittedData?.pickupDate} · {submittedData?.pickupTime}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">Return</span>
                  <span className="font-bold text-slate-800 text-right">
                    {submittedData?.returnDate} · {submittedData?.returnTime}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-2.5 border-t border-slate-200">
                  <span className="text-slate-400 font-semibold">Total Payable</span>
                  <span className="font-black text-indigo-600 text-sm">{submittedData?.amount}</span>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => navigate('/customer/my-reservations')}
                  className="min-h-[44px] px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 text-xs transition-all active:scale-95 w-full sm:w-auto"
                >
                  View My Reservations
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-6 sm:mb-8 pb-2 overflow-x-auto gap-2 text-[11px] sm:text-xs font-bold text-slate-400 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {stepsList.map((s, idx) => {
                  const isDone = step > s.num;
                  const isCurrent = step === s.num;
                  return (
                    <React.Fragment key={s.num}>
                      <div className={`flex items-center gap-1.5 sm:gap-2 flex-shrink-0 ${step >= s.num ? 'text-indigo-600' : ''}`}>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] ${
                            isDone ? 'bg-emerald-500' : isCurrent ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                        >
                          {isDone ? '✓' : s.num}
                        </span>
                        <span>{s.label}</span>
                      </div>
                      {idx < stepsList.length - 1 && (
                        <div className="flex-1 min-w-[16px] max-w-[64px] h-0.5 bg-slate-200" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {errorMessage && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3.5 rounded-xl mb-5 sm:mb-6">
                  ⚠️ {errorMessage}
                </div>
              )}

              {step === 1 && (
                <div>
                  <h2 className="font-extrabold text-slate-800 text-sm mb-4">Select a Motorcycle</h2>
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {fleet.map((bike) => {
                      const isSelected = selectedBike?.id === bike.id;
                      const isAvailable = bike.status === 'Available';
                      return (
                        <div
                          key={bike.id}
                          onClick={() => isAvailable && setSelectedBike(bike)}
                          className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                            !isAvailable
                              ? 'opacity-60 bg-slate-50 cursor-not-allowed border-slate-200'
                              : isSelected
                              ? 'border-indigo-600 bg-indigo-50/30 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                            <img
                              src={bike.image || '/motorcycles/honda-click-160.jpg'}
                              alt={bike.name}
                              className="w-14 h-11 sm:w-16 sm:h-12 object-contain flex-shrink-0"
                              onError={(e) => {
                                e.target.src = '/motorcycles/honda-click-160.jpg';
                              }}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-bold text-slate-800 text-sm truncate">{bike.name}</h3>
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 text-[10px] font-extrabold">
                                  Plate: {bike.plateNumber || 'N/A'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 capitalize truncate mt-0.5">
                                {bike.category} · {bike.power}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 sm:gap-4 flex-shrink-0">
                            <div className="text-right">
                              <span className="font-black text-indigo-600 text-sm">₱{bike.price}</span>
                              <span className="block sm:inline text-[10px] text-slate-400 font-medium">/day</span>
                            </div>
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center border text-xs ${
                                isSelected ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300'
                              }`}
                            >
                              {isSelected && '✓'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="w-full sm:w-auto min-h-[44px] px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md text-xs transition-all active:scale-95"
                    >
                      Continue to Dates →
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm mb-4">Choose Your Dates</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5 sm:mb-6">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 uppercase mb-2">
                        Pickup Date
                      </label>
                      <input
                        type="date"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-xs font-medium bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 uppercase mb-2">
                        Return Date
                      </label>
                      <input
                        type="date"
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-xs font-medium bg-white"
                      />
                    </div>
                  </div>
                  <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl text-xs active:scale-95"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="w-full sm:w-auto min-h-[44px] px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md active:scale-95"
                    >
                      Continue to Form →
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm mb-4">Reservation Details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 text-xs font-bold text-slate-700">
                    <div>
                      <label className="block uppercase text-[10px] text-slate-400 mb-1.5">Full Name</label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-[10px] text-slate-400 mb-1.5">Phone Number</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09123456789"
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-[10px] text-slate-400 mb-1.5">
                        Pickup Time ({formatTime12h(pickupTime)})
                      </label>
                      <input
                        type="time"
                        step="900"
                        value={pickupTime}
                        onChange={(e) => setPickupTime(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal"
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-[10px] text-slate-400 mb-1.5">
                        Return Time ({formatTime12h(returnTime)})
                      </label>
                      <input
                        type="time"
                        step="900"
                        value={returnTime}
                        onChange={(e) => setReturnTime(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal"
                      />
                    </div>
                  </div>

                  {/* Valid ID + OCR Scanner */}
                  <div className="mb-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800 uppercase text-[10px]">
                        Rider Valid ID &amp; OCR Scanner
                      </span>
                      <select
                        value={idType}
                        onChange={(e) => setIdType(e.target.value)}
                        className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                      >
                        <option value="Driver's License">Driver&apos;s License</option>
                        <option value="National ID (PhilSys)">National ID (PhilSys)</option>
                        <option value="UMID">UMID</option>
                        <option value="Passport">Passport</option>
                      </select>
                    </div>

                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleIdUploadAndOcr}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                    />

                    {ocrStatus && (
                      <p className="text-[11px] font-semibold text-indigo-700">
                        {isScanningOcr ? '⏳ ' : '📄 '}
                        {ocrStatus}
                      </p>
                    )}

                    {idImage && (
                      <div className="flex flex-col sm:flex-row gap-3 items-start">
                        <img
                          src={idImage}
                          alt="Uploaded Valid ID"
                          className="w-32 h-20 object-cover rounded-xl border border-slate-200 bg-white"
                        />
                        <div className="flex-1 space-y-1.5">
                          {ocrDetectedName && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-slate-600">
                                Detected: <strong className="text-slate-900">{ocrDetectedName}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => setFullName(ocrDetectedName)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                              >
                                Use Name
                              </button>
                            </div>
                          )}
                          {ocrText && (
                            <pre className="max-h-24 overflow-y-auto p-2 rounded-lg bg-white border border-slate-200 text-[10px] text-slate-600 whitespace-pre-wrap">
                              {ocrText}
                            </pre>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mb-4 text-xs font-bold text-slate-700">
                    <label className="block uppercase text-[10px] text-slate-400 mb-1.5">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal"
                    >
                      <option value="Cash">Cash on Pickup</option>
                      <option value="GCash">GCash</option>
                    </select>
                  </div>

                  {paymentMethod === 'GCash' && (
                    <div className="mb-4 p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="font-extrabold text-sky-900 uppercase text-[10px]">
                          GCash Payment Verification
                        </span>
                        <span className="text-[11px] text-sky-700 font-semibold">
                          Send ₱{total.toLocaleString()} to CatarmanMoto GCash: 0917-555-0194
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block uppercase text-[10px] text-slate-500 font-bold mb-1">
                            GCash Reference No.
                          </label>
                          <input
                            type="text"
                            value={gcashRefNumber}
                            onChange={(e) => setGcashRefNumber(e.target.value.toUpperCase())}
                            placeholder="e.g. 9012 345 678901"
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-800 uppercase"
                          />
                        </div>

                        <div>
                          <label className="block uppercase text-[10px] text-slate-500 font-bold mb-1">
                            Sender GCash Mobile No.
                          </label>
                          <input
                            type="tel"
                            value={gcashSenderNumber}
                            onChange={(e) => setGcashSenderNumber(e.target.value)}
                            placeholder="09171234567"
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-normal text-slate-800"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block uppercase text-[10px] text-slate-500 font-bold mb-1">
                          GCash Receipt Screenshot
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleGcashUpload}
                          className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-sky-100 file:text-sky-800 hover:file:bg-sky-200"
                        />
                        {gcashScreenshot && (
                          <img
                            src={gcashScreenshot}
                            alt="GCash Receipt Preview"
                            className="mt-2 w-36 h-24 object-cover rounded-xl border border-sky-200 bg-white"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mb-6 text-xs font-bold text-slate-700">
                    <label className="block uppercase text-[10px] text-slate-400 mb-1.5">
                      Additional Notes (optional)
                    </label>
                    <textarea
                      rows="3"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Any special requests or notes..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white font-normal resize-none"
                    />
                  </div>

                  <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl text-xs active:scale-95"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="w-full sm:w-auto min-h-[44px] px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md active:scale-95"
                    >
                      Review Reservation →
                    </button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm mb-4">Review Reservation</h3>
                  <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl border border-slate-200 space-y-3 text-xs mb-6">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Customer</span>
                      <span className="font-bold text-slate-800 text-right">{fullName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Valid ID</span>
                      <span className="font-bold text-slate-800 text-right">
                        {idType} {idImageName ? `(${idImageName})` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Pickup</span>
                      <span className="font-bold text-slate-800 text-right">
                        {pickupDate} ({formatTime12h(pickupTime)})
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Return</span>
                      <span className="font-bold text-slate-800 text-right">
                        {returnDate} ({formatTime12h(returnTime)})
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Payment Method</span>
                      <span className="font-bold text-indigo-600 text-right">{paymentMethod}</span>
                    </div>
                    <div className="border-t border-slate-200 pt-3 flex justify-between gap-2 text-sm">
                      <span className="font-bold text-slate-800">Total Amount</span>
                      <span className="font-black text-indigo-600">₱ {total.toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl text-xs active:scale-95"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleFinalSubmit}
                      className="w-full sm:w-auto min-h-[44px] px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-200 transition-all active:scale-95"
                    >
                      Submit Reservation ✓
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}