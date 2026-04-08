import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, User, FileText, LayoutDashboard, Calendar, BarChart3, Settings, LogOut, PlusCircle } from 'lucide-react';
import PublicForm from './components/PublicForm';
import AdminCRM from './components/AdminCRM';
import Login from './components/Login';
import { Usuario } from './types';

export default function App() {
  const [user, setUser] = useState<Usuario | null>(null);
  const [view, setView] = useState<'public' | 'admin'>('public');
  const [showLogin, setShowLogin] = useState(false);

  // Check for stored session
  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
      setView('admin');
    }
  }, []);

  const handleLogin = (userData: Usuario) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
    setView('admin');
    setShowLogin(false);
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('user');
    setView('public');
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
              <Shield size={24} />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight tracking-tight text-slate-900 sm:text-xl">
                Defensa del Consumidor
              </h1>
              <p className="text-xs font-medium text-slate-500">Ventanilla de Reclamos</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {view === 'admin' ? (
              <div className="flex items-center gap-3">
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold text-slate-900">{user?.usuario}</p>
                  <p className="text-xs text-slate-500 capitalize">{user?.rol}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
                  title="Cerrar Sesión"
                >
                  <LogOut size={20} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setView('public')}
                className={`text-sm font-medium transition-colors ${view === 'public' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-900'}`}
              >
                Inicio
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          {view === 'public' ? (
            <motion.div
              key="public"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <PublicForm />
            </motion.div>
          ) : (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <AdminCRM user={user!} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Admin Button */}
      {view === 'public' && (
        <button
          onClick={() => setShowLogin(true)}
          className="fixed bottom-8 right-8 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white shadow-2xl transition-transform hover:scale-110 active:scale-95"
          title="Acceso Administrativo"
        >
          <Settings size={24} />
        </button>
      )}

      {/* Login Modal */}
      <AnimatePresence>
        {showLogin && (
          <Login
            onClose={() => setShowLogin(false)}
            onLogin={handleLogin}
          />
        )}
      </AnimatePresence>

      <footer className="mt-auto border-t bg-white py-8 text-center text-sm text-slate-500">
        <p>© 2026 Defensa del Consumidor - Todos los derechos reservados</p>
      </footer>
    </div>
  );
}
