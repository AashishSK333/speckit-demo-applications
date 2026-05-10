import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { EmployeeDashboard } from './pages/employee/Dashboard.js';
import { PendingRequests } from './pages/manager/PendingRequests.js';
import { TeamCalendarPage } from './pages/manager/TeamCalendar.js';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<EmployeeDashboard />} />
          <Route path="/manager/requests" element={<PendingRequests />} />
          <Route path="/manager/calendar" element={<TeamCalendarPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
