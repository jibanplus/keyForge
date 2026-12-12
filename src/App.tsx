import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import Auth from '@/pages/Auth';
import ResetPassword from '@/pages/ResetPassword';
import AdminOverview from '@/pages/admin/AdminOverview';
import AdminProviders from '@/pages/admin/AdminProviders';
import AdminSellerFiles from '@/pages/admin/AdminSellerFiles';
import AdminUsers from '@/pages/admin/AdminUsers';
import AdminWithdrawals from '@/pages/admin/AdminWithdrawals';
import AdminPayouts from '@/pages/admin/AdminPayouts';
import SellerDashboard from '@/pages/seller/SellerDashboard';
import SellerFiles from '@/pages/seller/SellerFiles';
import SellerGcpConnect from '@/pages/seller/SellerGcpConnect';
import SellerWithdraw from '@/pages/seller/SellerWithdraw';
import SellerSupport from '@/pages/seller/SellerSupport';
import AdminSupport from '@/pages/admin/AdminSupport';
import type { ReactNode } from 'react';

const adminNav = [
  { to: '/admin', label: 'Overview' },
  { to: '/admin/files', label: 'Seller Files' },
  { to: '/admin/providers', label: 'JSON Providers' },
  { to: '/admin/users', label: 'Sellers' },
  { to: '/admin/withdrawals', label: 'Withdrawals' },
  { to: '/admin/payouts', label: 'Payouts' },
  { to: '/admin/support', label: 'Support' },
];

const sellerNav = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/files', label: 'My JSON Files' },
  { to: '/gcp', label: 'Connect GCP' },
  { to: '/withdraw', label: 'Withdraw' },
  { to: '/support', label: 'Support' },
];

function Shell({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!session) return <Auth />;
  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Setting up your account...
      </div>
    );
  }

  return <Layout nav={profile.role === 'admin' ? adminNav : sellerNav}>{children}</Layout>;
}

function AdminRoute({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  if (profile?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function SellerRoute({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  if (profile?.role === 'admin') return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

function Routed() {
  const { profile } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<Navigate to={profile?.role === 'admin' ? '/admin' : '/dashboard'} replace />} />

      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/admin" element={<AdminRoute><Shell><AdminOverview /></Shell></AdminRoute>} />
      <Route path="/admin/files" element={<AdminRoute><Shell><AdminSellerFiles /></Shell></AdminRoute>} />
      <Route path="/admin/providers" element={<AdminRoute><Shell><AdminProviders /></Shell></AdminRoute>} />
      <Route path="/admin/users" element={<AdminRoute><Shell><AdminUsers /></Shell></AdminRoute>} />
      <Route path="/admin/withdrawals" element={<AdminRoute><Shell><AdminWithdrawals /></Shell></AdminRoute>} />
      <Route path="/admin/payouts" element={<AdminRoute><Shell><AdminPayouts /></Shell></AdminRoute>} />
      <Route path="/admin/support" element={<AdminRoute><Shell><AdminSupport /></Shell></AdminRoute>} />

      <Route path="/dashboard" element={<SellerRoute><Shell><SellerDashboard /></Shell></SellerRoute>} />
      <Route path="/files" element={<SellerRoute><Shell><SellerFiles /></Shell></SellerRoute>} />
      <Route path="/gcp" element={<SellerRoute><Shell><SellerGcpConnect /></Shell></SellerRoute>} />
      <Route path="/withdraw" element={<SellerRoute><Shell><SellerWithdraw /></Shell></SellerRoute>} />
      <Route path="/support" element={<SellerRoute><Shell><SellerSupport /></Shell></SellerRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routed />
      </AuthProvider>
    </BrowserRouter>
  );
}
