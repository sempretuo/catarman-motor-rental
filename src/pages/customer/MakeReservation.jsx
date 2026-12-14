const handleFinalSubmit = async () => {
    const reservationId = `RES-${Math.floor(100 + Math.random() * 900)}`;
    const systemRef = `CMR-${Math.floor(100000 + Math.random() * 900000)}`;
    const plateNumber = (selectedBike.plateNumber || selectedBike.plate_number || 'N/A').toUpperCase();
    const cleanGcashRef = paymentMethod === 'GCash' ? gcashRefNumber.trim().toUpperCase() : 'N/A (Cash)';
    const cleanSenderNumber = paymentMethod === 'GCash' ? gcashSenderNumber.trim() : '';
    const paymentVerificationStatus =
      paymentMethod === 'GCash' ? 'Pending Verification' : 'Cash on Pickup';
    const customerEmail = user.email || 'customer@gmail.com';
    const resolvedName = fullName || user.fullName || 'Customer';

    const newReservation = {
      id: reservationId,
      systemRef,
      system_ref: systemRef,
      gcashRefNumber: cleanGcashRef,
      gcash_ref_number: cleanGcashRef,
      gcashSenderNumber: cleanSenderNumber,
      gcash_sender_number: cleanSenderNumber,
      paymentVerificationStatus,
      payment_verification_status: paymentVerificationStatus,
      customerName: resolvedName,
      customer_name: resolvedName,
      email: customerEmail,
      customer_email: customerEmail,
      phone,
      motorcycle: selectedBike.name,
      motorcycle_name: selectedBike.name,
      plateNumber,
      plate_number: plateNumber,
      pickupDate,
      pickup_date: pickupDate,
      returnDate,
      return_date: returnDate,
      pickupTime,
      pickup_time: pickupTime,
      returnTime,
      return_time: returnTime,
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

    const existing = JSON.parse(localStorage.getItem('adminReservations')) || [];
    localStorage.setItem('adminReservations', JSON.stringify([newReservation, ...existing]));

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