const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');
const cloudinaryService = require('./cloudinary');

class VideoTranscoder {
  constructor() {
    this.supportedFormats = ['mp4', 'webm', 'mov', 'avi', 'mkv'];
    this.qualityPresets = {
      '1080p': { width: 1920, height: 1080, bitrate: '5000k' },
      '720p': { width: 1280, height: 720, bitrate: '2500k' },
      '480p': { width: 854, height: 480, bitrate: '1000k' },
      '360p': { width: 640, height: 360, bitrate: '800k' }
    };
  }

  async transcodeVideo(inputPath, outputOptions) {
    return new Promise((resolve, reject) => {
      const outputPath = path.join(__dirname, '../temp', `transcoded_${Date.now()}.mp4`);
      
      const command = ffmpeg(inputPath)
        .output(outputPath)
        .videoCodec('libx264')
        .audioCodec('aac')
        .outputOptions([
          '-preset medium',
          '-crf 23',
          '-movflags +faststart',
          '-pix_fmt yuv420p'
        ]);

      // Apply quality settings
      if (outputOptions.quality) {
        const preset = this.qualityPresets[outputOptions.quality];
        if (preset) {
          command.size(`${preset.width}x${preset.height}`);
          command.videoBitrate(preset.bitrate);
        }
      }

      command
        .on('start', (commandLine) => {
          console.log('Transcoding started:', commandLine);
        })
        .on('progress', (progress) => {
          console.log(`Processing: ${progress.percent?.toFixed(2)}%`);
        })
        .on('end', async () => {
          try {
            const result = await this.uploadTranscodedVideo(outputPath, outputOptions);
            fs.unlinkSync(outputPath);
            resolve(result);
          } catch (error) {
            reject(error);
          }
        })
        .on('error', (error) => {
          reject(error);
        })
        .run();
    });
  }

  async transcodeForHLS(inputPath, outputDir) {
    return new Promise((resolve, reject) => {
      const manifestPath = path.join(outputDir, 'master.m3u8');
      const segmentPattern = path.join(outputDir, 'segment_%03d.ts');

      ffmpeg(inputPath)
        .output(manifestPath)
        .outputOptions([
          '-codec: copy',
          '-start_number 0',
          '-hls_time 10',
          '-hls_list_size 0',
          '-f hls'
        ])
        .on('start', (commandLine) => {
          console.log('HLS transcoding started:', commandLine);
        })
        .on('end', () => {
          resolve({
            manifestUrl: manifestPath,
            segments: fs.readdirSync(outputDir).filter(f => f.endsWith('.ts'))
          });
        })
        .on('error', reject)
        .run();
    });
  }

  async generateThumbnails(videoPath, timestamps = ['00:00:05', '00:01:00', '00:05:00']) {
    const thumbnails = [];
    const tempDir = path.join(__dirname, '../temp/thumbnails');
    
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    for (const timestamp of timestamps) {
      const thumbnailPath = path.join(tempDir, `thumbnail_${Date.now()}_${timestamp.replace(/:/g, '')}.jpg`);
      
      await new Promise((resolve, reject) => {
        ffmpeg(videoPath)
          .screenshots({
            timestamps: [timestamp],
            filename: path.basename(thumbnailPath),
            folder: tempDir,
            size: '1280x720'
          })
          .on('end', resolve)
          .on('error', reject);
      });

      const uploadedUrl = await cloudinaryService.uploadImage({
        buffer: fs.readFileSync(thumbnailPath)
      });

      thumbnails.push({
        timestamp,
        url: uploadedUrl.secure_url
      });

      fs.unlinkSync(thumbnailPath);
    }

    return thumbnails;
  }

  async getVideoMetadata(videoPath) {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(videoPath, (error, metadata) => {
        if (error) {
          reject(error);
        } else {
          const videoStream = metadata.streams.find(s => s.codec_type === 'video');
          const audioStream = metadata.streams.find(s => s.codec_type === 'audio');
          
          resolve({
            duration: metadata.format.duration,
            format: metadata.format.format_name,
            size: metadata.format.size,
            video: videoStream ? {
              codec: videoStream.codec_name,
              width: videoStream.width,
              height: videoStream.height,
              bitrate: videoStream.bit_rate,
              fps: eval(videoStream.r_frame_rate)
            } : null,
            audio: audioStream ? {
              codec: audioStream.codec_name,
              channels: audioStream.channels,
              bitrate: audioStream.bit_rate,
              sampleRate: audioStream.sample_rate
            } : null
          });
        }
      });
    });
  }

  async createAdaptiveStreaming(videoPath) {
    const outputDir = path.join(__dirname, '../temp/streaming', Date.now().toString());
    fs.mkdirSync(outputDir, { recursive: true });

    const qualities = ['360p', '480p', '720p', '1080p'];
    const streams = [];

    for (const quality of qualities) {
      const qualityDir = path.join(outputDir, quality);
      fs.mkdirSync(qualityDir, { recursive: true });

      const stream = await this.transcodeForHLS(videoPath, qualityDir);
      streams.push({
        quality,
        ...stream
      });
    }

    // Create master playlist
    const masterPlaylist = this.createMasterPlaylist(streams);
    const masterPath = path.join(outputDir, 'master.m3u8');
    fs.writeFileSync(masterPath, masterPlaylist);

    // Upload to Cloudinary
    const uploadedStreams = [];
    for (const stream of streams) {
      const uploaded = await cloudinaryService.uploadHLSStream(stream);
      uploadedStreams.push(uploaded);
    }

    return {
      masterPlaylistUrl: uploadedStreams[0].masterUrl,
      streams: uploadedStreams
    };
  }

  createMasterPlaylist(streams) {
    let playlist = '#EXTM3U\n';
    
    streams.forEach((stream, index) => {
      const preset = this.qualityPresets[stream.quality];
      playlist += `#EXT-X-STREAM-INF:BANDWIDTH=${preset.bitrate.replace('k', '000')},RESOLUTION=${preset.width}x${preset.height}\n`;
      playlist += `${stream.quality}/master.m3u8\n`;
    });

    return playlist;
  }

  async uploadTranscodedVideo(filePath, options) {
    const fileBuffer = fs.readFileSync(filePath);
    
    return cloudinaryService.uploadVideo(
      { buffer: fileBuffer, originalname: 'transcoded.mp4' },
      {
        folder: `movies/transcoded/${options.quality}`,
        transformation: [
          { quality: 'auto:best' },
          { fetch_format: 'mp4' }
        ]
      }
    );
  }
}

module.exports = new VideoTranscoder();