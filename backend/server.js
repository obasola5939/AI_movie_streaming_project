const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));
app.use(express.static('public'));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/movie-streaming', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

// File upload configuration
const multer = require('multer');
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB limit
    files: 2
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'video') {
      const allowedTypes = /mp4|mov|avi|mkv|webm|m4v/;
      const mimetype = allowedTypes.test(file.mimetype);
      const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      
      if (mimetype && extname) return cb(null, true);
      cb(new Error('Only video files are allowed'));
    } else if (file.fieldname === 'thumbnail') {
      const allowedTypes = /jpeg|jpg|png|gif|webp/;
      const mimetype = allowedTypes.test(file.mimetype);
      const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      
      if (mimetype && extname) return cb(null, true);
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Models
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  isPremium: { type: Boolean, default: false },
  premiumExpires: { type: Date },
  watchHistory: [{
    movieId: String,
    timestamp: Date,
    progress: Number
  }],
  favorites: [String],
  createdAt: { type: Date, default: Date.now }
});

const movieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  genre: { type: [String], required: true },
  duration: { type: Number, required: true },
  year: { type: Number, required: true },
  director: { type: String, required: true },
  cast: { type: [String] },
  rating: { type: Number, default: 0, min: 0, max: 5 },
  views: { type: Number, default: 0 },
  isPremium: { type: Boolean, default: false },
  videoUrl: { type: String, required: true },
  thumbnailUrl: { type: String, required: true },
  uploader: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  uploadedAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Movie = mongoose.model('Movie', movieSchema);

// Auth Middleware
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization').replace('Bearer ', '');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    const user = await User.findOne({ _id: decoded._id });
    
    if (!user) {
      throw new Error();
    }
    
    req.user = user;
    req.token = token;
    next();
  } catch (error) {
    res.status(401).send({ error: 'Please authenticate' });
  }
};

// Routes

// User Registration
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({
      username,
      email,
      password: hashedPassword
    });
    
    await user.save();
    
    const token = jwt.sign(
      { _id: user._id.toString() },
      process.env.JWT_SECRET || 'your-secret-key'
    );
    
    res.status(201).json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        isPremium: user.isPremium
      },
      token
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// User Login
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign(
      { _id: user._id.toString() },
      process.env.JWT_SECRET || 'your-secret-key'
    );
    
    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        isPremium: user.isPremium
      },
      token
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload Movie
app.post('/api/movies/upload', auth, upload.fields([
  { name: 'video', maxCount: 1 },
  { name: 'thumbnail', maxCount: 1 }
]), async (req, res) => {
  try {
    const { 
      title, 
      description, 
      genre, 
      duration, 
      year, 
      director, 
      cast,
      isPremium 
    } = req.body;
    
    const movie = new Movie({
      title,
      description,
      genre: genre.split(',').map(g => g.trim()),
      duration: parseInt(duration),
      year: parseInt(year),
      director,
      cast: cast ? cast.split(',').map(c => c.trim()) : [],
      isPremium: isPremium === 'true',
      videoUrl: `/uploads/${req.files.video[0].filename}`,
      thumbnailUrl: `/uploads/${req.files.thumbnail[0].filename}`,
      uploader: req.user._id
    });
    
    await movie.save();
    res.status(201).json(movie);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get All Movies
app.get('/api/movies', auth, async (req, res) => {
  try {
    const { filter = 'all', search = '', genre = '' } = req.query;
    let query = {};
    
    // Apply premium filter
    if (!req.user.isPremium) {
      query.isPremium = false;
    }
    
    // Apply genre filter
    if (genre && genre !== 'all') {
      query.genre = { $in: [genre] };
    }
    
    // Apply search filter
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { director: { $regex: search, $options: 'i' } }
      ];
    }
    
    const movies = await Movie.find(query).sort({ uploadedAt: -1 });
    res.json(movies);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Single Movie
app.get('/api/movies/:id', auth, async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id);
    
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }
    
    // Check premium access
    if (movie.isPremium && !req.user.isPremium) {
      return res.status(403).json({ error: 'Premium subscription required' });
    }
    
    // Increment views
    movie.views += 1;
    await movie.save();
    
    res.json(movie);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update User to Premium
app.post('/api/user/upgrade', auth, async (req, res) => {
  try {
    const { months = 1 } = req.body;
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + months);
    
    req.user.isPremium = true;
    req.user.premiumExpires = expiryDate;
    await req.user.save();
    
    res.json({ 
      success: true, 
      premiumExpires: expiryDate,
      message: `Upgraded to premium for ${months} month(s)`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add to Favorites
app.post('/api/movies/:id/favorite', auth, async (req, res) => {
  try {
    const movieId = req.params.id;
    const user = req.user;
    
    if (!user.favorites.includes(movieId)) {
      user.favorites.push(movieId);
      await user.save();
    }
    
    res.json({ success: true, favorites: user.favorites });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});