const cloudinary = require('cloudinary').v2;
const streamifier = require('streamifier');
const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

class CloudinaryService {
  async uploadVideo(file, options = {}) {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'video',
          folder: 'movies/videos',
          chunk_size: 6000000,
          eager: [
            { streaming_profile: "full_hd", format: "m3u8" },
            { width: 1280, crop: "scale", format: "mp4" },
            { width: 640, crop: "scale", format: "mp4" }
          ],
          eager_async: true,
          ...options
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );

      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    });
  }

  async uploadImage(file, options = {}) {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: 'movies/thumbnails',
          transformation: [
            { width: 1280, height: 720, crop: "fill" },
            { quality: "auto:good" }
          ],
          ...options
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );

      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    });
  }

  async generateThumbnail(videoUrl, timestamp = '00:00:05') {
    return new Promise((resolve, reject) => {
      const thumbnailPath = path.join(__dirname, '../temp', `thumbnail_${Date.now()}.jpg`);
      
      ffmpeg(videoUrl)
        .screenshots({
          timestamps: [timestamp],
          filename: thumbnailPath,
          size: '1280x720'
        })
        .on('end', async () => {
          try {
            const result = await this.uploadImage({
              buffer: fs.readFileSync(thumbnailPath)
            });
            fs.unlinkSync(thumbnailPath);
            resolve(result.secure_url);
          } catch (error) {
            reject(error);
          }
        })
        .on('error', reject);
    });
  }

  async deleteResource(publicId, resourceType = 'image') {
    return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  }

  getOptimizedVideoUrl(publicId, format = 'mp4', quality = 'auto:good') {
    return cloudinary.url(publicId, {
      resource_type: 'video',
      quality: quality,
      format: format,
      flags: 'streaming_attachment'
    });
  }
}

module.exports = new CloudinaryService();