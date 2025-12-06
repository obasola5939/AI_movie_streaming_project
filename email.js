const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  async sendVerificationEmail(user) {
    const token = jwt.sign(
      { userId: user._id, type: 'email_verification' },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;

    const mailOptions = {
      from: `"CineStream" <${process.env.SMTP_FROM}>`,
      to: user.email,
      subject: 'Verify Your Email - CineStream',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #8B4513, #D2691E); padding: 30px; text-align: center; }
            .content { padding: 30px; background: #f9f9f9; }
            .button { display: inline-block; padding: 12px 30px; background: #8B4513; color: white; text-decoration: none; border-radius: 5px; }
            .footer { padding: 20px; text-align: center; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1 style="color: white; margin: 0;">Welcome to CineStream!</h1>
            </div>
            <div class="content">
              <h2>Hello ${user.username},</h2>
              <p>Thank you for registering with CineStream. Please verify your email address to complete your registration.</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${verificationUrl}" class="button">Verify Email Address</a>
              </div>
              <p>Or copy and paste this link in your browser:</p>
              <p style="word-break: break-all; color: #666;">${verificationUrl}</p>
              <p>This link will expire in 24 hours.</p>
            </div>
            <div class="footer">
              <p>© 2024 CineStream. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `
    };

    await this.transporter.sendMail(mailOptions);
  }

  async sendWelcomeEmail(user) {
    const mailOptions = {
      from: `"CineStream" <${process.env.SMTP_FROM}>`,
      to: user.email,
      subject: 'Welcome to CineStream!',
      html: `
        <!DOCTYPE html>
        <html>
        <body>
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #8B4513, #D2691E); padding: 30px; text-align: center;">
              <h1 style="color: white; margin: 0;">Welcome to CineStream!</h1>
            </div>
            <div style="padding: 30px; background: #f9f9f9;">
              <h2>Hello ${user.username},</h2>
              <p>Your account has been successfully verified! Welcome to CineStream.</p>
              <p>Start exploring thousands of movies and TV shows:</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${process.env.FRONTEND_URL}" style="display: inline-block; padding: 12px 30px; background: #8B4513; color: white; text-decoration: none; border-radius: 5px;">
                  Start Streaming
                </a>
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };

    await this.transporter.sendMail(mailOptions);
  }

  async sendPasswordResetEmail(user) {
    const token = jwt.sign(
      { userId: user._id, type: 'password_reset' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    const mailOptions = {
      from: `"CineStream" <${process.env.SMTP_FROM}>`,
      to: user.email,
      subject: 'Reset Your Password - CineStream',
      html: `
        <!DOCTYPE html>
        <html>
        <body>
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #8B4513, #D2691E); padding: 30px; text-align: center;">
              <h1 style="color: white; margin: 0;">Password Reset</h1>
            </div>
            <div style="padding: 30px; background: #f9f9f9;">
              <h2>Hello ${user.username},</h2>
              <p>You requested to reset your password. Click the button below to create a new password:</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${resetUrl}" style="display: inline-block; padding: 12px 30px; background: #8B4513; color: white; text-decoration: none; border-radius: 5px;">
                  Reset Password
                </a>
              </div>
              <p>Or copy and paste this link in your browser:</p>
              <p style="word-break: break-all; color: #666;">${resetUrl}</p>
              <p>This link will expire in 1 hour. If you didn't request this, please ignore this email.</p>
            </div>
          </div>
        </body>
        </html>
      `
    };

    await this.transporter.sendMail(mailOptions);
  }

  async sendReceipt(paymentInfo) {
    const mailOptions = {
      from: `"CineStream" <${process.env.SMTP_FROM}>`,
      to: paymentInfo.email,
      subject: 'Payment Receipt - CineStream',
      html: `
        <!DOCTYPE html>
        <html>
        <body>
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #8B4513, #D2691E); padding: 30px; text-align: center;">
              <h1 style="color: white; margin: 0;">Payment Receipt</h1>
            </div>
            <div style="padding: 30px; background: #f9f9f9;">
              <h2>Thank you for your payment!</h2>
              <p>Invoice ID: ${paymentInfo.invoiceId}</p>
              <p>Amount: $${paymentInfo.amount}</p>
              <p>Date: ${new Date().toLocaleDateString()}</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${paymentInfo.invoiceUrl}" style="display: inline-block; padding: 12px 30px; background: #8B4513; color: white; text-decoration: none; border-radius: 5px;">
                  View Invoice
                </a>
              </div>
            </div>
          </div>
        </body>
        </html>
      `
    };

    await this.transporter.sendMail(mailOptions);
  }
}

module.exports = new EmailService();