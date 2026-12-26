import React, { useState, useEffect } from 'react';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import { TopBar } from './components/layout/TopBar';
import { Sidebar } from './components/layout/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { AppointmentsView } from './components/appointments/AppointmentsView.tsx';
import { RemindersHubView } from './components/reminders/RemindersHubView';
import { PatientDirectoryView } from './components/patients/PatientDirectoryView';
import { FinanceView } from './components/finance/FinanceView';
import { ServicesView } from './components/services/ServicesView';
import { SettingsView } from './components/settings/SettingsView';
import { ExcelImportView } from './components/import/ExcelImportView';
import { OverdueFollowupsView } from './components/dashboard/OverdueFollowupsView';
import { NewWalkInModal } from './components/modals/NewWalkInModal';
import { ConvertWalkInModal } from './components/modals/ConvertWalkInModal';

import { LoginPage } from './components/auth/LoginPage';
import { DoctorSecretaryAuditView } from './components/doctor/DoctorSecretaryAuditView';
import { authApi, type AuthUser } from './services/api';

import { GlobalSearchModal } from './components/modals/GlobalSearchModal';
import { NewAppointmentModal } from './components/modals/NewAppointmentModal';
import { QuickCheckoutModal } from './components/modals/QuickCheckoutModal';
import { PaymentCollectionModal } from './components/modals/PaymentCollectionModal';
import { FollowUpResultModal } from './components/modals/FollowUpResultModal';
import { NewPatientModal } from './components/modals/NewPatientModal';
import { NewExpenseModal } from './components/modals/NewExpenseModal';
import { CancelAppointmentModal } from './components/modals/CancelAppointmentModal';
import { NewDepositModal } from './components/modals/NewDepositModal';
import { PatientDetailModal } from './components/patients/PatientDetailModal';
import { StandalonePatientProfileView } from './components/patients/StandalonePatientProfileView';
import { ColorTestLab } from './components/dashboard/ColorTestLab';
import { AnimationTestLab } from './components/dashboard/AnimationTestLab';
import { DepositDetailModal } from './components/modals/DepositDetailModal';
import { RouteNotFoundView } from './components/common/RouteNotFoundView';
import { GlobalClickRipple } from './components/common/GlobalClickRipple';
import { GlobalHoverCardLayer } from './components/common/GlobalHoverCardLayer';
import { useHashRoute, navigate } from './router/hashRouter';
import { Loader2 } from 'lucide-react';

const ClinicHoverCardBridge: React.FC = () => {
  const { patients } = useClinic();
  return <GlobalHoverCardLayer patients={patients} />;
};

interface SecretaryContentProps {
  currentUser: AuthUser;
  onLogout: () => void;
}

const StandalonePatientProfile: React.FC<{ patientId: string }> = ({ patientId }) => {
  const { patients } = useClinic();
  const patient = patients.find(p => p.id === patientId);

  if (patients.length === 0) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white font-vazirmatn">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin mb-3" />
        <span className="text-xs text-slate-300">در حال بارگذاری پرونده بیمار...</span>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center font-vazirmatn">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mb-4 text-2xl font-bold">!</div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">پرونده بیمار یافت نشد</h2>
        <p className="text-sm text-slate-500 mb-6">پرونده‌ای با شناسه مورد نظر در سامانه موجود نیست یا حذف شده است.</p>
        <button
          onClick={() => window.close()}
          className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
        >
          بستن این تب
        </button>
      </div>
    );
  }

  return (
    <>
      <StandalonePatientProfileView
        patient={patient}
        onClose={() => window.close()}
      />

      {/* Global Interactive Modals so actions in patient profile work */}
      <GlobalSearchModal />
      <NewAppointmentModal />
      <QuickCheckoutModal />
      <PaymentCollectionModal />
      <FollowUpResultModal />
      <NewPatientModal />
      <NewExpenseModal />
      <CancelAppointmentModal />
      <NewDepositModal />
      <DepositDetailModal />
      <NewWalkInModal />
      <ConvertWalkInModal />
    </>
  );
};

const SecretaryMainContent: React.FC<SecretaryContentProps> = ({ currentUser, onLogout }) => {
  const [route] = useHashRoute();
  const { 
    activeView, 
    setActiveView,
    selectedPatient,
    setSelectedPatient
  } = useClinic();

  // Keep activeView in ClinicContext synced with route category
  useEffect(() => {
    if (route.secretary?.category && route.secretary.category !== activeView) {
      setActiveView(route.secretary.category);
    }
  }, [route.secretary?.category, activeView, setActiveView]);

  // If initial route was not under /secretary and not empty, safely navigate to #/secretary/dashboard
  useEffect(() => {
    if (route.panel !== 'secretary' && route.panel !== 'unknown') {
      navigate('#/secretary/dashboard', { replace: true });
    }
  }, [route.panel]);

  const renderActiveView = () => {
    if (!route.isValid) {
      return (
        <RouteNotFoundView
          theme="light"
          attemptedPath={window.location.hash}
          fallbackPath="#/secretary/dashboard"
          fallbackLabel="بازگشت به داشبورد منشی"
        />
      );
    }

    const currentCat = route.secretary?.category || activeView;

    switch (currentCat) {
      case 'dashboard':
        return <DashboardView />;
      case 'appointments':
        return <AppointmentsView />;
      case 'reminders':
        return <RemindersHubView />;
      case 'patients':
        if (route.secretary?.subOption === 'faulty_records') {
          return <ExcelImportView />;
        }
        return <PatientDirectoryView />;
      case 'import':
        return <ExcelImportView />;
      case 'finance':
        return <FinanceView />;
      case 'services':
        return <ServicesView />;
      case 'settings':
        return <SettingsView />;
      case 'overdue_hub':
        return <OverdueFollowupsView />;
      case 'test_lab':
        if (route.secretary?.subOption === 'animations') {
          return <AnimationTestLab />;
        }
        return <ColorTestLab />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-vazirmatn text-slate-800 antialiased selection:bg-teal-500 selection:text-white">
      {/* Topbar with authenticated user display and real logout */}
      <TopBar currentUser={currentUser} onLogout={onLogout} />

      <div className="flex-1 flex">
        {/* Right Sidebar */}
        <Sidebar />

        {/* Main Content Viewport */}
        <main className="flex-1 p-3 sm:p-4 md:p-6 max-w-[1600px] w-full min-w-0 overflow-x-hidden">
          {renderActiveView()}
        </main>
      </div>

      {/* Global Interactive Modals */}
      {selectedPatient && (
        <PatientDetailModal
          patient={selectedPatient}
          onClose={() => setSelectedPatient(null)}
        />
      )}
      <GlobalSearchModal />
      <NewAppointmentModal />
      <QuickCheckoutModal />
      <PaymentCollectionModal />
      <FollowUpResultModal />
      <NewPatientModal />
      <NewExpenseModal />
      <CancelAppointmentModal />
      <NewDepositModal />
      <DepositDetailModal />
      <NewWalkInModal />
      <ConvertWalkInModal />
    </div>
  );
};

export default function App() {
  const [route] = useHashRoute();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('clinic_auth_user');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (_) {}
      }
    }
    return null;
  });

  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);

  // Validate session on mount
  useEffect(() => {
    let isMounted = true;
    const verifySession = async () => {
      const token = localStorage.getItem('clinic_auth_token');
      if (!token) {
        if (isMounted) {
          setCurrentUser(null);
          setIsCheckingAuth(false);
        }
        return;
      }

      try {
        const res = await authApi.me();
        if (isMounted) {
          if (res.success && res.user) {
            setCurrentUser(res.user);
            localStorage.setItem('clinic_auth_user', JSON.stringify(res.user));
          } else {
            setCurrentUser(null);
            localStorage.removeItem('clinic_auth_token');
            localStorage.removeItem('clinic_auth_user');
          }
        }
      } catch (_) {
        if (isMounted) {
          setCurrentUser(null);
          localStorage.removeItem('clinic_auth_token');
          localStorage.removeItem('clinic_auth_user');
        }
      } finally {
        if (isMounted) {
          setIsCheckingAuth(false);
        }
      }
    };

    verifySession();

    // Listen to unauthorized 401 events from any API call
    const handleUnauthorized = () => {
      setCurrentUser(null);
      localStorage.removeItem('clinic_auth_token');
      localStorage.removeItem('clinic_auth_user');
    };

    window.addEventListener('clinic:unauthorized', handleUnauthorized);
    return () => {
      isMounted = false;
      window.removeEventListener('clinic:unauthorized', handleUnauthorized);
    };
  }, []);

  // Ensure initial hash corresponds to role if empty
  useEffect(() => {
    if (!currentUser) return;
    const clean = window.location.hash.replace(/^#\/?/, '');
    if (!clean) {
      if (currentUser.role === 'doctor') {
        navigate('#/doctor/audit', { replace: true });
      } else {
        navigate('#/secretary/dashboard', { replace: true });
      }
    }
  }, [currentUser]);

  // Periodic session heartbeat every 60 seconds to keep single-active-session alive
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      authApi.heartbeat().catch(() => {});
    }, 60000);
    return () => clearInterval(interval);
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (_) {}
    setCurrentUser(null);
    localStorage.removeItem('clinic_auth_token');
    localStorage.removeItem('clinic_auth_user');
    window.location.hash = '';
  };

  // Loading spinner while verifying session
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center font-vazirmatn text-white">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin mb-3" />
        <span className="text-xs text-slate-400">در حال بارگذاری سامانه کلینیک...</span>
      </div>
    );
  }

  // If not logged in -> ALWAYS render LoginPage
  if (!currentUser) {
    return (
      <>
        <GlobalClickRipple />
        <GlobalHoverCardLayer />
        <LoginPage
          onLoginSuccess={(user) => {
            setCurrentUser(user);
          }}
        />
      </>
    );
  }

  // If Doctor -> render Doctor Secretary Monitoring & Audit Panel (Light Theme)
  if (currentUser.role === 'doctor') {
    return (
      <ClinicProvider>
        <GlobalClickRipple />
        <ClinicHoverCardBridge />
        <div className="min-h-screen bg-slate-50 flex flex-col font-vazirmatn text-slate-800 antialiased selection:bg-teal-500 selection:text-white">
          <TopBar currentUser={currentUser} onLogout={handleLogout} />
          <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto min-w-0">
            <DoctorSecretaryAuditView />
          </main>
        </div>
      </ClinicProvider>
    );
  }

  // Standalone Patient Profile (opened in new browser tab)
  if (route.panel === 'patient_profile' && route.patientId) {
    return (
      <ClinicProvider>
        <GlobalClickRipple />
        <ClinicHoverCardBridge />
        <StandalonePatientProfile patientId={route.patientId} />
      </ClinicProvider>
    );
  }

  // If Secretary -> render Secretary Workspace with ClinicProvider
  return (
    <ClinicProvider>
      <GlobalClickRipple />
      <ClinicHoverCardBridge />
      <SecretaryMainContent
        currentUser={currentUser}
        onLogout={handleLogout}
      />
    </ClinicProvider>
  );
}
