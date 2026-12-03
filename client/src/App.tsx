import { useState } from "react";
import Booking from "./pages/Booking";
import AdminDashboard from "./pages/AdminDashboard";
import TVMode from "./pages/TVMode";
import Landing from "./pages/Landing";

function App() {
  if (window.location.pathname === "/admin") return <AdminDashboard />;
  if (window.location.pathname === "/tv") return <TVMode />;
  const [showBooking, setShowBooking] = useState(false);

  if (showBooking) return <Booking onExit={() => setShowBooking(false)} />;

  return <Landing onBook={() => setShowBooking(true)} />;
}

export default App;
