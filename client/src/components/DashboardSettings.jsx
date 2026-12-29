import { useAuth } from "../context/AuthContext";

import useTheme from "../hooks/useTheme.js";

import "../styles/theme.css";

export default function DashboardSettings() {
  const { user } = useAuth();

  useTheme(user?.preferences);

  return null;
}