import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import Auth from '@/pages/Auth';
import ResetPassword from '@/pages/ResetPassword';
import AdminOverview from '@/pages/admin/AdminOverview';
import AdminSellerFiles from '@/pages/admin/AdminSellerFiles';
import AdminUsers from '@/pages/admin/AdminUsers';
import AdminWithdrawals from '@/pages/admin/AdminWithdrawals';
import AdminPayouts from '@/pages/admin/AdminPayouts';
import SellerDashboard from '@/pages/seller/SellerDashboard';
import SellerFiles from '@/pages/seller/SellerFiles';
import SellerGcpConnect from '@/pages/seller/SellerGcpConnect';
import SellerWithdraw from '@/pages/seller/SellerWithdraw';
import SellerSupport from '@/pages/seller/SellerSupport';
import SellerTutorial from '@/pages/seller/SellerTutorial';
import SellerHistory from '@/pages/seller/SellerHistory';
import AdminSupport from '@/pages/admin/AdminSupport';
import AdminTutorial from '@/pages/admin/AdminTutorial';
import AdminUpdates from '@/pages/admin/AdminUpdates';
import type { ReactNode } from 'react';

const adminNav = [
  { to: '/admin', label: 'Overview' },
  { to: '/admin/files', label: 'Seller Files' },
  { to: '/admin/users', label: 'Sellers' },
  { to: '/admin/withdrawals', label: 'Withdrawals' },
  { to: '/admin/payouts', label: 'Payouts' },
  { to: '/admin/support', label: 'Support' },
  { to: '/admin/tutorial', label: 'Tutorial' },
  { to: '/admin/updates', label: 'Updates' },
];

const sellerNav = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/files', label: 'My JSON Files' },
  { to: '/gcp', label: 'Connect GCP' },
  { to: '/withdraw', label: 'Withdraw' },
  { to: '/support', label: 'Support' },
  { to: '/tutorial', label: 'Tutorial' },
  { to: '/history', label: 'History' },
];

function Shell({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!session) return <Auth />;
  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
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

      <Route path="/admin/users" element={<AdminRoute><Shell><AdminUsers /></Shell></AdminRoute>} />
      <Route path="/admin/withdrawals" element={<AdminRoute><Shell><AdminWithdrawals /></Shell></AdminRoute>} />
      <Route path="/admin/payouts" element={<AdminRoute><Shell><AdminPayouts /></Shell></AdminRoute>} />
      <Route path="/admin/support" element={<AdminRoute><Shell><AdminSupport /></Shell></AdminRoute>} />
      <Route path="/admin/tutorial" element={<AdminRoute><Shell><AdminTutorial /></Shell></AdminRoute>} />
      <Route path="/admin/updates" element={<AdminRoute><Shell><AdminUpdates /></Shell></AdminRoute>} />

      <Route path="/dashboard" element={<SellerRoute><Shell><SellerDashboard /></Shell></SellerRoute>} />
      <Route path="/files" element={<SellerRoute><Shell><SellerFiles /></Shell></SellerRoute>} />
      <Route path="/gcp" element={<SellerRoute><Shell><SellerGcpConnect /></Shell></SellerRoute>} />
      <Route path="/withdraw" element={<SellerRoute><Shell><SellerWithdraw /></Shell></SellerRoute>} />
      <Route path="/support" element={<SellerRoute><Shell><SellerSupport /></Shell></SellerRoute>} />
      <Route path="/tutorial" element={<SellerRoute><Shell><SellerTutorial /></Shell></SellerRoute>} />
      <Route path="/history" element={<SellerRoute><Shell><SellerHistory /></Shell></SellerRoute>} />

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
