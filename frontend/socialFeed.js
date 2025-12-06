import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const SocialFeed = () => {
  const [posts, setPosts] = useState([]);
  const [newPost, setNewPost] = useState('');
  const [postType, setPostType] = useState('thought');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [rating, setRating] = useState(3);
  const [movieSearch, setMovieSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [commentInputs, setCommentInputs] = useState({});
  
  const { user } = useAuth();
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchFeed();
    fetchSuggestedUsers();
  }, []);

  const fetchFeed = async () => {
    try {
      const response = await axios.get('/api/social/feed');
      setPosts(response.data);
    } catch (error) {
      console.error('Error fetching feed:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSuggestedUsers = async () => {
    try {
      const response = await axios.get('/api/social/suggested-users');
      setSuggestedUsers(response.data);
    } catch (error) {
      console.error('Error fetching suggested users:', error);
    }
  };

  const searchMovies = async (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await axios.get('/api/movies/search', {
        params: { q: query, limit: 5 }
      });
      setSearchResults(response.data);
    } catch (error) {
      console.error('Error searching movies:', error);
    }
  };

  const createPost = async () => {
    if (!newPost.trim() && !selectedMovie) {
      alert('Please enter content or select a movie');
      return;
    }

    try {
      const postData = {
        content: newPost,
        type: postType,
        movie: selectedMovie?._id,
        rating: postType === 'review' ? rating : null,
        spoiler: postType === 'review' || postType === 'thought'
      };

      const response = await axios.post('/api/social/posts', postData);

      setPosts([response.data, ...posts]);
      setNewPost('');
      setSelectedMovie(null);
      setRating(3);
      setMovieSearch('');
      setSearchResults([]);
      
      // Show success message
      alert('Post created successfully!');
    } catch (error) {
      console.error('Error creating post:', error);
      alert(error.response?.data?.error || 'Failed to create post');
    }
  };

  const likePost = async (postId) => {
    try {
      await axios.post(`/api/social/posts/${postId}/like`);
      
      setPosts(posts.map(post => {
        if (post._id === postId) {
          const isLiked = post.likes?.some(like => like._id === user?.id || like === user?.id);
          return {
            ...post,
            likes: isLiked 
              ? post.likes.filter(like => {
                  const likeId = like._id || like;
                  return likeId !== user?.id;
                })
              : [...(post.likes || []), { _id: user?.id, username: user?.username }]
          };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error liking post:', error);
    }
  };

  const commentPost = async (postId) => {
    const comment = commentInputs[postId];
    if (!comment?.trim()) return;

    try {
      const response = await axios.post(`/api/social/posts/${postId}/comment`, {
        content: comment
      });

      setPosts(posts.map(post => {
        if (post._id === postId) {
          return {
            ...post,
            comments: [...(post.comments || []), response.data]
          };
        }
        return post;
      }));

      // Clear comment input
      setCommentInputs(prev => ({ ...prev, [postId]: '' }));
    } catch (error) {
      console.error('Error commenting:', error);
    }
  };

  const followUser = async (userId) => {
    try {
      await axios.post(`/api/social/follow/${userId}`);
      fetchSuggestedUsers();
      
      // Update suggested users list
      setSuggestedUsers(prev => prev.filter(u => u._id !== userId));
    } catch (error) {
      console.error('Error following user:', error);
    }
  };

  const handleMovieSelect = (movie) => {
    setSelectedMovie(movie);
    setMovieSearch(movie.title);
    setSearchResults([]);
  };

  const handleCommentInputChange = (postId, value) => {
    setCommentInputs(prev => ({ ...prev, [postId]: value }));
  };

  const handleKeyPress = (e, postId) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commentPost(postId);
    }
  };

  const isPostLiked = (post) => {
    return post.likes?.some(like => {
      const likeId = like._id || like;
      return likeId === user?.id;
    });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderStars = (rating) => {
    return (
      <div className="star-rating">
        {[1, 2, 3, 4, 5].map(star => (
          <i
            key={star}
            className={`fas fa-star ${star <= rating ? 'active' : ''}`}
            onClick={() => setRating(star)}
          ></i>
        ))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading feed...</p>
      </div>
    );
  }

  return (
    <div className="social-feed">
      <div className="feed-layout">
        {/* Left Sidebar - Suggested Users */}
        <div className="feed-sidebar">
          <div className="sidebar-card">
            <h3>Suggested Users</h3>
            <div className="suggested-users">
              {suggestedUsers.length > 0 ? (
                suggestedUsers.map(suggestedUser => (
                  <div key={suggestedUser._id} className="suggested-user">
                    <img 
                      src={suggestedUser.avatar || `https://ui-avatars.com/api/?name=${suggestedUser.username}`}
                      alt={suggestedUser.username}
                      className="user-avatar-small"
                    />
                    <div className="user-info">
                      <strong>{suggestedUser.username}</strong>
                      <small>{suggestedUser.followers?.length || 0} followers</small>
                    </div>
                    <button 
                      className="btn-follow"
                      onClick={() => followUser(suggestedUser._id)}
                    >
                      Follow
                    </button>
                  </div>
                ))
              ) : (
                <p className="empty-message">No suggested users</p>
              )}
            </div>
          </div>

          <div className="sidebar-card">
            <h3>Trending Movies</h3>
            <div className="trending-movies">
              {posts.slice(0, 3).map(post => post.movie && (
                <div key={post.movie._id} className="trending-movie">
                  <img src={post.movie.thumbnailUrl} alt={post.movie.title} />
                  <div>
                    <strong>{post.movie.title}</strong>
                    <small>{post.movie.year} • {post.comments?.length || 0} discussions</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Main Feed */}
        <div className="feed-main">
          {/* Create Post Card */}
          <div className="create-post-card">
            <div className="post-header">
              <img 
                src={user?.avatar || `https://ui-avatars.com/api/?name=${user?.username}&background=8B4513&color=fff`} 
                alt={user?.username}
                className="user-avatar"
              />
              <textarea
                value={newPost}
                onChange={(e) => setNewPost(e.target.value)}
                placeholder="Share your thoughts about movies..."
                rows="3"
                className="post-textarea"
              />
            </div>
            
            <div className="post-options">
              <div className="option-row">
                <select 
                  value={postType} 
                  onChange={(e) => setPostType(e.target.value)}
                  className="post-type-select"
                >
                  <option value="thought">Thought</option>
                  <option value="review">Review</option>
                  <option value="recommendation">Recommendation</option>
                  <option value="watchlist">Watchlist</option>
                </select>
                
                {postType === 'review' && (
                  <div className="rating-selector">
                    <span>Rating: </span>
                    {renderStars(rating)}
                  </div>
                )}
              </div>
              
              <div className="movie-attachment">
                <div className="movie-search">
                  <input
                    type="text"
                    value={movieSearch}
                    onChange={(e) => {
                      setMovieSearch(e.target.value);
                      searchMovies(e.target.value);
                    }}
                    placeholder="Attach a movie..."
                    className="movie-search-input"
                  />
                  {selectedMovie && (
                    <div className="selected-movie">
                      <img src={selectedMovie.thumbnailUrl} alt={selectedMovie.title} />
                      <span>{selectedMovie.title}</span>
                      <button 
                        className="remove-movie"
                        onClick={() => {
                          setSelectedMovie(null);
                          setMovieSearch('');
                        }}
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
                
                {searchResults.length > 0 && (
                  <div className="search-results">
                    {searchResults.map(movie => (
                      <div 
                        key={movie._id}
                        className="search-result-item"
                        onClick={() => handleMovieSelect(movie)}
                      >
                        <img src={movie.thumbnailUrl} alt={movie.title} />
                        <div>
                          <strong>{movie.title}</strong>
                          <small>{movie.year} • {movie.genre.join(', ')}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            
            <div className="post-actions">
              <div className="action-icons">
                <button className="action-icon">
                  <i className="fas fa-image"></i>
                </button>
                <button className="action-icon">
                  <i className="fas fa-video"></i>
                </button>
                <button className="action-icon">
                  <i className="fas fa-smile"></i>
                </button>
              </div>
              
              <button 
                className="btn-post"
                onClick={createPost}
                disabled={!newPost.trim() && !selectedMovie}
              >
                <i className="fas fa-paper-plane"></i> Post
              </button>
            </div>
          </div>

          {/* Posts Feed */}
          <div className="posts-feed">
            {posts.length === 0 ? (
              <div className="empty-feed">
                <i className="fas fa-comments fa-3x"></i>
                <h3>No posts yet</h3>
                <p>Be the first to share your thoughts!</p>
              </div>
            ) : (
              <AnimatePresence>
                {posts.map((post) => (
                  <motion.div
                    key={post._id}
                    className="post-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                  >
                    <div className="post-header">
                      <img 
                        src={post.user?.avatar || `https://ui-avatars.com/api/?name=${post.user?.username}`}
                        alt={post.user?.username}
                        className="post-user-avatar"
                      />
                      <div className="post-user-info">
                        <div className="user-details">
                          <strong>{post.user?.username}</strong>
                          {post.user?.isPremium && (
                            <span className="premium-badge">
                              <i className="fas fa-crown"></i>
                            </span>
                          )}
                        </div>
                        <small>{formatDate(post.createdAt)} • {post.type}</small>
                      </div>
                    </div>

                    {post.movie && (
                      <div className="post-movie-attachment">
                        <img src={post.movie.thumbnailUrl} alt={post.movie.title} />
                        <div className="movie-info">
                          <h4>{post.movie.title}</h4>
                          <p>{post.movie.year} • {post.movie.genre.join(', ')}</p>
                          {post.rating && (
                            <div className="post-rating">
                              {[1, 2, 3, 4, 5].map(star => (
                                <i
                                  key={star}
                                  className={`fas fa-star ${star <= post.rating ? 'active' : ''}`}
                                ></i>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="post-content">
                      <p>{post.content}</p>
                      {post.spoiler && (
                        <div className="spoiler-warning">
                          <i className="fas fa-exclamation-triangle"></i>
                          <span>Contains spoilers</span>
                        </div>
                      )}
                    </div>

                    <div className="post-stats">
                      <span>{post.likes?.length || 0} likes</span>
                      <span>{post.comments?.length || 0} comments</span>
                    </div>

                    <div className="post-actions">
                      <button 
                        className={`action-btn ${isPostLiked(post) ? 'liked' : ''}`}
                        onClick={() => likePost(post._id)}
                      >
                        <i className={`fas fa-heart ${isPostLiked(post) ? 'active' : ''}`}></i>
                        {isPostLiked(post) ? 'Liked' : 'Like'}
                      </button>
                      <button className="action-btn">
                        <i className="fas fa-comment"></i> Comment
                      </button>
                      <button className="action-btn">
                        <i className="fas fa-share"></i> Share
                      </button>
                    </div>

                    {/* Comments Section */}
                    <div className="comments-section">
                      <div className="comments-list">
                        {post.comments?.slice(0, 3).map(comment => (
                          <div key={comment._id} className="comment-item">
                            <img 
                              src={comment.user?.avatar || `https://ui-avatars.com/api/?name=${comment.user?.username}`}
                              alt={comment.user?.username}
                              className="comment-avatar"
                            />
                            <div className="comment-content">
                              <div className="comment-header">
                                <strong>{comment.user?.username}</strong>
                                <small>{formatDate(comment.createdAt)}</small>
                              </div>
                              <p>{comment.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                      
                      <div className="comment-input">
                        <img 
                          src={user?.avatar || `https://ui-avatars.com/api/?name=${user?.username}`}
                          alt={user?.username}
                          className="comment-avatar"
                        />
                        <input
                          type="text"
                          value={commentInputs[post._id] || ''}
                          onChange={(e) => handleCommentInputChange(post._id, e.target.value)}
                          onKeyPress={(e) => handleKeyPress(e, post._id)}
                          placeholder="Write a comment..."
                          className="comment-field"
                        />
                        <button 
                          className="btn-comment"
                          onClick={() => commentPost(post._id)}
                          disabled={!commentInputs[post._id]?.trim()}
                        >
                          <i className="fas fa-paper-plane"></i>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SocialFeed;