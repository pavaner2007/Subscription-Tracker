import { PieChart, Settings } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { RegisterPage } from './pages/RegisterPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';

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
                  <Route path="/subscriptions" element={<SubscriptionsPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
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
