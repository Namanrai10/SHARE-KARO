import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useAuth } from './context/AuthContext';
import AppLayout from './components/AppLayout';
import { FullPageLoader } from './components/UI';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/AuthPages').then((pages) => ({ default: pages.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((pages) => ({ default: pages.RegisterPage })));
const VerifyPage = lazy(() => import('./pages/AuthPages').then((pages) => ({ default: pages.VerifyPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((pages) => ({ default: pages.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((pages) => ({ default: pages.ResetPasswordPage })));
const DashboardPage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.DashboardPage })));
const BrowsePage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.BrowsePage })));
const ItemDetailPage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.ItemDetailPage })));
const AddItemPage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.AddItemPage })));
const SearchPage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.SearchPage })));
const ProfilePage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.ProfilePage })));
const MyItemsPage = lazy(() => import('./pages/MainPages').then((pages) => ({ default: pages.MyItemsPage })));
const RequestsPage = lazy(() => import('./pages/RequestPages').then((pages) => ({ default: pages.RequestsPage })));
const CheckoutPage = lazy(() => import('./pages/RequestPages').then((pages) => ({ default: pages.CheckoutPage })));
const PaymentsPage = lazy(() => import('./pages/RequestPages').then((pages) => ({ default: pages.PaymentsPage })));
const ReceiptPage = lazy(() => import('./pages/RequestPages').then((pages) => ({ default: pages.ReceiptPage })));
const EarningsPage = lazy(() => import('./pages/RequestPages').then((pages) => ({ default: pages.EarningsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <FullPageLoader />;
  return user ? children : <Navigate to="/login" replace />;
}

function App() {
  const { t } = useTranslation();
  const { user } = useAuth();
  document.title = `${t('brand')} · ${t('taglineHi')}`;
  return <>
    <Toaster position="top-right" toastOptions={{ duration: 3500, className: 'toast-card' }} />
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/app" replace /> : <LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-otp" element={<VerifyPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/" element={<Protected><AppLayout /></Protected>}>
          <Route path="app" element={<DashboardPage />} />
          <Route path="items" element={<BrowsePage />} />
          <Route path="items/new" element={<AddItemPage />} />
          <Route path="items/mine" element={<MyItemsPage />} />
          <Route path="items/:id" element={<ItemDetailPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="checkout/:requestId" element={<CheckoutPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="receipt/:id" element={<ReceiptPage />} />
          <Route path="earnings" element={<EarningsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="*" element={<Navigate to={user ? '/app' : '/'} replace />} />
      </Routes>
    </Suspense>
  </>;
}

export default App;
