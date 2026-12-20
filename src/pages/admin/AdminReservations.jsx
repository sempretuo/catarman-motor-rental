import React, { useState, useEffect } from 'react';
import AdminSidebar from '../../components/AdminSidebar';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const normalizeReservation = (r) => {
  const numericAmount =
    r.totalAmount ??
    r.total_amount ??
    parseInt((r.amount || '0').replace(/[^0-9]/g, ''), 10) ??
    0;

  const gcashScreenshot =
    r.gcashScreenshot || r.gcash_screenshot || r.receiptImage || '';
  const idImage =
    r.riderDetails?.idImage ||
    r.riderDetails?.id_image ||
    r.idImage ||
    r.id_image ||
    '';

  return {
    ...r,
    id: r.id,
    systemRef: r.systemRef || r.system_ref || '',
    gcashRefNumber: r.gcashRefNumber || r.gcash_ref_number || '',
    gcashScreenshot,
    idImage,
    paymentVerificationStatus:
      r.paymentVerificationStatus ||
      r.payment_verification_status ||
      ((r.paymentMethod || r.payment_method) === 'GCash'
        ? 'Pending Verification'
        : 'Cash on Pickup'),
    riderDetails: {
      fullName:
        r.riderDetails?.fullName ||
        r.customerName ||
        r.customer_name ||
        'Customer',
      email: r.riderDetails?.email || r.email || r.customer_email || '',
      phone: r.riderDetails?.phone || r.phone || '',
      idType: r.riderDetails?.idType || r.idType || r.id_type || 'Not provided',
      idImage,
      ocrText: r.riderDetails?.ocrText || r.ocrText || '',
      ocrDetectedName: r.riderDetails?.ocrDetectedName || r.ocrDetectedName || '',
    },
    customerName: r.customerName || r.customer_name || 'Customer',
    phone: r.phone || '',
    motorcycle: r.motorcycle || r.motorcycle_name || '',
    plateNumber: r.plateNumber || r.plate_number || '',
    pickupDate: r.pickupDate || r.pickup_date || '',
    returnDate: r.returnDate || r.return_date || '',
    pickupTime: r.pickupTime || r.pickup_time || '',
    returnTime: r.returnTime || r.return_time || '',
    paymentMethod: r.paymentMethod || r.payment_method || 'Cash',
    amount: r.amount || `₱ ${Number(numericAmount).toLocaleString()}`,
    status: r.status || 'Pending',
  };
};

function QrCodeBox({ value }) {
  const [QrComponent, setQrComponent] = useState(null);

  useEffect(() => {
    let active = true;
    import('qrcode.react')
      .then((mod) => {
        if (active) setQrComponent(() => mod.QRCodeSVG || mod.default);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (QrComponent) {
    const Comp = QrComponent;
    return <Comp value={value} size={96} />;
  }

  return (
    <div className="w-24 h-24 border border-slate-300 rounded-lg flex items-center justify-center text-[10px] font-bold text-slate-500 text-center p-1">
      QR: {value}
    </div>
  );
}

export default function AdminReservations() {
  const [reservations, setReservations] = useState([]);
  const [portalItem, setPortalItem] = useState(null);
  const [receiptItem, setReceiptItem] = useState(null);

  useEffect(() => {
    const localLoaded = (JSON.parse(localStorage.getItem('adminReservations')) || []).map(
      normalizeReservation
    );
    setReservations(localLoaded);

    const fetchReservations = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/reservations`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) {
          const normalizedDb = data.map(normalizeReservation);
          setReservations(normalizedDb);
          localStorage.setItem('adminReservations', JSON.stringify(normalizedDb));
        }
      } catch (err) {
        console.warn('Backend API unreachable; using localStorage reservations:', err);
      }
    };

    fetchReservations();
  }, []);

  const persistReservations = (updated) => {
    setReservations(updated);
    localStorage.setItem('adminReservations', JSON.stringify(updated));
  };

  const syncReservationToApi = async (id, payload) => {
    try {
      await fetch(`${API_BASE_URL}/api/reservations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('Backend API unreachable; kept update in localStorage:', err);
    }
  };

  const updateStatus = async (id, newStatus) => {
    const updated = reservations.map((r) =>
      r.id === id ? { ...r, status: newStatus } : r
    );
    persistReservations(updated);
    await syncReservationToApi(id, { status: newStatus });
  };

  const updateGcashVerification = async (id, verificationStatus) => {
    const updated = reservations.map((r) =>
      r.id === id ? { ...r, paymentVerificationStatus: verificationStatus } : r
    );
    persistReservations(updated);
    setPortalItem((prev) =>
      prev && prev.id === id ? { ...prev, paymentVerificationStatus: verificationStatus } : prev
    );
    await syncReservationToApi(id, {
      paymentVerificationStatus: verificationStatus,
      payment_verification_status: verificationStatus,
    });
  };

  const getStatusBadgeClass = (status) => {
    if (status === 'Pending') return 'bg-amber-100 text-amber-700';
    if (status === 'Confirmed') return 'bg-indigo-100 text-indigo-700';
    if (status === 'Rented') return 'bg-blue-100 text-blue-700';
    if (status === 'Completed') return 'bg-emerald-100 text-emerald-700';
    return 'bg-rose-100 text-rose-700';
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      <AdminSidebar />

      <main className="flex-1 px-4 pt-5 pb-12 sm:p-6 md:p-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 mb-5 sm:mb-8">
          <div>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Reservations
            </h1>
            <p className="text-slate-500 text-xs font-semibold mt-0.5 sm:mt-1">
              Catarman Motor Rental — Management System
            </p>
          </div>
        </header>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-6 max-w-6xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-400">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Rider</th>
                <th className="py-3 px-4">Motorcycle</th>
                <th className="py-3 px-4">Schedule</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="text-xs font-semibold text-slate-700 divide-y divide-slate-100">
              {reservations.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-4 px-4 font-bold text-indigo-600">{item.id}</td>
                  <td className="py-4 px-4 font-bold text-slate-800">{item.customerName}</td>
                  <td className="py-4 px-4">
                    <span className="block font-bold text-slate-800">{item.motorcycle}</span>
                    <span className="text-[10px] text-indigo-600">{item.plateNumber}</span>
                  </td>
                  <td className="py-4 px-4 text-slate-600">
                    <span className="block">{item.pickupDate} {item.pickupTime}</span>
                    <span className="text-[11px] text-slate-400">→ {item.returnDate} {item.returnTime}</span>
                  </td>
                  <td className="py-4 px-4 space-y-1">
                    <div className="text-[11px]">Ref: <strong>{item.systemRef || item.id}</strong></div>
                    <div className="text-[11px] text-sky-700">{item.paymentVerificationStatus}</div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setPortalItem(item)}
                        className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                      >
                        Rider Portal
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptItem(item)}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold"
                      >
                        Receipt
                      </button>
                    </div>
                  </td>
                  <td className="py-4 px-4 font-black text-slate-800">{item.amount}</td>
                  <td className="py-4 px-4">
                    <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${getStatusBadgeClass(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-4 px-4 space-x-1.5">
                    {item.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, 'Confirmed')}
                          className="px-2.5 py-1.5 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-xl text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, 'Rejected')}
                          className="px-2.5 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Complete Rider Verification Portal Modal */}
        {portalItem && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <div>
                  <h2 className="font-black text-slate-900 text-base">Rider Verification Portal</h2>
                  <p className="text-xs text-slate-500">
                    Ref: <strong>{portalItem.systemRef || portalItem.id}</strong> · GCash Ref:{' '}
                    <strong>{portalItem.gcashRefNumber || 'N/A'}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPortalItem(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Close ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-2xl">
                <div><strong>Name:</strong> {portalItem.riderDetails?.fullName || portalItem.customerName}</div>
                <div><strong>Phone:</strong> {portalItem.phone || 'N/A'}</div>
                <div><strong>Email:</strong> {portalItem.riderDetails?.email || 'N/A'}</div>
                <div><strong>ID Type:</strong> {portalItem.riderDetails?.idType || 'N/A'}</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-2xl p-3 space-y-2">
                  <p className="font-extrabold text-slate-700">ID Presented</p>
                  {portalItem.riderDetails?.idImage ? (
                    <img
                      src={portalItem.riderDetails.idImage}
                      alt="ID presented"
                      className="w-full h-40 object-contain rounded-xl bg-slate-50"
                    />
                  ) : (
                    <p className="text-slate-400">No ID image uploaded.</p>
                  )}
                  {portalItem.riderDetails?.ocrText && (
                    <pre className="text-[10px] bg-slate-50 p-2 rounded-lg whitespace-pre-wrap max-h-28 overflow-y-auto">
                      {portalItem.riderDetails.ocrText}
                    </pre>
                  )}
                </div>

                <div className="border border-slate-200 rounded-2xl p-3 space-y-2">
                  <p className="font-extrabold text-slate-700">GCash Screenshot</p>
                  {portalItem.gcashScreenshot ? (
                    <img
                      src={portalItem.gcashScreenshot}
                      alt="GCash screenshot"
                      className="w-full h-40 object-contain rounded-xl bg-slate-50"
                    />
                  ) : (
                    <p className="text-slate-400">No GCash screenshot uploaded.</p>
                  )}
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => updateGcashVerification(portalItem.id, 'Verified (Matched)')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs"
                    >
                      ✓ Verify GCash
                    </button>
                    <button
                      type="button"
                      onClick={() => updateGcashVerification(portalItem.id, 'Mismatch / Flagged')}
                      className="flex-1 py-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs"
                    >
                      Flag
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Printable Invoice / Receipt Modal with QR */}
        {receiptItem && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-start border-b border-dashed border-slate-300 pb-3">
                <div>
                  <h2 className="font-black text-slate-900 text-base">CatarmanMoto Invoice</h2>
                  <p className="text-xs text-slate-500">Ref: {receiptItem.systemRef || receiptItem.id}</p>
                </div>
                <QrCodeBox value={receiptItem.systemRef || receiptItem.id} />
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Rider:</span><strong>{receiptItem.customerName}</strong></div>
                <div className="flex justify-between"><span>Motorcycle:</span><strong>{receiptItem.motorcycle} ({receiptItem.plateNumber})</strong></div>
                <div className="flex justify-between"><span>Schedule:</span><strong>{receiptItem.pickupDate} → {receiptItem.returnDate}</strong></div>
                <div className="flex justify-between"><span>Payment:</span><strong>{receiptItem.paymentMethod}</strong></div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                  <strong>Total:</strong><strong className="text-indigo-600">{receiptItem.amount}</strong>
                </div>
              </div>

              <div className="flex gap-2 pt-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs"
                >
                  Save / Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptItem(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}