import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoadingSpinner } from './components/LoadingSpinner';

// ---------------------------------------------------------------------------
// Code-split page chunks — each page is its own JS bundle loaded on demand.
// ---------------------------------------------------------------------------
const WelcomePage  = lazy(() => import('./pages/WelcomePage'));
const LoginPage    = lazy(() => import('./pages/LoginPage'));
const SignUpPage   = lazy(() => import('./pages/SignUpPage'));
const LibraryPage  = lazy(() => import('./pages/LibraryPage'));
const DocumentPage = lazy(() => import('./pages/DocumentPage'));

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        {/* Suspense boundary covers all lazy-loaded pages */}
        <Suspense fallback={<LoadingSpinner fullPage />}>
          <Routes>
            {/* Public routes */}
            <Route path="/"       element={<WelcomePage />} />
            <Route path="/login"  element={<LoginPage />} />
            <Route path="/signup" element={<SignUpPage />} />

            {/* Protected routes — redirect to /login if unauthenticated */}
            <Route
              path="/library"
              element={
                <ProtectedRoute>
                  <LibraryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/document/:id"
              element={
                <ProtectedRoute>
                  <DocumentPage />
                </ProtectedRoute>
              }
            />

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
