// Entry for the login screen (shared by both interfaces; uses the new interface styles).
import "./styles";
import { useTheme } from "@/next/hooks/useTheme";
import Login from "./pages/Login";

function LoginScreen() {
  useTheme(); // applies the saved light/dark preference before the user signs in
  return <Login />;
}

export default LoginScreen;
