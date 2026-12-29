import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { Layout } from "./components/Header";
import { Spinner } from "./components/ui";
import { useAuth } from "./lib/auth";
import { Home } from "./pages/Home";
import { AuthPage, ResetPassword } from "./pages/Auth";
import { ProfilePage } from "./pages/Profile";
import { SellPage } from "./pages/Sell";
import { ListingPage } from "./pages/Listing";
import { MyListings, Saved } from "./pages/Lists";
import { AdminPage } from "./pages/Admin";

function Protected({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="auth" element={<AuthPage />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="listings/:id" element={<ListingPage />} />
        <Route path="profile" element={<Protected><ProfilePage /></Protected>} />
        <Route path="sell" element={<Protected><SellPage /></Protected>} />
        <Route path="my-listings" element={<Protected><MyListings /></Protected>} />
        <Route path="saved" element={<Protected><Saved /></Protected>} />
        <Route path="admin" element={<Protected><AdminPage /></Protected>} />
        <Route path="*" element={<div className="px-4 py-24 text-center"><h1 className="text-6xl font-bold">404</h1><p className="mt-2 text-muted-foreground">Page not found</p></div>} />
      </Route>
    </Routes>
  );
}
