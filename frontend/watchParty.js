import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import io from 'socket.io-client';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const WatchParty = ({ movieId, onClose }) => {
  const [socket, setSocket] = useState(null);
  const [room, setRoom] = useState(null);
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [playbackState, setPlaybackState] = useState({
    currentTime: 0,
    isPlaying: false
  });
  
  const { user } = useAuth();
  const videoRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const newSocket = io(process.env.REACT_APP_SOCKET_URL);
    setSocket(newSocket);

    return () => {
      if (newSocket) {
        newSocket.disconnect();
      }
    };
  }, []);

  useEffect(() => {
    if (!socket || !user) return;

    socket.on('room-state', (data) => {
      setRoom(data.room);
      setUsers(data.users);
      setIsHost(data.isHost);
    });

    socket.on('user-joined', (userData) => {
      setUsers(prev => [...prev, userData]);
    });

    socket.on('user-left', (userData) => {
      setUsers(prev => prev.filter(u => u.socketId !== userData.socketId));
    });

    socket.on('playback-synced', (data) => {
      if (data.syncedBy !== socket.id && videoRef.current) {
        videoRef.current.currentTime = data.currentTime;
        if (data.isPlaying) {
          videoRef.current.play();
        } else {
          videoRef.current.pause();
        }
      }
    });

    socket.on('new-message', (message) => {
      setMessages(prev => [...prev, message]);
      scrollToBottom();
    });

    socket.on('room-ended', () => {
      alert('The host ended the watch party');
      onClose();
    });

    return () => {
      socket.off('room-state');
      socket.off('user-joined');
      socket.off('user-left');
      socket.off('playback-synced');
      socket.off('new-message');
      socket.off('room-ended');
    };
  }, [socket, user]);

  const createRoom = async () => {
    try {
      const response = await axios.post('/api/watch-party/create', {
        movieId,
        settings: {
          isPrivate: false,
          maxUsers: 20
        }
      });

      socket.emit('join-room', {
        roomId: response.data._id,
        userId: user.id,
        username: user.username
      });
    } catch (error) {
      console.error('Error creating room:', error);
    }
  };

  const joinRoom = (roomId) => {
    socket.emit('join-room', {
      roomId,
      userId: user.id,
      username: user.username
    });
  };

  const handlePlaybackChange = (time, playing) => {
    setPlaybackState({ currentTime: time, isPlaying: playing });
    
    if (socket && room) {
      socket.emit('sync-playback', {
        roomId: room._id,
        currentTime: time,
        isPlaying: playing
      });
    }
  };

  const sendMessage = () => {
    if (!newMessage.trim() || !socket || !room) return;

    socket.emit('send-message', {
      roomId: room._id,
      userId: user.id,
      username: user.username,
      message: newMessage
    });

    setNewMessage('');
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const endRoom = async () => {
    if (!isHost) return;

    try {
      await axios.post(`/api/watch-party/${room._id}/end`);
      onClose();
    } catch (error) {
      console.error('Error ending room:', error);
    }
  };

  return (
    <div className="watch-party-container">
      <div className="watch-party-header">
        <h3>
          <i className="fas fa-users"></i> Watch Party
          {room && ` • ${users.length} Watching`}
        </h3>
        <button className="close-btn" onClick={onClose}>
          <i className="fas fa-times"></i>
        </button>
      </div>

      <div className="watch-party-content">
        <div className="video-section">
          <video
            ref={videoRef}
            src={room?.movie?.videoUrl}
            controls
            onPlay={() => handlePlaybackChange(videoRef.current?.currentTime, true)}
            onPause={() => handlePlaybackChange(videoRef.current?.currentTime, false)}
            onTimeUpdate={() => {
              if (videoRef.current) {
                handlePlaybackChange(videoRef.current.currentTime, !videoRef.current.paused);
              }
            }}
          />
        </div>

        <div className="chat-section">
          <div className="users-list">
            <h4>Participants</h4>
            <div className="users-grid">
              {users.map(u => (
                <div key={u.socketId} className="user-chip">
                  <div className="user-avatar">
                    {u.username.charAt(0).toUpperCase()}
                  </div>
                  <span>{u.username}</span>
                  {u.userId === room?.host?._id && (
                    <i className="fas fa-crown host-badge"></i>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="chat-container">
            <div className="messages-list">
              {messages.map((msg, index) => (
                <div 
                  key={index} 
                  className={`message ${msg.userId === user.id ? 'own' : ''}`}
                >
                  <div className="message-header">
                    <strong>{msg.username}</strong>
                    <small>{new Date(msg.timestamp).toLocaleTimeString()}</small>
                  </div>
                  <div className="message-content">{msg.message}</div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="message-input">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                placeholder="Type a message..."
              />
              <button onClick={sendMessage}>
                <i className="fas fa-paper-plane"></i>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="watch-party-controls">
        {isHost && (
          <button className="btn-end-party" onClick={endRoom}>
            <i className="fas fa-sign-out-alt"></i> End Party
          </button>
        )}
        <button className="btn-invite">
          <i className="fas fa-share"></i> Invite Friends
        </button>
        <button className="btn-sync">
          <i className="fas fa-sync"></i> Sync Playback
        </button>
      </div>
    </div>
  );
};

export default WatchParty;