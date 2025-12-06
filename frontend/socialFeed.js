import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const SocialFeed = () => {
  const [posts, setPosts] = useState([]);
  const [newPost, setNewPost] = useState('');
  const [postType, setPostType] = useState('thought');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  
  const { user } = useAuth();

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

  const createPost = async () => {
    if (!newPost.trim()) return;

    try {
      const response = await axios.post('/api/social/posts', {
        content: newPost,
        type: postType,
        movie: selectedMovie?._id,
        rating: postType === 'review' ? 4 : null
      });

      setPosts([response.data, ...posts]);
      setNewPost('');
      setSelectedMovie(null);
    } catch (error) {
      console.error('Error creating post:', error);
    }
  };

  const likePost = async (postId) => {
    try {
      await axios.post(`/api/social/posts/${postId}/like`);
      
      setPosts(posts.map(post => {
        if (post._id === postId) {
          const isLiked = post.likes.includes(user.id);
          return {
            ...post,
            likes: isLiked 
              ? post.likes.filter(id => id !== user.id)
              : [...post.likes, user.id]
          };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error liking post:', error);
    }
  };

  const commentPost = async (postId, comment) => {
    try {
      const response = await axios.post(`/api/social/posts/${postId}/comment`, {
        content: comment
      });

      setPosts(posts.map(post => {
        if (post._id === postId) {
          return {
            ...post,
            comments: [...post.comments, response.data]
          };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error commenting:', error);
    }
  };

  const followUser = async (userId) => {
    try {
      await axios.post(`/api/social/follow/${userId}`);
      fetchSuggestedUsers();
    } catch (error) {
      console.error('Error following user:', error);
    }
  };

  return (
    <div className="social-feed">
      <div className="feed-container">
        <div className="create-post-card">
          <div className="post-header">
            <img 
              src={user?.avatar || `https://ui-avatars.com/api/?name=${user?.username}`} 
              alt={user?.username}
              className="user-avatar"
            />
            <textarea
              value={newPost}
              onChange={(e) => setNewPost(e.target.value)}
              placeholder="Share your thoughts about movies..."
              rows="3"
            />
          </div>
          
          <div className="post-options">
            <select value={postType} onChange={(e) => setPostType(e.target.value)}>
              <option value="thought">Thought</option>
              <option value="review">Review</option>
              <option value="recommendation">Recommendation</option>
            </select>
            
            <button className="btn-attach">
              <i className="fas fa-film"></i> Attach Movie
            </button>
            
            <button