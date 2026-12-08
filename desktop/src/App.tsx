import { useEffect, useState } from "react";
import { Widget } from "./components/Widget";
import { Dashboard } from "./components/Dashboard";

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const fn = () => setHash(window.location.hash);
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHashRoute();
  const isDashboard = hash.startsWith("#/dashboard");
  useEffect(() => {
    document.body.classList.toggle("dashboard", isDashboard);
  }, [isDashboard]);
  if (isDashboard) return <Dashboard route={hash.replace(/^#\/dashboard\/?/, "") || "jobs"} />;
  return <Widget />;
}
