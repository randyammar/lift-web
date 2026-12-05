import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Login } from "./features/auth/Login";
import { AppShell } from "./shell/AppShell";
import "./registry"; // registers every LIFT view and shell tool

// Public landing page, loaded on its own so it never weighs on the app.
const Landing = lazy(() => import("./features/landing/Landing"));

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <Suspense fallback={<div className="min-h-screen bg-background" />}>
              <Landing />
            </Suspense>
          }
        />
        <Route path="/login" element={<Login />} />
        {/* The WPF main window: background frame + foreground views (/app/v/:key) + child windows */}
        <Route path="/app/*" element={<AppShell />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
