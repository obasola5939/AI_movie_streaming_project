class MovieStreamingApp {
    constructor() {
        this.currentUser = null;
        this.movies = [];
        this.currentFilter = 'all';
        this.baseUrl = 'http://localhost:5000/api';
        
        this.init();
    }
    
    init() {
        this.checkAuthStatus();
        this.setupEventListeners();
        this.loadMovies();
        this.initializeAnimations();
    }
    
    checkAuthStatus() {
        const token = localStorage.getItem('token');
        const user = localStorage.getItem('user');
        
        if (token && user) {
            this.currentUser = JSON.parse(user);
            this.updateUIForLoggedInUser();
        }
    }
    
    setupEventListeners() {
        // Auth modals
        document.getElementById('loginBtn')?.addEventListener('click', (e) => {
            e.preventDefault();
            this.showModal('authModal');
        });
        
        document.getElementById('registerBtn')?.addEventListener('click', (e) => {
            e.preventDefault();
            this.showModal('authModal');
            this.switchAuthTab('register');
        });
        
        document.getElementById('uploadBtn')?.addEventListener('click', (e) => {
            e.preventDefault();
            this.showModal('uploadModal');
        });
        
        document.getElementById('logoutBtn')?.addEventListener('click', (e) => {
            e.preventDefault();
            this.logout();
        });
        
        // Modal close buttons
        document.querySelectorAll('.close-modal, .close-player').forEach(btn => {
            btn.addEventListener('click', () => {
                this.hideAllModals();
            });
        });
        
        // Auth forms
        document.getElementById('loginForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.login();
        });
        
        document.getElementById('registerForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.register();
        });
        
        // Upload form
        document.getElementById('uploadForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.uploadMovie();
        });
        
        // Auth tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.tab;
                this.switchAuthTab(tab);
            });
        });
        
        // Search
        document.getElementById('searchBtn')?.addEventListener('click', () => {
            this.searchMovies();
        });
        
        document.getElementById('searchInput')?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchMovies();
            }
        });
        
        // Filters
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.currentFilter = btn.dataset.filter;
                this.applyFilters();
            });
        });
        
        document.getElementById('genreFilter')?.addEventListener('change', () => {
            this.applyFilters();
        });
        
        // Premium subscription
        document.getElementById('goPremium')?.addEventListener('click', () => {
            document.getElementById('premium')?.scrollIntoView({ behavior: 'smooth' });
        });
        
        document.querySelectorAll('.subscribe-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.upgradeToPremium(btn.dataset.plan);
            });
        });
        
        // Movie player
        document.getElementById('startWatching')?.addEventListener('click', () => {
            document.getElementById('movies')?.scrollIntoView({ behavior: 'smooth' });
        });
        
        // Click outside modals to close
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.hideAllModals();
            }
        });
        
        // Mobile menu
        document.querySelector('.mobile-menu-btn')?.addEventListener('click', () => {
            this.toggleMobileMenu();
        });
    }
    
    initializeAnimations() {
        // Intersection Observer for scroll animations
        const observerOptions = {
            threshold: 0.1,
            rootMargin: '0px 0px -50px 0px'
        };
        
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('animate__animated', 'animate__fadeInUp');
                }
            });
        }, observerOptions);
        
        // Observe all movie cards
        document.querySelectorAll('.movie-card').forEach(card => {
            observer.observe(card);
        });
    }
    
    async loadMovies() {
        try {
            const response = await fetch(`${this.baseUrl}/movies`, {
                headers: this.getAuthHeaders()
            });
            
            if (response.ok) {
                this.movies = await response.json();
                this.renderMovies();
            } else if (response.status === 401) {
                // Not logged in, redirect to login
                this.showModal('authModal');
            }
        } catch (error) {
            console.error('Error loading movies:', error);
            this.showError('Failed to load movies');
        }
    }
    
    renderMovies() {
        const grid = document.getElementById('moviesGrid');
        if (!grid) return;
        
        grid.innerHTML = '';
        
        this.movies.forEach(movie => {
            const card = this.createMovieCard(movie);
            grid.appendChild(card);
        });
        
        // Re-initialize animations for new cards
        this.initializeAnimations();
    }
    
    createMovieCard(movie) {
        const card = document.createElement('div');
        card.className = 'movie-card';
        card.dataset.id = movie._id;
        card.dataset.premium = movie.isPremium;
        card.dataset.genre = movie.genre.join(',');
        
        const isLocked = movie.isPremium && (!this.currentUser || !this.currentUser.isPremium);
        
        card.innerHTML = `
            <div class="movie-image">
                <img src="${movie.thumbnailUrl}" alt="${movie.title}" 
                     onerror="this.src='https://via.placeholder.com/300x200/2D2D2D/FFFFFF?text=No+Image'">
                ${movie.isPremium ? '<div class="premium-badge"><i class="fas fa-crown"></i> PREMIUM</div>' : ''}
                ${isLocked ? `
                    <div class="locked-overlay">
                        <i class="fas fa-lock fa-2x"></i>
                        <span>Premium Content</span>
                    </div>
                ` : ''}
                <div class="movie-overlay">
                    <button class="play-btn">
                        <i class="fas fa-play"></i>
                    </button>
                </div>
            </div>
            <div class="movie-info">
                <h3 class="movie-title">${movie.title}</h3>
                <p class="movie-genre">${movie.genre.join(', ')} • ${movie.year}</p>
                <div class="movie-meta">
                    <span>${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m</span>
                    <span class="rating">
                        <i class="fas fa-star"></i> ${movie.rating.toFixed(1)}
                    </span>
                </div>
            </div>
        `;
        
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.play-btn')) return;
            e.stopPropagation();
            this.playMovie(movie);
        });
        
        return card;
    }
    
    async playMovie(movie) {
        // Check premium access
        if (movie.isPremium && (!this.currentUser || !this.currentUser.isPremium)) {
            this.showPremiumPrompt();
            return;
        }
        
        try {
            const response = await fetch(`${this.baseUrl}/movies/${movie._id}`, {
                headers: this.getAuthHeaders()
            });
            
            if (response.ok) {
                const movieData = await response.json();
                this.showMoviePlayer(movieData);
            } else if (response.status === 403) {
                this.showPremiumPrompt();
            }
        } catch (error) {
            console.error('Error loading movie:', error);
            this.showError('Failed to load movie');
        }
    }
    
    showMoviePlayer(movie) {
        const playerModal = document.getElementById('playerModal');
        const player = document.getElementById('moviePlayer');
        const favoriteBtn = document.getElementById('favoriteBtn');
        
        document.getElementById('playerTitle').textContent = movie.title;
        document.getElementById('playerYear').textContent = movie.year;
        document.getElementById('playerDuration').textContent = 
            `${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m`;
        document.getElementById('playerRating').textContent = `${movie.rating.toFixed(1)} ⭐`;
        document.getElementById('playerDescription').textContent = movie.description;
        
        const premiumBadge = document.getElementById('playerPremiumBadge');
        if (movie.isPremium) {
            premiumBadge.innerHTML = '<i class="fas fa-crown"></i> PREMIUM';
            premiumBadge.style.display = 'inline-block';
        } else {
            premiumBadge.style.display = 'none';
        }
        
        player.src = movie.videoUrl;
        
        // Check if movie is in favorites
        if (this.currentUser && this.currentUser.favorites?.includes(movie._id)) {
            favoriteBtn.classList.add('active');
            favoriteBtn.innerHTML = '<i class="fas fa-heart"></i> Remove from Favorites';
        } else {
            favoriteBtn.classList.remove('active');
            favoriteBtn.innerHTML = '<i class="far fa-heart"></i> Add to Favorites';
        }
        
        favoriteBtn.onclick = () => this.toggleFavorite(movie._id, favoriteBtn);
        
        playerModal.classList.add('show');
    }
    
    async toggleFavorite(movieId, button) {
        if (!this.currentUser) {
            this.showModal('authModal');
            return;
        }
        
        try {
            const response = await fetch(`${this.baseUrl}/movies/${movieId}/favorite`, {
                method: 'POST',
                headers: this.getAuthHeaders()
            });
            
            if (response.ok) {
                const data = await response.json();
                
                if (button.classList.contains('active')) {
                    button.classList.remove('active');
                    button.innerHTML = '<i class="far fa-heart"></i> Add to Favorites';
                    this.showNotification('Removed from favorites');
                } else {
                    button.classList.add('active');
                    button.innerHTML = '<i class="fas fa-heart"></i> Remove from Favorites';
                    this.showNotification('Added to favorites');
                }
            }
        } catch (error) {
            console.error('Error toggling favorite:', error);
            this.showError('Failed to update favorites');
        }
    }
    
    async login() {
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        
        try {
            const response = await fetch(`${this.baseUrl}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                this.currentUser = data.user;
                
                this.updateUIForLoggedInUser();
                this.hideAllModals();
                this.showNotification('Login successful!');
                
                // Reload movies to reflect premium status
                this.loadMovies();
            } else {
                this.showError(data.error || 'Login failed');
            }
        } catch (error) {
            console.error('Login error:', error);
            this.showError('Login failed. Please try again.');
        }
    }
    
    async register() {
        const username = document.getElementById('registerUsername').value;
        const email = document.getElementById('registerEmail').value;
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('registerConfirmPassword').value;
        
        if (password !== confirmPassword) {
            this.showError('Passwords do not match');
            return;
        }
        
        try {
            const response = await fetch(`${this.baseUrl}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, email, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                this.currentUser = data.user;
                
                this.updateUIForLoggedInUser();
                this.hideAllModals();
                this.showNotification('Registration successful!');
                
                this.loadMovies();
            } else {
                this.showError(data.error || 'Registration failed');
            }
        } catch (error) {
            console.error('Registration error:', error);
            this.showError('Registration failed. Please try again.');
        }
    }
    
    async uploadMovie() {
        if (!this.currentUser) {
            this.showModal('authModal');
            return;
        }
        
        const formData = new FormData();
        formData.append('title', document.getElementById('movieTitle').value);
        formData.append('description', document.getElementById('movieDescription').value);
        formData.append('genre', Array.from(document.getElementById('movieGenre').selectedOptions)
            .map(option => option.value).join(','));
        formData.append('duration', document.getElementById('movieDuration').value);
        formData.append('year', document.getElementById('movieYear').value);
        formData.append('director', document.getElementById('movieDirector').value);
        formData.append('cast', document.getElementById('movieCast').value);
        formData.append('isPremium', document.getElementById('movieIsPremium').checked);
        formData.append('video', document.getElementById('movieVideo').files[0]);
        formData.append('thumbnail', document.getElementById('movieThumbnail').files[0]);
        
        try {
            const response = await fetch(`${this.baseUrl}/movies/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: formData
            });
            
            if (response.ok) {
                this.hideAllModals();
                this.showNotification('Movie uploaded successfully!');
                this.loadMovies();
                
                // Reset form
                document.getElementById('uploadForm').reset();
            } else {
                const data = await response.json();
                this.showError(data.error || 'Upload failed');
            }
        } catch (error) {
            console.error('Upload error:', error);
            this.showError('Upload failed. Please try again.');
        }
    }
    
    async upgradeToPremium(plan) {
        if (!this.currentUser) {
            this.showModal('authModal');
            return;
        }
        
        const months = plan === 'yearly' ? 12 : 1;
        
        try {
            const response = await fetch(`${this.baseUrl}/user/upgrade`, {
                method: 'POST',
                headers: this.getAuthHeaders(),
                body: JSON.stringify({ months })
            });
            
            if (response.ok) {
                const data = await response.json();
                
                // Update user data
                this.currentUser.isPremium = true;
                localStorage.setItem('user', JSON.stringify(this.currentUser));
                
                this.updateUIForLoggedInUser();
                this.showNotification('Upgraded to Premium! Enjoy exclusive content.');
                
                // Reload movies to show premium content
                this.loadMovies();
            } else {
                this.showError('Upgrade failed. Please try again.');
            }
        } catch (error) {
            console.error('Upgrade error:', error);
            this.showError('Upgrade failed. Please try again.');
        }
    }
    
    searchMovies() {
        const searchTerm = document.getElementById('searchInput').value.toLowerCase();
        const cards = document.querySelectorAll('.movie-card');
        
        cards.forEach(card => {
            const title = card.querySelector('.movie-title').textContent.toLowerCase();
            const genre = card.querySelector('.movie-genre').textContent.toLowerCase();
            
            if (title.includes(searchTerm) || genre.includes(searchTerm)) {
                card.style.display = 'block';
            } else {
                card.style.display = 'none';
            }
        });
    }
    
    applyFilters() {
        const cards = document.querySelectorAll('.movie-card');
        const genreFilter = document.getElementById('genreFilter').value;
        
        cards.forEach(card => {
            const isPremium = card.dataset.premium === 'true';
            const genre = card.dataset.genre;
            
            let shouldShow = true;
            
            // Apply premium filter
            if (this.currentFilter === 'premium' && !isPremium) shouldShow = false;
            if (this.currentFilter === 'free' && isPremium) shouldShow = false;
            
            // Apply genre filter
            if (genreFilter !== 'all' && !genre.includes(genreFilter)) {
                shouldShow = false;
            }
            
            card.style.display = shouldShow ? 'block' : 'none';
        });
    }
    
    updateUIForLoggedInUser() {
        const username = document.getElementById('username');
        const uploadBtn = document.getElementById('uploadBtn');
        const profileBtn = document.getElementById('profileBtn');
        const logoutBtn = document.getElementById('logoutBtn');
        const loginBtn = document.getElementById('loginBtn');
        const registerBtn = document.getElementById('registerBtn');
        
        if (this.currentUser) {
            username.textContent = this.currentUser.username;
            
            // Show user-specific buttons
            [uploadBtn, profileBtn, logoutBtn].forEach(btn => {
                btn?.classList.remove('hidden');
            });
            
            // Hide auth buttons
            [loginBtn, registerBtn].forEach(btn => {
                btn?.classList.add('hidden');
            });
        }
    }
    
    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        this.currentUser = null;
        
        // Reset UI
        document.getElementById('username').textContent = 'Guest';
        document.querySelectorAll('.hidden').forEach(el => {
            el.classList.remove('hidden');
        });
        
        document.getElementById('uploadBtn').classList.add('hidden');
        document.getElementById('profileBtn').classList.add('hidden');
        document.getElementById('logoutBtn').classList.add('hidden');
        
        this.showNotification('Logged out successfully');
        this.loadMovies();
    }
    
    getAuthHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };
        
        const token = localStorage.getItem('token');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        
        return headers;
    }
    
    showModal(modalId) {
        this.hideAllModals();
        document.getElementById(modalId)?.classList.add('show');
        document.body.style.overflow = 'hidden';
    }
    
    hideAllModals() {
        document.querySelectorAll('.modal, .player-modal').forEach(modal => {
            modal.classList.remove('show');
        });
        document.body.style.overflow = '';
    }
    
    switchAuthTab(tab) {
        document.querySelectorAll('.auth-form').forEach(form => {
            form.classList.remove('active');
        });
        
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        document.getElementById(`${tab}Form`)?.classList.add('active');
        document.querySelector(`[data-tab="${tab}"]`)?.classList.add('active');
    }
    
    showPremiumPrompt() {
        this.showNotification('This content requires a Premium subscription', 'warning');
        setTimeout(() => {
            document.getElementById('premium')?.scrollIntoView({ behavior: 'smooth' });
        }, 1000);
    }
    
    showNotification(message, type = 'success') {
        // Remove existing notification
        const existing = document.querySelector('.notification');
        if (existing) existing.remove();
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i>
            <span>${message}</span>
            <button class="notification-close"><i class="fas fa-times"></i></button>
        `;
        
        document.body.appendChild(notification);
        
        // Add styles for notification
        if (!document.querySelector('#notification-styles')) {
            const style = document.createElement('style');
            style.id = 'notification-styles';
            style.textContent = `
                .notification {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: var(--card-bg);
                    color: var(--text-light);
                    padding: 15px 20px;
                    border-radius: 10px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 9999;
                    box-shadow: var(--shadow);
                    border-left: 4px solid var(--success);
                    animation: slideIn 0.3s ease;
                    max-width: 400px;
                }
                .notification.warning {
                    border-left-color: var(--warning);
                }
                .notification.error {
                    border-left-color: var(--danger);
                }
                .notification-close {
                    background: none;
                    border: none;
                    color: var(--text-gray);
                    cursor: pointer;
                    margin-left: auto;
                }
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
            `;
            document.head.appendChild(style);
        }
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 5000);
        
        // Close button
        notification.querySelector('.notification-close').addEventListener('click', () => {
            notification.remove();
        });
    }
    
    showError(message) {
        this.showNotification(message, 'error');
    }
    
    toggleMobileMenu() {
        const navLinks = document.querySelector('.nav-links');
        navLinks.style.display = navLinks.style.display === 'flex' ? 'none' : 'flex';
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new MovieStreamingApp();
});