const { Server } = require('socket.io');
const Room = require('../models/Room');
const Message = require('../models/Message');

class WatchPartyService {
  constructor(server) {
    this.io = new Server(server, {
      cors: {
        origin: process.env.FRONTEND_URL,
        methods: ["GET", "POST"]
      }
    });
    
    this.rooms = new Map();
    this.initializeSocket();
  }

  initializeSocket() {
    this.io.on('connection', (socket) => {
      console.log('User connected:', socket.id);

      socket.on('join-room', async (data) => {
        const { roomId, userId, username } = data;
        
        // Join socket room
        socket.join(roomId);
        
        // Add user to room in memory
        if (!this.rooms.has(roomId)) {
          this.rooms.set(roomId, new Set());
        }
        this.rooms.get(roomId).add({ socketId: socket.id, userId, username });
        
        // Get room details from database
        const room = await Room.findById(roomId).populate('host', 'username');
        
        // Send current room state to new user
        socket.emit('room-state', {
          room,
          users: Array.from(this.rooms.get(roomId)),
          isHost: room.host._id.toString() === userId
        });
        
        // Notify other users
        socket.to(roomId).emit('user-joined', {
          userId,
          username,
          socketId: socket.id,
          timestamp: new Date()
        });
      });

      socket.on('sync-playback', (data) => {
        const { roomId, currentTime, isPlaying } = data;
        socket.to(roomId).emit('playback-synced', {
          currentTime,
          isPlaying,
          syncedBy: socket.id,
          timestamp: new Date()
        });
      });

      socket.on('send-message', async (data) => {
        const { roomId, userId, username, message } = data;
        
        // Save message to database
        const newMessage = new Message({
          room: roomId,
          user: userId,
          username,
          message,
          timestamp: new Date()
        });
        await newMessage.save();
        
        // Broadcast message to room
        this.io.to(roomId).emit('new-message', {
          userId,
          username,
          message,
          timestamp: newMessage.timestamp,
          messageId: newMessage._id
        });
      });

      socket.on('leave-room', (data) => {
        const { roomId, userId } = data;
        
        socket.leave(roomId);
        
        if (this.rooms.has(roomId)) {
          const roomUsers = this.rooms.get(roomId);
          roomUsers.delete({ socketId: socket.id, userId });
          
          if (roomUsers.size === 0) {
            this.rooms.delete(roomId);
          }
        }
        
        socket.to(roomId).emit('user-left', {
          userId,
          socketId: socket.id,
          timestamp: new Date()
        });
      });

      socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        
        // Remove user from all rooms
        for (const [roomId, users] of this.rooms.entries()) {
          for (const user of users) {
            if (user.socketId === socket.id) {
              users.delete(user);
              
              if (users.size === 0) {
                this.rooms.delete(roomId);
              } else {
                this.io.to(roomId).emit('user-left', {
                  userId: user.userId,
                  socketId: socket.id,
                  timestamp: new Date()
                });
              }
              break;
            }
          }
        }
      });
    });
  }

  async createRoom(movieId, hostId, settings = {}) {
    const room = new Room({
      movie: movieId,
      host: hostId,
      settings: {
        isPrivate: settings.isPrivate || false,
        password: settings.password || null,
        maxUsers: settings.maxUsers || 20,
        allowChat: settings.allowChat !== false,
        allowPlaybackControl: settings.allowPlaybackControl !== false
      },
      createdAt: new Date()
    });

    await room.save();
    return room;
  }

  async getRoomMessages(roomId, limit = 50) {
    return Message.find({ room: roomId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
  }

  async endRoom(roomId, hostId) {
    const room = await Room.findById(roomId);
    
    if (room.host.toString() !== hostId) {
      throw new Error('Only host can end the room');
    }
    
    room.isActive = false;
    room.endedAt = new Date();
    await room.save();
    
    // Notify all users in room
    this.io.to(roomId).emit('room-ended', {
      reason: 'Host ended the room',
      timestamp: new Date()
    });
    
    // Disconnect all users from socket room
    const sockets = await this.io.in(roomId).fetchSockets();
    sockets.forEach(socket => {
      socket.leave(roomId);
      socket.emit('redirect', { url: '/' });
    });
    
    return room;
  }
}

module.exports = WatchPartyService;