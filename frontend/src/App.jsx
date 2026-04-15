import React, { useState, useEffect, useCallback } from 'react';
import { 
  Thermometer, Droplets, Activity, Power, PowerOff, 
  History, ShieldCheck, User, LogOut, AlertCircle, RefreshCw 
} from 'lucide-react';

// Configuration
const API_BASE_URL = 'http://localhost:5000';

// Utility to parse JWT token and extract the payload (e.g., role)
const parseJwt = (token) => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
      return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
};

// Reusable Card Component
const Card = ({ children, className = '' }) => (
  <div className={`bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden ${className}`}>
    {children}
  </div>
);

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('iot_token') || null);
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('iot_user')) || null);
  const [currentView, setCurrentView] = useState('login'); // 'login', 'register', 'dashboard'

  useEffect(() => {
    if (token && user) {
      setCurrentView('dashboard');
    }
  }, [token, user]);

  const handleLoginSuccess = (newToken, userData) => {
    const decodedToken = parseJwt(newToken);
    const fullUser = { ...userData, role: decodedToken?.role || 'Viewer' };
    
    setToken(newToken);
    setUser(fullUser);
    localStorage.setItem('iot_token', newToken);
    localStorage.setItem('iot_user', JSON.stringify(fullUser));
    setCurrentView('dashboard');
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('iot_token');
    localStorage.removeItem('iot_user');
    setCurrentView('login');
  };

  if (currentView === 'dashboard') {
    return <Dashboard token={token} user={user} onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 flex items-center justify-center gap-2">
            <Activity className="text-blue-600" /> IoT Portal
          </h1>
          <p className="text-gray-500 mt-2">Manage your devices with RBAC</p>
        </div>

        {currentView === 'login' ? (
          <LoginForm onSuccess={handleLoginSuccess} onSwitch={() => setCurrentView('register')} />
        ) : (
          <RegisterForm onSuccess={handleLoginSuccess} onSwitch={() => setCurrentView('login')} />
        )}
      </div>
    </div>
  );
}

// --- Auth Components ---

const LoginForm = ({ onSuccess, onSwitch }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (data.error) throw new Error(data.message);
      onSuccess(data.accessToken, data.user);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-6 md:p-8">
      <h2 className="text-xl font-semibold mb-6">Sign In</h2>
      {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input 
            type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
            placeholder="admin@example.com"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input 
            type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
            placeholder="••••••••"
          />
        </div>
        <button 
          disabled={loading}
          className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-gray-600">
        Don't have an account? <button onClick={onSwitch} className="text-blue-600 hover:underline">Create one</button>
      </p>
    </Card>
  );
};

const RegisterForm = ({ onSuccess, onSwitch }) => {
  const [formData, setFormData] = useState({ fullName: '', email: '', password: '', role: 'Viewer' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/create-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();

      if (data.error) throw new Error(data.message);
      onSuccess(data.accessToken, data.user);
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-6 md:p-8">
      <h2 className="text-xl font-semibold mb-6">Create Account</h2>
      {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
          <input 
            type="text" required value={formData.fullName} 
            onChange={(e) => setFormData({...formData, fullName: e.target.value})}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input 
            type="email" required value={formData.email} 
            onChange={(e) => setFormData({...formData, email: e.target.value})}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input 
            type="password" required value={formData.password} 
            onChange={(e) => setFormData({...formData, password: e.target.value})}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
          <select 
            value={formData.role} 
            onChange={(e) => setFormData({...formData, role: e.target.value})}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="Viewer">Viewer</option>
            <option value="Operator">Operator</option>
            <option value="Admin">Admin</option>
          </select>
        </div>
        <button 
          disabled={loading}
          className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
        >
          {loading ? 'Creating...' : 'Register'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-gray-600">
        Already have an account? <button onClick={onSwitch} className="text-blue-600 hover:underline">Sign In</button>
      </p>
    </Card>
  );
};

// --- Dashboard Component ---

const Dashboard = ({ token, user, onLogout }) => {
  const [latestData, setLatestData] = useState(null);
  const [deviceStatus, setDeviceStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [isTransmissionActive, setIsTransmissionActive] = useState(false);
  const [notification, setNotification] = useState({ show: false, msg: '', type: '' });

  const role = user?.role || 'Viewer';
  const canOperate = role === 'Admin' || role === 'Operator';
  const isAdmin = role === 'Admin';

  const showNotification = (msg, type = 'success') => {
    setNotification({ show: true, msg, type });
    setTimeout(() => setNotification({ show: false, msg: '', type: '' }), 3000);
  };

  const fetchWithAuth = useCallback(async (endpoint, options = {}) => {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: { ...options.headers, 'Authorization': `Bearer ${token}` }
    });
    if (res.status === 401 || res.status === 403) throw new Error('Unauthorized');
    return res.json();
  }, [token]);

  // Polling Real-time Data (Available to everyone)
  useEffect(() => {
    const fetchLatest = async () => {
      try {
        const data = await fetchWithAuth('/get-latest');
        if (data && data.data) setLatestData(data.data);
      } catch (err) {
        console.error('Failed to fetch latest data');
      }
    };
    
    fetchLatest();
    const interval = setInterval(fetchLatest, 2000); // Poll every 2s
    return () => clearInterval(interval);
  }, [fetchWithAuth]);

  // Polling Status & History (Admins only)
  useEffect(() => {
    if (!isAdmin) return;

    const fetchAdminData = async () => {
      try {
        const [statusRes, historyRes] = await Promise.all([
          fetchWithAuth('/status'),
          fetchWithAuth('/history')
        ]);
        setDeviceStatus(statusRes);
        if (historyRes.data) setHistory(historyRes.data);
      } catch (err) {
        console.error('Admin data fetch error:', err);
      }
    };

    fetchAdminData();
    const interval = setInterval(fetchAdminData, 5000); // Poll every 5s
    return () => clearInterval(interval);
  }, [isAdmin, fetchWithAuth]);

  const toggleTransmission = async (action) => {
    try {
      const res = await fetchWithAuth(`/${action}`);
      if (res.error) throw new Error(res.error);
      setIsTransmissionActive(action === 'start');
      showNotification(res.message, 'success');
    } catch (err) {
      showNotification(err.message || `Failed to ${action}`, 'error');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Navigation Bar */}
      <nav className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg text-white">
            <Activity size={20} />
          </div>
          <h1 className="text-xl font-bold text-gray-900 hidden sm:block">IoT Platform</h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-gray-100 px-3 py-1.5 rounded-full">
            <User size={16} className="text-gray-500" />
            <span className="text-sm font-medium text-gray-700">{user?.fullName}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-semibold
              ${role === 'Admin' ? 'bg-purple-100 text-purple-700' : 
                role === 'Operator' ? 'bg-orange-100 text-orange-700' : 
                'bg-gray-200 text-gray-700'}`}>
              {role}
            </span>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full transition"
            title="Logout"
          >
            <LogOut size={20} />
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
        
        {/* Notification Toast */}
        {notification.show && (
          <div className={`p-4 rounded-lg flex items-center gap-3 ${
            notification.type === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
          }`}>
            <AlertCircle size={20} />
            <span className="font-medium">{notification.msg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          
          {/* Real-time Data (Visible to all) */}
          <Card className="col-span-1 md:col-span-2 lg:col-span-2 p-6 flex flex-col justify-center">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                <RefreshCw size={20} className="text-blue-500" /> Live Telemetry
              </h2>
              <span className="text-sm text-gray-500">
                Last updated: {latestData ? latestData.time : 'Waiting for data...'}
              </span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="bg-orange-50 border border-orange-100 rounded-xl p-6 flex items-center gap-4">
                <div className="bg-orange-500 p-4 rounded-full text-white shadow-sm">
                  <Thermometer size={32} />
                </div>
                <div>
                  <p className="text-orange-600 text-sm font-semibold uppercase tracking-wider mb-1">Temperature</p>
                  <p className="text-4xl font-bold text-gray-900">
                    {latestData ? `${latestData.temperature.toFixed(1)}°C` : '--'}
                  </p>
                </div>
              </div>
              
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 flex items-center gap-4">
                <div className="bg-blue-500 p-4 rounded-full text-white shadow-sm">
                  <Droplets size={32} />
                </div>
                <div>
                  <p className="text-blue-600 text-sm font-semibold uppercase tracking-wider mb-1">Humidity</p>
                  <p className="text-4xl font-bold text-gray-900">
                    {latestData ? `${latestData.humidity.toFixed(1)}%` : '--'}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Device Controls (Operator & Admin) */}
          {canOperate && (
            <Card className="col-span-1 p-6">
              <h2 className="text-lg font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Power size={20} className="text-indigo-500" /> Data Generator
              </h2>
              <p className="text-sm text-gray-600 mb-6">
                You have <b>{role}</b> privileges. You can control the dummy data transmission loop to the Anedya cloud.
              </p>
              <div className="space-y-4">
                <button
                  onClick={() => toggleTransmission('start')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition shadow-sm"
                >
                  <Power size={18} /> Start Transmission
                </button>
                <button
                  onClick={() => toggleTransmission('stop')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition shadow-sm"
                >
                  <PowerOff size={18} /> Stop Transmission
                </button>
              </div>
            </Card>
          )}

          {/* Device Status (Admin Only) */}
          {isAdmin && (
             <Card className="col-span-1 p-6">
               <h2 className="text-lg font-bold text-gray-800 mb-6 flex items-center gap-2">
                 <ShieldCheck size={20} className="text-purple-500" /> Node Status
               </h2>
               {deviceStatus ? (
                 <div className="space-y-4">
                   <div className="flex justify-between items-center py-2 border-b border-gray-100">
                     <span className="text-gray-600">Connectivity</span>
                     <span className={`font-semibold px-2 py-1 rounded-full text-sm ${
                        deviceStatus.deviceStatus?.includes('Active') || deviceStatus.status?.includes('Active')
                        ? 'bg-green-100 text-green-700' 
                        : 'bg-red-100 text-red-700'
                     }`}>
                       {deviceStatus.deviceStatus || deviceStatus.status}
                     </span>
                   </div>
                   <div className="flex justify-between items-center py-2 border-b border-gray-100">
                     <span className="text-gray-600">Last Seen</span>
                     <span className="font-medium text-gray-800">{deviceStatus.lastSeen || 'Unknown'}</span>
                   </div>
                   {deviceStatus.message && (
                     <p className="text-sm text-red-500 mt-2">{deviceStatus.message}</p>
                   )}
                 </div>
               ) : (
                 <p className="text-gray-500 text-sm">Loading status...</p>
               )}
             </Card>
          )}

          {/* History Queue (Admin Only) */}
          {isAdmin && (
            <Card className="col-span-1 md:col-span-2 lg:col-span-2 p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <History size={20} className="text-gray-500" /> Data History (Queue)
                </h2>
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                  Max: 100 entries
                </span>
              </div>
              
              <div className="flex-1 min-h-[250px] max-h-[300px] overflow-y-auto border border-gray-100 rounded-lg">
                {history.length > 0 ? (
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-gray-500 uppercase bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-6 py-3 font-medium">Timestamp</th>
                        <th className="px-6 py-3 font-medium">Temp (°C)</th>
                        <th className="px-6 py-3 font-medium">Humidity (%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Reverse history to show newest on top */}
                      {[...history].reverse().map((entry, idx) => (
                        <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50 transition">
                          <td className="px-6 py-3 whitespace-nowrap text-gray-600">{entry.time}</td>
                          <td className="px-6 py-3 font-medium text-orange-600">{entry.temperature.toFixed(2)}</td>
                          <td className="px-6 py-3 font-medium text-blue-600">{entry.humidity.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 p-8">
                    No historical data recorded yet.
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
};