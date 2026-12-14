import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export default function Login() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    const emailValue = formData.email.trim();

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailValue,
          password: formData.password,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data?.message || 'Invalid email or password.');
        setIsSubmitting(false);
        return;
      }

      const backendUser = data?.user || {};
      const token = data?.token || backendUser.token || '';
      const nameFromEmail = emailValue.split('@')[0] || 'Customer';
      const formattedName =
        nameFromEmail.charAt(0).toUpperCase() + nameFromEmail.slice(1);

      const sessionUser = {
        ...backendUser,
        id: backendUser.id ?? null,
        fullName: backendUser.fullName || backendUser.full_name || formattedName,
        email: backendUser.email || emailValue,
        phone: backendUser.phone || backendUser.phone_number || '09123456789',
        role: backendUser.role || 'customer',
        token,
      };

      localStorage.removeItem('adminToken');
      if (token) {
        localStorage.setItem('token', token);
      } else {
        localStorage.removeItem('token');
      }
      localStorage.setItem('currentUser', JSON.stringify(sessionUser));

      setIsSubmitting(false);
      navigate('/customer/dashboard');
      return;
    } catch (err) {
      console.warn('Backend API unreachable; using localStorage login:', err);
    }

    // Fallback when backend API is offline
    const storedCustomers = JSON.parse(localStorage.getItem('registeredCustomers')) || [];
    const matchedRegistered = storedCustomers.find(
      (c) => c.email?.toLowerCase() === emailValue.toLowerCase()
    );
    const storedUser = JSON.parse(localStorage.getItem('currentUser'));

    if (matchedRegistered) {
      localStorage.setItem(
        'currentUser',
        JSON.stringify({
          ...matchedRegistered,
          role: 'customer',
        })
      );
    } else if (!storedUser || storedUser.email?.toLowerCase() !== emailValue.toLowerCase()) {
      const nameFromEmail = emailValue.split('@')[0] || 'Customer';
      const formattedName =
        nameFromEmail.charAt(0).toUpperCase() + nameFromEmail.slice(1);

      localStorage.setItem(
        'currentUser',
        JSON.stringify({
          fullName: formattedName,
          email: emailValue,
          phone: '09123456789',
          role: 'customer',
        })
      );
    }

    localStorage.removeItem('adminToken');
    localStorage.removeItem('token');
    setIsSubmitting(false);
    navigate('/customer/dashboard');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="bg-white rounded-3xl shadow-xl overflow-hidden w-full max-w-4xl grid grid-cols-1 md:grid-cols-2">
        {/* Left Banner */}
        <div className="bg-indigo-600 p-10 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="space-y-8 z-10">
            <Link
              to="/"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 text-white transition-all"
            >
              ←
            </Link>
            <div className="flex items-center space-x-3">
              <img
                src="/transport.png"
                alt="Transport Icon"
                className="w-9 h-9 object-contain rounded-xl brightness-0 invert"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
              <div className="hidden bg-white text-indigo-600 p-2 rounded-xl font-bold text-xl items-center justify-center w-9 h-9">
                🛵
              </div>
              <span className="text-xl font-bold tracking-tight">CatarmanMoto</span>
            </div>
            <div className="pt-6">
              <h2 className="text-3xl font-extrabold leading-snug">
                Welcome back,
                <br />
                rider.
              </h2>
              <p className="mt-4 text-indigo-100 text-sm leading-relaxed">
                Your dashboard is waiting. Check your reservations, browse new motorcycles, and manage your profile.
              </p>
            </div>
          </div>
          <p className="text-xs text-indigo-200 z-10 mt-8">@2026 Catarman Motor Rental</p>
        </div>

        {/* Right Form */}
        <div className="p-10 flex flex-col justify-center">
          <h2 className="text-2xl font-extrabold text-slate-800">Sign in to your account</h2>
          <p className="text-sm text-slate-500 mt-1">
            New here?{' '}
            <Link to="/register" className="text-indigo-600 font-semibold hover:underline">
              Create an account
            </Link>
          </p>

          {errorMessage && (
            <div className="mt-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              ⚠️ {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-2">
                Email address
              </label>
              <input
                type="email"
                required
                placeholder="juan@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 text-sm"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-xs font-bold text-slate-600 uppercase">
                  Password
                </label>
                <a href="#forgot" className="text-xs font-semibold text-indigo-600 hover:underline">
                  Forgot Password?
                </a>
              </div>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 transition-all text-sm"
            >
              {isSubmitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}