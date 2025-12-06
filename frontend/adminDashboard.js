import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  PieChart, Pie, Cell, LineChart, Line 
} from 'recharts';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [recentUsers, setRecentUsers] = useState([]);
  const [recentMovies, setRecentMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    if (user?.isAdmin) {
      fetchDashboardData();
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      const response = await axios.get('/api/admin/dashboard/stats');
      setStats(response.data.stats);
      setRecentUsers(response.data.recentUsers);
      setRecentMovies(response.data.recentMovies);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    {
      title: 'Total Users',
      value: stats?.totalUsers || 0,
      icon: 'fas fa-users',
      color: '#8B4513',
      change: '+12%'
    },
    {
      title: 'Total Movies',
      value: stats?.totalMovies || 0,
      icon: 'fas fa-film',
      color: '#D2691E',
      change: '+8%'
    },
    {
      title: 'Premium Users',
      value: stats?.totalPremiumUsers || 0,
      icon: 'fas fa-crown',
      color: '#D4AF37',
      change: '+5%'
    },
    {
      title: 'Total Revenue',
      value: `$${stats?.totalRevenue?.toFixed(2) || 0}`,
      icon: 'fas fa-dollar-sign',
      color: '#28A745',
      change: '+15%'
    }
  ];

  if (!user?.isAdmin) {
    return (
      <div className="admin-access-denied">
        <i className="fas fa-lock fa-3x"></i>
        <h2>Access Denied</h2>
        <p>You don't have permission to access the admin dashboard.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="loading-spinner">Loading...</div>;
  }

  return (
    <div className="admin-dashboard">
      <div className="dashboard-header">
        <h1><i className="fas fa-tachometer-alt"></i> Admin Dashboard</h1>
        <div className="dashboard-actions">
          <button className="btn-refresh" onClick={fetchDashboardData}>
            <i className="fas fa-sync-alt"></i> Refresh
          </button>
        </div>
      </div>

      <div className="stats-grid">
        {statCards.map((stat, index) => (
          <motion.div
            key={stat.title}
            className="stat-card"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            style={{ borderLeft: `4px solid ${stat.color}` }}
          >
            <div className="stat-icon" style={{ background: stat.color }}>
              <i className={stat.icon}></i>
            </div>
            <div className="stat-content">
              <h3>{stat.title}</h3>
              <div className="stat-value">{stat.value}</div>
              <div className="stat-change" style={{ color: stat.color }}>
                <i className="fas fa-arrow-up"></i> {stat.change}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card wide">
          <h3><i className="fas fa-chart-line"></i> Revenue Overview</h3>
          <div className="chart-container">
            <LineChart width={800} height={300} data={stats?.monthlyRevenue || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="_id" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="amount" stroke="#8B4513" strokeWidth={2} />
            </LineChart>
          </div>
        </div>

        <div className="dashboard-card">
          <h3><i className="fas fa-user-plus"></i> Recent Users</h3>
          <div className="recent-list">
            {recentUsers.map(user => (
              <div key={user._id} className="recent-item">
                <div className="user-avatar">
                  {user.username.charAt(0).toUpperCase()}
                </div>
                <div className="user-info">
                  <strong>{user.username}</strong>
                  <small>{user.email}</small>
                </div>
                <div className="user-status">
                  {user.isPremium && <span className="premium-badge">Premium</span>}
                  {user.isAdmin && <span className="admin-badge">Admin</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="dashboard-card">
          <h3><i className="fas fa-video"></i> Recent Movies</h3>
          <div className="recent-list">
            {recentMovies.map(movie => (
              <div key={movie._id} className="recent-item">
                <img src={movie.thumbnailUrl} alt={movie.title} className="movie-thumb" />
                <div className="movie-info">
                  <strong>{movie.title}</strong>
                  <small>{movie.genre.join(', ')}</small>
                </div>
                <div className="movie-status">
                  {movie.isPremium && <span className="premium-badge">Premium</span>}
                  <span className="view-count">{movie.views} views</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="quick-actions">
        <h3><i className="fas fa-bolt"></i> Quick Actions</h3>
        <div className="action-buttons">
          <button className="action-btn">
            <i className="fas fa-plus"></i> Add Movie
          </button>
          <button className="action-btn">
            <i className="fas fa-user-cog"></i> Manage Users
          </button>
          <button className="action-btn">
            <i className="fas fa-cog"></i> Settings
          </button>
          <button className="action-btn">
            <i className="fas fa-file-export"></i> Export Data
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;