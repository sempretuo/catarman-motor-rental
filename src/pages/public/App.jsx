import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Public Pages
import Home from './pages/public/Home';
import Login from './pages/public/Login';
import Register from './pages/public/Register';
import AdminLogin from './pages/public/AdminLogin';

// Customer Pages
import CustomerDashboard from './pages/customer/CustomerDashboard';
import BrowseMotorcycles from './pages/customer/BrowseMotorcycles';
import MakeReservation from './pages/customer/MakeReservation';
import MyReservations from './pages/customer/MyReservations';
import RentalHistory from './pages/customer/RentalHistory';
import MyProfile from './pages/customer/MyProfile';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminMotorcycles from './pages/admin/AdminMotorcycles';
import AdminReservations from './pages/admin/AdminReservations';
import AdminCustomers from './pages/admin/AdminCustomers';
import AdminPayments from './pages/admin/AdminPayments';
import AdminRentalReturn from './pages/admin/AdminRentalReturn';
import AdminReports from './pages/admin/AdminReports';
import AdminGpsMonitoring from './pages/admin/AdminGpsMonitoring';

function parseStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('currentUser'));
  } catch {
    return null;
  }
}

// Protected Route Guard
function ProtectedRoute({ children, allowedRole }) {
  const currentUser = parseStoredUser();
  const adminToken = localStorage.getItem('adminToken');
  const userToken = localStorage.getItem('token');

  if (allowedRole === 'admin') {
    const hasAdminSession =
      Boolean(adminToken && adminToken !== 'false') ||
      currentUser?.role === 'admin';
    if (!hasAdminSession) {
      return <Navigate to="/admin/login" replace />;
    }
  }

  if (allowedRole === 'customer') {
    const hasCustomerSession = Boolean(currentUser || userToken);
    if (!hasCustomerSession) {
      return <Navigate to="/login" replace />;
    }
  }

  return children;
}

export default function App() {
  return (
    <Router>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Protected Customer Routes */}
        <Route
          path="/customer/dashboard"
          element={
            <ProtectedRoute allowedRole="customer">
              <CustomerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/browse"
          element={
            <ProtectedRoute allowedRole="customer">
              <BrowseMotorcycles />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/make-reservation"
          element={
            <ProtectedRoute allowedRole="customer">
              <MakeReservation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/my-reservations"
          element={
            <ProtectedRoute allowedRole="customer">
              <MyReservations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/rental-history"
          element={
            <ProtectedRoute allowedRole="customer">
              <RentalHistory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/my-profile"
          element={
            <ProtectedRoute allowedRole="customer">
              <MyProfile />
            </ProtectedRoute>
          }
        />

        {/* Protected Admin Routes */}
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/motorcycles"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminMotorcycles />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reservations"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminReservations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/customers"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminCustomers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/payments"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminPayments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rental-return"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminRentalReturn />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminReports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/gps-monitoring"
          element={
            <ProtectedRoute allowedRole="admin">
              <AdminGpsMonitoring />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}