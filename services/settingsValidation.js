/* ==========================================================================
   MAJARRA COMMUNITY CENTER - SETTINGS VALIDATION SCHEMAS (ZOD)
   - Strict runtime validation for every settings group
   - Type-safe sanitization and fallback coercion
   ========================================================================== */

const { z } = require('zod');

// Time string regex (HH:MM or H:MM)
const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

// 1. Site Configuration Schema
const SiteConfigSchema = z.object({
  siteName: z.string().min(1, 'اسم المركز مطلوب').default('مركز مجرّة المجتمعي'),
  siteSubtitle: z.string().optional().default('Majarra Community Center'),
  nameAr: z.string().optional().default('مركز مجرّة المجتمعي'),
  nameTr: z.string().optional().default('Majarra Toplum Merkezi'),
  nameEn: z.string().optional().default('Majarra Community Center'),
  tagline: z.string().optional().default('بوابة حجز القاعات والفعاليات والمساحات الإبداعية'),
  taglineAr: z.string().optional().default('بوابة حجز القاعات والفعاليات والمساحات الإبداعية'),
  taglineTr: z.string().optional().default('Salon ve Etkinlik Rezervasyon Portalı'),
  taglineEn: z.string().optional().default('Halls & Creative Spaces Booking Portal'),
  logoUrl: z.string().optional().default('assets/majarra_official_icon.png'),
  receiptLogoUrl: z.string().optional().default('assets/majarra_receipt_logo.png'),
  faviconUrl: z.string().optional().default('favicon.svg'),
  metaTitle: z.string().optional().default('مركز مجرّة المجتمعي | Majarra Center'),
  metaDescription: z.string().optional().default('بوابة حجز القاعات والفعاليات والمساحات الإبداعية في غازي عنتاب'),
  ogImageUrl: z.string().optional().default('assets/majarra_og_cover.png'),
  addressText: z.string().optional().default('غازي عنتاب - تركيا، غازي مختار باشا، مقابل محطة الترام، مبنى عثمانلي إش مركزي'),
  addressUrl: z.string().optional().default('https://www.google.com/maps/place/Majarra+Community+-+%D9%85%D8%B1%D9%83%D8%B2+%D9%85%D8%AC%D8%B1%D9%91%D8%A9%E2%80%AD/@37.0678503,37.3742895,17z/data=!3m1!4b1!4m6!3m5!1s0x1531e142eed4ad23:0x15a7470cf46658c6!8m2!3d37.0678503!4d37.3742895!16s%2Fg%2F11nbvg75kp'),
  embeddedMapUrl: z.string().optional().default(''),
  announcementBanner: z.string().optional().default(''),
  announcementEnabled: z.boolean().default(false),
  maintenanceMode: z.boolean().default(false),
  maintenanceMessage: z.string().optional().default('المنصة قيد أعمال الصيانة والتحديث الدوري. سنعاود العمل قريباً!'),
  featureFlags: z.object({
    enablePcBooking: z.boolean().default(true),
    enableHallBooking: z.boolean().default(true),
    enableEventRegistration: z.boolean().default(true),
    enableVolunteerForms: z.boolean().default(true),
    enableAiAssistant: z.boolean().default(true)
  }).optional().default({
    enablePcBooking: true,
    enableHallBooking: true,
    enableEventRegistration: true,
    enableVolunteerForms: true,
    enableAiAssistant: true
  })
}).passthrough();

// 2. Contact Configuration Schema
const ContactConfigSchema = z.object({
  adminPhone: z.string().min(1, 'رقم الهاتف مطلوب').default('+90 501 647 72 28'),
  whatsappNumber: z.string().min(1, 'رقم الواتساب مطلوب').default('+90 501 647 72 28'),
  adminEmail: z.string().default('majarracommunity@gmail.com'),
  supportEmail: z.string().optional().default('majarracommunity@gmail.com'),
  instagramUrl: z.string().optional().default('https://www.instagram.com/majarracommunity/'),
  facebookUrl: z.string().optional().default(''),
  telegramUrl: z.string().optional().default(''),
  linkedinUrl: z.string().optional().default(''),
  twitterUrl: z.string().optional().default(''),
  customWhatsappMessage: z.string().optional().default('مرحباً، أود التنسيق والاستفسار عن خدمات وحجوزات مركز مجرّة.')
}).passthrough();

// 3. Operating Hours Schema
const OperatingHoursSchema = z.object({
  openTime: z.string().regex(timeRegex, 'صيغة وقت الفتح غير صحيحة (HH:MM)').default('11:00'),
  closeTime: z.string().regex(timeRegex, 'صيغة وقت الإغلاق غير صحيحة (HH:MM)').default('19:00'),
  workingDays: z.array(z.number().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  workingHoursTextAr: z.string().optional().default('يومياً من الساعة 11:00 صباحاً حتى 07:00 مساءً'),
  workingHoursTextTr: z.string().optional().default('Her gün 11:00 - 19:00'),
  workingHoursTextEn: z.string().optional().default('Daily 11:00 AM - 07:00 PM'),
  statusMode: z.enum(['auto', 'open', 'closed']).default('auto'),
  holidays: z.array(z.object({
    date: z.string(),
    title: z.string(),
    closed: z.boolean().default(true)
  })).optional().default([])
}).passthrough();

// 4. Booking Policy Schema
const BookingPolicySchema = z.object({
  maxAdvanceBookingDays: z.coerce.number().min(0).default(10),
  minNoticeHours: z.coerce.number().min(0).default(24),
  bufferMinutes: z.coerce.number().min(0).default(15),
  bookingIdPrefix: z.string().min(1).max(10).default('MJR'),
  termsAndConditions: z.string().optional().default(''),
  cancellationPolicy: z.string().optional().default(''),
  blackoutDates: z.array(z.string()).optional().default([])
}).passthrough();

// 5. Finance & Tax Configuration Schema
const FinanceConfigSchema = z.object({
  kdvRate: z.coerce.number().min(0).max(100).default(20),
  taxEnabled: z.boolean().default(true),
  taxMode: z.enum(['exclusive', 'inclusive', 'additive']).default('additive'),
  currency: z.string().default('TL'),
  currencySymbol: z.string().default('₺'),
  volunteerDiscountPercent: z.coerce.number().min(0).max(100).default(100),
  receiptFooterNote: z.string().optional().default('شكراً لاختياركم مركز مجرّة المجتمعي.'),
  receiptSignatoryTitle: z.string().optional().default('توقيع وختم مركز مجرة'),
  receiptClientSignatoryTitle: z.string().optional().default('توقيع المسؤول المفوض'),
  fallbackInstitutionBase: z.coerce.number().default(2500),
  fallbackInstitutionTax: z.coerce.number().default(500),
  fallbackInstitutionTotal: z.coerce.number().default(3000)
}).passthrough();

// 6. Hall Item Schema
const HallItemSchema = z.object({
  name: z.string().min(1, 'اسم القاعة مطلوب'),
  cap: z.coerce.number().min(1, 'السعة يجب أن تكون 1 على الأقل').default(20),
  capacity: z.coerce.number().optional(),
  hourlyRate: z.coerce.number().min(0).default(0),
  desc: z.string().optional().default(''),
  image: z.string().optional().default(''),
  status: z.enum(['active', 'maintenance', 'hidden']).default('active'),
  gear: z.array(z.string()).optional().default([])
}).passthrough().transform(hall => ({
  ...hall,
  capacity: hall.cap || hall.capacity || 20,
  cap: hall.cap || hall.capacity || 20
}));

// Halls Configuration Schema
const HallsConfigSchema = z.record(z.string(), HallItemSchema);

// 7. PC Workstations Schema
const PcStationItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isMaintenance: z.boolean().default(false),
  maintenanceReason: z.string().optional().default(''),
  specs: z.object({
    cpu: z.string().optional().default(''),
    gpu: z.string().optional().default(''),
    ram: z.string().optional().default(''),
    screen: z.string().optional().default(''),
    keyboard: z.string().optional().default('')
  }).optional().default({})
}).passthrough();

const PcWorkstationsConfigSchema = z.object({
  stations: z.array(PcStationItemSchema).default([
    { id: 'PC-01', name: 'محطة العمل 01', isMaintenance: false },
    { id: 'PC-02', name: 'محطة العمل 02', isMaintenance: false, maintenanceReason: '' },
    { id: 'PC-03', name: 'محطة العمل 03', isMaintenance: false, maintenanceReason: '' }
  ]),
  workingHours: z.object({
    start: z.string().regex(timeRegex).default('11:00'),
    end: z.string().regex(timeRegex).default('19:00')
  }).default({ start: '11:00', end: '19:00' }),
  allowedDays: z.array(z.number().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  maxDurationHours: z.coerce.number().min(1).max(12).default(3),
  hourlyRate: z.coerce.number().default(0),
  sharedSpecs: z.string().optional().default(''),
  termsNote: z.string().optional().default('')
}).passthrough();

// 8. Pricing Matrix Schema
const PricingMatrixSchema = z.record(z.string(), z.any());

// 9. Packages Schema
const PackagesConfigSchema = z.record(z.string(), z.object({
  title: z.string(),
  subtitle: z.string().optional().default(''),
  priceText: z.string().optional().default(''),
  features: z.array(z.string()).optional().default([])
}).passthrough());

// 10. Notifications Configuration Schema
const NotificationsConfigSchema = z.object({
  ntfyTopic: z.string().optional().default(''),
  telegramBotToken: z.string().optional().default(''),
  telegramChatId: z.string().optional().default(''),
  emailAlertsEnabled: z.boolean().default(true),
  notificationEmail: z.string().optional().default('majarracommunity@gmail.com'),
  smtpHost: z.string().optional().default(''),
  smtpPort: z.coerce.number().optional().default(465),
  smtpUser: z.string().optional().default(''),
  smtpPass: z.string().optional().default(''),
  smtpSecure: z.boolean().default(true),
  whatsappTemplateNewBooking: z.string().optional().default('مرحباً {name}، تم استلام طلب حجزك رقم #{id} بنجاح.'),
  whatsappTemplateApproval: z.string().optional().default('تهانينا {name}! تم قبول وتأكيد حجزك رقم #{id} في مركز مجرّة.'),
  emailTemplateNewBooking: z.string().optional().default('')
}).passthrough();

// 11. Forms Configuration Schema
const FormsConfigSchema = z.record(z.string(), z.any());

// 12. Recurring Coordination Schema
const RecurringCoordinationSchema = z.object({
  title: z.string().optional().default(''),
  noticeText: z.string().optional().default(''),
  customPhone: z.string().optional().default(''),
  customWhatsapp: z.string().optional().default(''),
  useDefaultPhone: z.boolean().default(true),
  whatsappText: z.string().optional().default('')
}).passthrough();

// 13. Dynamic Booking Fields Schema
const BookingFieldsSchema = z.array(z.any());

// 14. AI Assistant Configuration Schema
const AiConfigSchema = z.object({
  geminiApiKey: z.string().optional().default(''),
  model: z.string().default('gemini-flash-lite-latest'),
  enabled: z.boolean().default(true)
}).passthrough();

// Registry of Schemas by Group Key
const SCHEMAS = {
  site_config: SiteConfigSchema,
  contact_config: ContactConfigSchema,
  operating_hours: OperatingHoursSchema,
  booking_policy: BookingPolicySchema,
  finance_config: FinanceConfigSchema,
  halls_config: HallsConfigSchema,
  pricing_matrix: PricingMatrixSchema,
  pc_workstations_config: PcWorkstationsConfigSchema,
  packages_config: PackagesConfigSchema,
  notifications_config: NotificationsConfigSchema,
  forms_config: FormsConfigSchema,
  recurring_coordination: RecurringCoordinationSchema,
  booking_fields: BookingFieldsSchema,
  ai_config: AiConfigSchema
};

/**
 * Validate and sanitize settings for a specific group.
 * @param {string} groupKey
 * @param {any} data
 * @returns {{ success: boolean, data?: any, error?: string, issues?: any[] }}
 */
function validateSettingsGroup(groupKey, data) {
  const schema = SCHEMAS[groupKey];
  if (!schema) {
    // If key not in schema registry, allow pass-through if valid object/array
    return { success: true, data };
  }

  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues || [];
    const errorMsg = issues.map(i => `${i.path.join('.')}: ${i.message}`).join(', ');
    return {
      success: false,
      error: errorMsg,
      issues
    };
  }

  return {
    success: true,
    data: result.data
  };
}

module.exports = {
  SCHEMAS,
  validateSettingsGroup,
  SiteConfigSchema,
  ContactConfigSchema,
  OperatingHoursSchema,
  BookingPolicySchema,
  FinanceConfigSchema,
  HallsConfigSchema,
  PcWorkstationsConfigSchema,
  PackagesConfigSchema,
  NotificationsConfigSchema
};
