import { lazy, Suspense, useState } from "react";
import Booking from "./pages/Booking";
import TVMode from "./pages/TVMode";
import Landing from "./pages/Landing";
import ManageAppointment from "./pages/ManageAppointment";

// Las dependencias del panel se descargan al entrar en administración.
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const BarberDashboard = lazy(() => import("./pages/BarberDashboard"));
const ClientPortal = lazy(() => import("./pages/ClientPortal"));

function App() {
  if (window.location.pathname === "/admin") return <Suspense fallback={<p role="status" className="p-6">Cargando panel…</p>}><AdminDashboard /></Suspense>;
  if (window.location.pathname === "/barber") return <Suspense fallback={<p role="status" className="p-6">Cargando panel…</p>}><BarberDashboard /></Suspense>;
  if (window.location.pathname === "/tv") return <TVMode />;
  if (window.location.pathname === "/client-portal") return <Suspense fallback={<p role="status" className="p-6">Cargando tu cuenta…</p>}><ClientPortal /></Suspense>;
  if (window.location.pathname.startsWith("/manage/")) return <ManageAppointment token={window.location.pathname.slice(8)} />;
  const [bookingOpen, setBookingOpen] = useState(false);
  if (bookingOpen) return <Booking onExit={() => setBookingOpen(false)} />;
  return <Landing onBook={() => setBookingOpen(true)} />;
}

export default App;
