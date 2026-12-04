import { useState } from "react";
import Booking from "./pages/Booking";
import AdminDashboard from "./pages/AdminDashboard";
import TVMode from "./pages/TVMode";
import Landing from "./pages/Landing";
import ClientPortal from "./pages/ClientPortal";
import ManageAppointment from "./pages/ManageAppointment";

function App() {
  if (window.location.pathname === "/admin") return <AdminDashboard />;
  if (window.location.pathname === "/tv") return <TVMode />;
  if (window.location.pathname === "/client-portal") return <ClientPortal />;
  if (window.location.pathname.startsWith("/manage/")) return <ManageAppointment token={window.location.pathname.slice(8)} />;
  const [showBooking, setShowBooking] = useState(false);

  if (showBooking) return <Booking onExit={() => setShowBooking(false)} />;

  return <Landing onBook={() => setShowBooking(true)} />;
}

export default App;
