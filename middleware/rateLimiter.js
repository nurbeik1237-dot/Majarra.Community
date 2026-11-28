/* ==========================================================================
   MAJARRA COMMUNITY CENTER - API RATE LIMITER PROTECTION
   ========================================================================== */

const rateLimit = require('express-rate-limit');

// General API Rate Limiter
const isLocalhost = (req) => {
  const ip = req.ip || req.connection?.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || req.hostname === 'localhost';
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Max 300 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  skip: isLocalhost,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'تم التجاوز المؤقت لعدد الطلبات المسموحة. يرجى الانتظار قليلاً.'
  }
});

// Strict Login Rate Limiter (Brute Force Protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Max 10 login attempts per 15 mins
  skipSuccessfulRequests: true, // Successful logins never count against the limit
  skip: (req) => {
    // Only skip in explicit automated unit tests, enforce in production and development
    return process.env.NODE_ENV === 'test';
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'LOGIN_LIMIT_EXCEEDED',
    message: 'تم تجاوز محاولات الدخول الخاطئة (الحد الأقصى 10 محاولات). يرجى الانتظار 15 دقيقة وإعادة المحاولة لحماية النظام.'
  }
});

// Strict Booking Submission Limiter (Spam Protection)
const bookingSubmitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 10, // Max 10 submissions per 10 mins
  skip: isLocalhost,
  message: {
    success: false,
    code: 'BOOKING_SUBMIT_LIMIT',
    message: 'تم تقديم عدة طلبات في وقت قصير. يرجى الانتظار بضع دقائق.'
  }
});

// Password Reset Limiter (Anti-abuse for forgot-password)
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // Max 5 reset attempts per hour per IP
  skip: isLocalhost,
  message: {
    success: false,
    code: 'RESET_LIMIT_EXCEEDED',
    message: 'تم تجاوز الحد المسموح لطلبات إعادة التعيين. يرجى المحاولة بعد ساعة.'
  }
});

// Event Registration Limiter
const eventRegistrationLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 15,
  skip: (req) => process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REGISTRATIONS',
    message: 'تم تسجيل عدة استمارات خلال وقت قصير. يرجى الانتظار بضع دقائق.'
  }
});

// Self Check-in Limiter (QR / kiosk self check-in)
const selfCheckinLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30,
  skip: (req) => process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_CHECKINS',
    message: 'تم تسجيل الحضور عدة مرات مؤخراً. يرجى الانتظار قليلاً.'
  }
});

module.exports = {
  apiLimiter,
  authLimiter,
  bookingSubmitLimiter,
  passwordResetLimiter,
  eventRegistrationLimiter,
  selfCheckinLimiter
};
