const mongoose = require('mongoose');

const subtitleSchema = new mongoose.Schema({
  movie: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Movie',
    required: true
  },
  language: {
    type: String,
    required: true,
    enum: ['en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'zh', 'ja', 'ko', 'ar', 'hi']
  },
  languageName: {
    type: String,
    required: true
  },
  fileUrl: {
    type: String,
    required: true
  },
  format: {
    type: String,
    enum: ['srt', 'vtt', 'ass', 'ssa'],
    default: 'srt'
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  uploadDate: {
    type: Date,
    default: Date.now
  },
  size: Number,
  lineCount: Number
});

module.exports = mongoose.model('Subtitle', subtitleSchema);




const fs = require('fs');
const path = require('path');
const srt2vtt = require('srt-to-vtt');
const Subtitle = require('../models/Subtitle');
const cloudinaryService = require('./cloudinary');

class SubtitleService {
  async parseSRT(srtContent) {
    const lines = srtContent.trim().split('\n\n');
    const cues = lines.map((block, index) => {
      const lines = block.split('\n');
      const [timeLine, ...textLines] = lines.slice(1);
      const [start, end] = timeLine.split(' --> ').map(t => this.srtTimeToSeconds(t));
      
      return {
        id: index + 1,
        start,
        end,
        text: textLines.join('\n')
      };
    });

    return cues;
  }

  srtTimeToSeconds(timeStr) {
    const [hours, minutes, seconds] = timeStr.split(':');
    const [secs, milliseconds] = seconds.split(',');
    
    return (parseInt(hours) * 3600) + 
           (parseInt(minutes) * 60) + 
           parseInt(secs) + 
           (parseInt(milliseconds) / 1000);
  }

  async convertSRTtoVTT(srtContent) {
    return new Promise((resolve, reject) => {
      const stream = require('stream');
      const readable = new stream.Readable();
      readable._read = () => {};
      readable.push(srtContent);
      readable.push(null);

      let vttContent = 'WEBVTT\n\n';
      readable.pipe(srt2vtt())
        .on('data', chunk => vttContent += chunk)
        .on('end', () => resolve(vttContent))
        .on('error', reject);
    });
  }

  async uploadSubtitle(file, movieId, language, userId) {
    const tempPath = path.join(__dirname, '../temp/subtitles', file.originalname);
    
    // Ensure directory exists
    const dir = path.dirname(tempPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Save file temporarily
    fs.writeFileSync(tempPath, file.buffer);

    let subtitleContent = file.buffer.toString();
    let format = path.extname(file.originalname).substring(1).toLowerCase();

    // Convert to VTT if SRT
    if (format === 'srt') {
      subtitleContent = await this.convertSRTtoVTT(subtitleContent);
      format = 'vtt';
    }

    // Upload to Cloudinary
    const uploadResult = await cloudinaryService.uploadSubtitle(
      Buffer.from(subtitleContent),
      `${movieId}_${language}.${format}`
    );

    // Parse for metadata
    const cues = format === 'srt' ? await this.parseSRT(subtitleContent) : [];

    // Create subtitle record
    const subtitle = new Subtitle({
      movie: movieId,
      language,
      languageName: this.getLanguageName(language),
      fileUrl: uploadResult.secure_url,
      format,
      uploadedBy: userId,
      size: file.size,
      lineCount: cues.length
    });

    await subtitle.save();

    // Clean up temp file
    fs.unlinkSync(tempPath);

    return subtitle;
  }

  getLanguageName(code) {
    const languages = {
      en: 'English',
      es: 'Spanish',
      fr: 'French',
      de: 'German',
      it: 'Italian',
      pt: 'Portuguese',
      ru: 'Russian',
      zh: 'Chinese',
      ja: 'Japanese',
      ko: 'Korean',
      ar: 'Arabic',
      hi: 'Hindi'
    };
    
    return languages[code] || code;
  }

  async syncSubtitlesWithVideo(videoUrl, subtitleCues) {
    // This method can be used to automatically sync subtitles
    // by analyzing audio patterns or using machine learning
    // For now, we'll return the original cues
    return subtitleCues;
  }

  async generateAutoSubtitles(videoUrl, language = 'en') {
    // Integration with speech-to-text services like:
    // Google Cloud Speech-to-Text, AWS Transcribe, or OpenAI Whisper
    
    // This is a placeholder implementation
    throw new Error('Auto subtitle generation not implemented');
  }
}

module.exports = new SubtitleService();