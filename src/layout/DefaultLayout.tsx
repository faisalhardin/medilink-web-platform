import ColumnNav from "@components/NavColumn";
import { MobileNavHeader } from "@components/MobileNavHeader";
import Institution from "@pages/Institution";
import InventoryPage from "@pages/Inventory";
import ProductReplenishmentPage from "@pages/ProductReplenishment";
import JourneyBoard from "@pages/JourneyBoard";
import PatientPage from "@pages/Patient";
import PatientDetail from "@pages/PatientDetail";
import PatientRegistrationPage from "@pages/PatientRegistration";
import PatientVisitDetailPage from "@pages/PatientVisitDetail";
import DiagnosisPage from "@pages/Diagnosis";
import LegacyVisitRedirect from "@pages/LegacyVisitRedirect";
import EncounterPage from "@pages/Encounter";
import GoogleLogin from "@pages/GoogleLogin";
import TokenExpired from "@pages/TokenExpired";
import ProtectedRoute from "@components/ProtectedRoute";
import RecallPage from "@pages/Recall";
import StaffPage from "@pages/Staff";
import CompensationPage from "@pages/Compensation";
import Forbidden from "@pages/Forbidden";
import NotFound from "@pages/NotFound";
import { visitDetailPath, visitDiagnosisPath } from "@utils/visitPaths";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useState, useEffect, type ComponentType } from "react";

function DevInstitutionMock() {
  const [Page, setPage] = useState<ComponentType | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@pages/InstitutionMock").then((mod) => {
      if (!cancelled) setPage(() => mod.default);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return Page ? <Page /> : null;
}

function DevCheckoutDrawerDemo() {
  const [Page, setPage] = useState<ComponentType | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@pages/CheckoutDrawerDemo").then((mod) => {
      if (!cancelled) setPage(() => mod.default);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return Page ? <Page /> : null;
}
// import PatieVisitReg

const CompensationRedirect = () => {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/compensation/, '/payroll')}${search}`} replace />;
};

const DefaultLayout = () => {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  // Close mobile nav when window is resized to desktop size
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileNavOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <main className="flex w-full min-h-screen bg-gray-50">
      <ColumnNav isMobileNavOpen={isMobileNavOpen} setIsMobileNavOpen={setIsMobileNavOpen} />
      <div className="flex-1 overflow-x-hidden">
        <MobileNavHeader isMobileNavOpen={isMobileNavOpen} setIsMobileNavOpen={setIsMobileNavOpen} />

        <Routes>
          {/* Public routes - no authentication required */}
          <Route path="/login" element={<GoogleLogin />} />
          <Route path="/token-expired" element={<TokenExpired />} />

          {/* Protected routes - authentication required */}
          <Route path="/" element={
            <ProtectedRoute>
              <Navigate to="/institution" replace />
            </ProtectedRoute>
          } />
          <Route path="/institution" element={
            <ProtectedRoute>
              <Institution />
            </ProtectedRoute>
          } />
          {import.meta.env.DEV && (
            <Route path="/institution/mock" element={
              <ProtectedRoute>
                <DevInstitutionMock />
              </ProtectedRoute>
            } />
          )}
          {import.meta.env.DEV && (
            <Route path="/demo/checkout-drawer" element={<DevCheckoutDrawerDemo />} />
          )}
          <Route path="/patient" element={
            <ProtectedRoute>
              <PatientPage />
            </ProtectedRoute>
          } />
          <Route path="/patient-detail/:uuid" element={
            <ProtectedRoute>
              <PatientDetail />
            </ProtectedRoute>
          } />
          <Route path="/patient-registration" element={
            <ProtectedRoute>
              <PatientRegistrationPage />
            </ProtectedRoute>
          } />
          <Route path="/visits/:visitSerialNumber" element={
            <ProtectedRoute>
              <PatientVisitDetailPage />
            </ProtectedRoute>
          } />
          <Route path="/visits/:visitSerialNumber/diagnosis" element={
            <ProtectedRoute>
              <DiagnosisPage />
            </ProtectedRoute>
          } />
          <Route path="/patient-visit/:id" element={
            <ProtectedRoute>
              <LegacyVisitRedirect buildPath={visitDetailPath} />
            </ProtectedRoute>
          } />
          <Route path="/patient-visit/:id/diagnosis" element={
            <ProtectedRoute>
              <LegacyVisitRedirect buildPath={visitDiagnosisPath} />
            </ProtectedRoute>
          } />
          <Route path="/encounter/:id" element={
            <ProtectedRoute>
              <EncounterPage />
            </ProtectedRoute>
          } />
          <Route path="/journey-board/:boardID" element={
            <ProtectedRoute>
              <div className="flex h-[calc(100dvh-3.25rem)] min-h-0 flex-col lg:h-dvh">
                <JourneyBoard />
              </div>
            </ProtectedRoute>
          } />
          <Route path="/inventory" element={
            <ProtectedRoute>
              <InventoryPage />
            </ProtectedRoute>
          } />
          <Route path="/product-replenishment" element={
            <ProtectedRoute>
              <ProductReplenishmentPage />
            </ProtectedRoute>
          } />
          <Route path="/recall" element={
            <ProtectedRoute>
              <RecallPage />
            </ProtectedRoute>
          } />
          <Route path="/staff" element={
            <ProtectedRoute>
              <StaffPage />
            </ProtectedRoute>
          } />
          <Route path="/compensation/*" element={<CompensationRedirect />} />
          <Route path="/payroll/*" element={
            <ProtectedRoute>
              <CompensationPage />
            </ProtectedRoute>
          } />
          <Route path="/forbidden" element={<Forbidden />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
    </main>
  );
};

export default DefaultLayout;