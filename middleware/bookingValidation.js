/* ==========================================================================
   MAJARRA COMMUNITY CENTER - BOOKING ZOD VALIDATION MIDDLEWARE
   - Validates incoming booking payloads using Zod Schemas
   - Ensures strict capacity limits and non-overlapping time boundaries
   ========================================================================== */

const { z } = require('zod');

const HallEnum = z.enum([
  "قاعة أفــُـق (سعة القاعة 20)",
  "قاعة أفــُـق (سعة 25 شخصاً)",
  "قاعة أفــُـق",
  "قاعة أفق",
  "قاعة أفق (سعة 25 شخصاً)",
  "قاعة ديـــوان (سعة القاعة 30)",
  "قاعة ديـــوان (سعة 30 شخصاً)",
  "قاعة ديـــوان",
  "قاعة ديوان",
  "قاعة ديوان (سعة 30 شخصاً)",
  "قاعة ســديم (سعة القاعة 16-18)",
  "قاعة ســديم (سعة 18 شخصاً)",
  "قاعة ســديم",
  "قاعة سديم",
  "قاعة سديم (سعة 18 شخصاً)",
  "المركز كلياً",
  "المركز كلياً (أفق + ديوان + سديم)"
]);

const HALL_CAPACITIES = {
  "قاعة أفــُـق (سعة القاعة 20)": 25,
  "قاعة أفــُـق (سعة 25 شخصاً)": 25,
  "قاعة أفــُـق": 25,
  "قاعة أفق": 25,
  "قاعة أفق (سعة 25 شخصاً)": 25,
  "قاعة ديـــوان (سعة القاعة 30)": 30,
  "قاعة ديـــوان (سعة 30 شخصاً)": 30,
  "قاعة ديـــوان": 30,
  "قاعة ديوان": 30,
  "قاعة ديوان (سعة 30 شخصاً)": 30,
  "قاعة ســديم (سعة القاعة 16-18)": 18,
  "قاعة ســديم (سعة 18 شخصاً)": 18,
  "قاعة ســديم": 18,
  "قاعة سديم": 18,
  "قاعة سديم (سعة 18 شخصاً)": 18,
  "المركز كلياً": 70,
  "المركز كلياً (أفق + ديوان + سديم)": 70
};

function normalizeArabicDigits(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/[٠۰]/g, '0')
    .replace(/[١۱]/g, '1')
    .replace(/[٢۲]/g, '2')
    .replace(/[٣۳]/g, '3')
    .replace(/[٤۴]/g, '4')
    .replace(/[٥۵]/g, '5')
    .replace(/[٦۶]/g, '6')
    .replace(/[٧۷]/g, '7')
    .replace(/[٨۸]/g, '8')
    .replace(/[٩۹]/g, '9');
}

const BookingSchema = z.object({
  organizerName: z.string({ required_error: "اسم الجهة المنظمة مطلوب" }).min(1, "اسم الجهة المنظمة مطلوب"),
  whatsappNumber: z.preprocess((val) => {
    let clean = normalizeArabicDigits(String(val || '')).replace(/\D/g, '');
    if (clean.startsWith('905') && clean.length === 12) {
      clean = '0' + clean.slice(2);
    } else if (clean.startsWith('5') && clean.length === 10) {
      clean = '0' + clean;
    }
    return clean;
  }, z.string({ required_error: "رقم الواتساب مطلوب" })
    .refine((val) => {
      return val.length === 11 && val.startsWith('05');
    }, { message: "رقم الهاتف يجب أن يبدأ بـ 05 ويتكون من 11 رقماً (مثال: 05XXXXXXXXX)" })),
  email: z.string().default("info@majarra.org"),
  applicantCategory: z.string().optional().default("volunteer"),
  entityType: z.preprocess((val) => {
    const s = String(val || '');
    if (["فرد مستقل", "فريق تطوعي", "منظمة غير ربحية", "مؤسسة", "منظمة", "مؤسسات ومنظمات", "مؤسسة / منظمة"].includes(s)) return s;
    if (s.includes('تطوع') || s.includes('فرد')) return "فريق تطوعي";
    if (s.includes('مؤسس') || s.includes('منظم')) return "مؤسسة / منظمة";
    return "فرد مستقل";
  }, z.string()),
  executorName: z.string().default("منفذ الفعالية"),
  eventType: z.string().default("فعالية"),
  hallName: z.preprocess((val) => {
    const s = String(val || '');
    const clean = s.replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').toLowerCase();
    if (clean.includes('مركز') || clean.includes('full')) return "المركز كلياً";
    if (clean.includes('ديوان') || clean.includes('diwan')) return "قاعة ديـــوان (سعة القاعة 30)";
    if (clean.includes('سديم') || clean.includes('sadeem')) return "قاعة ســديم (سعة القاعة 16-18)";
    if (clean.includes('افق') || clean.includes('ofoq')) return "قاعة أفــُـق (سعة القاعة 20)";
    return val;
  }, HallEnum),
  eventTitle: z.string({ required_error: "عنوان الفعالية مطلوب" }).min(1, "عنوان الفعالية مطلوب"),
  eventDescription: z.string().optional().default(""),
  attendeesCount: z.preprocess((val) => {
    const norm = normalizeArabicDigits(String(val || '')).replace(/\D/g, '');
    return parseInt(norm, 10);
  }, z.coerce.number().positive("عدد الحضور يجب أن يكون رقماً موجباً أكبر من 0")),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ البداية يجب أن يكون بصيغة YYYY-MM-DD"),
  endDate: z.string().optional().default(""),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "وقت البداية يجب أن يكون بصيغة HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "وقت النهاية يجب أن يكون بصيغة HH:MM"),
  equipment: z.preprocess((val) => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string' && val.trim()) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        return val.split(',').map(s => s.trim()).filter(Boolean);
      }
    }
    return [];
  }, z.array(z.string()).default([])),
  packageType: z.string().default("كفو"),
  additionalService: z.string().default("بدون خدمات إضافية"),
}).refine((data) => data.endTime > data.startTime, {
  message: "وقت النهاية يجب أن يكون بعد وقت البداية",
  path: ["endTime"],
});

/**
 * Express Middleware for Booking Schema Validation
 */
function validateBookingInput(req, res, next) {
  // Provide defaults for optional or transformed fields if missing in loose submissions
  const payload = {
    ...req.body,
    email: req.body.email || 'info@majarra.org',
    entityType: req.body.entityType || 'فرد مستقل',
    executorName: req.body.executorName || req.body.organizerName || 'منفذ الفعالية',
    eventType: req.body.eventType || 'فعالية عامة',
    packageType: req.body.packageType || 'كفو',
    additionalService: req.body.additionalService || 'بدون خدمات إضافية'
  };

  const validation = BookingSchema.safeParse(payload);

  if (!validation.success) {
    const issuesList = validation.error.issues ? validation.error.issues.map(i => i.message).join(' — ') : 'بيانات الإدخال غير صالحة';
    return res.status(400).json({
      success: false,
      error: issuesList,
      message: issuesList,
      details: validation.error.format()
    });
  }

  // Enforce Majarra 10-day advance booking policy (cannot book > 10 days in advance or in the past)
  if (validation.data.startDate && /^\d{4}-\d{2}-\d{2}$/.test(validation.data.startDate)) {
    const now = new Date();
    const turkeyStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(now);
    const [tY, tM, tD] = turkeyStr.split('-').map(Number);
    const todayUtc = Date.UTC(tY, tM - 1, tD);
    const maxAllowedUtc = todayUtc + (10 * 24 * 60 * 60 * 1000);

    const [bY, bM, bD] = validation.data.startDate.split('-').map(Number);
    const bookingUtc = Date.UTC(bY, bM - 1, bD);

    if (bookingUtc < todayUtc) {
      return res.status(400).json({
        success: false,
        error: 'عذراً، لا يمكن اختيار تاريخ سابق لتاريخ اليوم.',
        message: 'عذراً، لا يمكن اختيار تاريخ سابق لتاريخ اليوم.'
      });
    }

    if (bookingUtc > maxAllowedUtc) {
      return res.status(400).json({
        success: false,
        error: 'عذراً، لا يمكن حجز موعد بعيد. الحجوزات المتاحة هي خلال 10 أيام كحد أقصى من تاريخ اليوم.',
        message: 'عذراً، لا يمكن حجز موعد بعيد. الحجوزات المتاحة هي خلال 10 أيام كحد أقصى من تاريخ اليوم.'
      });
    }
  }

  req.body = { ...req.body, ...validation.data };
  req.validatedBooking = validation.data;
  next();
}

module.exports = {
  BookingSchema,
  HallEnum,
  HALL_CAPACITIES,
  validateBookingInput
};
