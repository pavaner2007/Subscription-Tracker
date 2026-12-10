import { CalendarDays, CreditCard, PieChart, Settings } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { RegisterPage } from './pages/RegisterPage';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route
                    path="/subscriptions"
                    element={
                      <PlaceholderPage
                        title="Subscriptions Manager"
                        description="Full CRUD management, billing history drawer, price-hike badges, and status filters."
                        phaseNote="Coming in Phase 6"
                        icon={CreditCard}
                      />
                    }
                  />
                  <Route
                    path="/calendar"
                    element={
                      <PlaceholderPage
                        title="Billing Calendar"
                        description="Monthly calendar view of upcoming renewals, trial expirations, and projected outflows."
                        phaseNote="Coming in Phase 7"
                        icon={CalendarDays}
                      />
                    }
                  />
                  <Route
                    path="/budgets"
                    element={
                      <PlaceholderPage
                        title="Budgets & Insights"
                        description="Category monthly spend limits, utilization bars, and threshold alerts."
                        phaseNote="Coming in Phase 7"
                        icon={PieChart}
                      />
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <PlaceholderPage
                        title="Workspace Settings"
                        description="Configure default currency, alert lead days, and notification delivery logs."
                        phaseNote="Coming in Phase 7"
                        icon={Settings}
                      />
                    }
                  />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
