const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Movie = require('../models/Movie');
const Payment = require('../models/Payment');

// Admin middleware
const isAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Admin dashboard stats
router.get('/dashboard/stats', auth, isAdmin, async (req, res) => {
  try {
    const [
      totalUsers,
      totalMovies,
      totalPremiumUsers,
      recentUsers,
      recentMovies,
      totalRevenue,
      monthlyRevenue
    ] = await Promise.all([
      User.countDocuments(),
      Movie.countDocuments(),
      User.countDocuments({ isPremium: true }),
      User.find().sort({ createdAt: -1 }).limit(10),
      Movie.find().sort({ uploadedAt: -1 }).limit(10),
      Payment.aggregate([
        { $match: { status: 'succeeded' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Payment.aggregate([
        { 
          $match: { 
            status: 'succeeded',
            createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            amount: { $sum: '$amount' }
          }
        },
        { $sort: { _id: 1 } }
      ])
    ]);

    res.json({
      stats: {
        totalUsers,
        totalMovies,
        totalPremiumUsers,
        totalRevenue: totalRevenue[0]?.total || 0,
        conversionRate: ((totalPremiumUsers / totalUsers) * 100).toFixed(2)
      },
      recentUsers,
      recentMovies,
      monthlyRevenue
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Manage users
router.get('/users', auth, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', role = '' } = req.query;
    const query = {};
    
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (role === 'premium') {
      query.isPremium = true;
    } else if (role === 'admin') {
      query.isAdmin = true;
    }

    const users = await User.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .select('-password');

    const total = await User.countDocuments(query);

    res.json({
      users,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Manage movies
router.get('/movies', auth, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status = '', search = '' } = req.query;
    const query = {};
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const movies = await Movie.find(query)
      .populate('uploader', 'username email')
      .sort({ uploadedAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Movie.countDocuments(query);

    res.json({
      movies,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update movie status
router.patch('/movies/:id/status', auth, isAdmin, async (req, res) => {
  try {
    const { status, reason } = req.body;
    const movie = await Movie.findById(req.params.id);
    
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }

    movie.status = status;
    if (reason) {
      movie.rejectionReason = reason;
    }

    await movie.save();

    // Send notification to uploader
    if (status === 'rejected' && reason) {
      const notificationService = require('../services/notification');
      await notificationService.sendMovieRejectedNotification(
        movie.uploader,
        movie.title,
        reason
      );
    }

    res.json(movie);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// View payments
router.get('/payments', auth, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status = '' } = req.query;
    const query = {};
    
    if (status) {
      query.status = status;
    }

    const payments = await Payment.find(query)
      .populate('user', 'username email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Payment.countDocuments(query);

    res.json({
      payments,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update user role
router.patch('/users/:id/role', auth, isAdmin, async (req, res) => {
  try {
    const { isAdmin: adminStatus, isPremium } = req.body;
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (adminStatus !== undefined) {
      user.isAdmin = adminStatus;
    }
    
    if (isPremium !== undefined) {
      user.isPremium = isPremium;
      if (isPremium) {
        user.premiumExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      }
    }

    await user.save();
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// System settings
router.get('/settings', auth, isAdmin, async (req, res) => {
  try {
    const settings = {
      uploadLimit: process.env.UPLOAD_LIMIT || '500MB',
      supportedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm'],
      maxVideoSize: '5GB',
      allowedGenres: ['Action', 'Comedy', 'Drama', 'Horror', 'Sci-Fi', 'Romance', 'Thriller'],
      systemVersion: '2.0.0',
      lastBackup: new Date().toISOString(),
      storageUsage: await this.getStorageUsage()
    };

    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;