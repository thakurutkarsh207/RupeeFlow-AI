import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/AppShell";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const StudentModePage = lazy(() => import("./pages/StudentModePage"));
const StudentGroupsPage = lazy(() => import("./pages/StudentGroupsPage"));
const SavingsGoalsPage = lazy(() => import("./pages/SavingsGoalsPage"));
const BudgetsPage = lazy(() => import("./pages/BudgetsPage"));
const AssistantPage = lazy(() => import("./pages/AssistantPage"));
const TransactionsPage = lazy(() => import("./pages/TransactionsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));

export default function App() {
  return <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading RupeeFlow AI…</div>}><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="/student" element={<StudentModePage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/groups" element={<StudentGroupsPage />} />
        <Route path="/savings" element={<SavingsGoalsPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Route>
  </Routes></Suspense>;
}
