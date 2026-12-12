import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";

import { LoadingState } from "@/components/common/States";
import { AppLayout } from "@/components/layout/AppLayout";
import LandingPage from "@/pages/LandingPage";
import EventsPage from "@/pages/EventsPage";
import EventDetailsPage from "@/pages/EventDetailsPage";
import ForbiddenPage from "@/pages/ForbiddenPage";
import LoginPage from "@/pages/LoginPage";
import NotFoundPage from "@/pages/NotFoundPage";
import RegisterPage from "@/pages/RegisterPage";
import { RequireAdmin, RequireAuth } from "@/routes/guards";

// The admin screens and the bookings list are not on the critical path for browsing, so
// they are split out of the initial bundle.
const MyBookingsPage = lazy(() => import("@/pages/MyBookingsPage"));
const AdminDashboardPage = lazy(() => import("@/pages/AdminDashboardPage"));
const ManageEventsPage = lazy(() => import("@/pages/ManageEventsPage"));

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:eventId" element={<EventDetailsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forbidden" element={<ForbiddenPage />} />

        <Route element={<RequireAuth />}>
          <Route
            path="bookings"
            element={
              <Suspense fallback={<LoadingState variant="rows" count={3} label="Loading bookings" />}>
                <MyBookingsPage />
              </Suspense>
            }
          />
        </Route>

        <Route element={<RequireAdmin />}>
          <Route
            path="admin"
            element={
              <Suspense fallback={<LoadingState variant="detail" label="Loading dashboard" />}>
                <AdminDashboardPage />
              </Suspense>
            }
          />
          <Route
            path="admin/events"
            element={
              <Suspense fallback={<LoadingState variant="rows" count={4} label="Loading events" />}>
                <ManageEventsPage />
              </Suspense>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
