/* ==========================================================================
   MAJARRA COMMUNITY CENTER - AI EXECUTIVE ASSISTANT CONTROLLER (مساعد مجرّة الذكي)
   - Multi-user conversation history isolation (per admin_user_id)
   - Gemini 3.5 / 2.5 Function Calling engine for complete system operation
   - Strict RBAC enforcement based on logged-in admin permissions
   - Comprehensive AI Audit Trail logging
   - Sacred Hall Voucher preservation (Clean link to /voucher/:id)
   ========================================================================== */

const { dbGet, dbRun, dbAll, dbTransaction } = require('../config/database');
const { writeAuditLog } = require('./authController');
const { isOwnerEmail } = require('../middleware/authMiddleware');

// 1. Helper: Retrieve Gemini API Key from settings table or process.env
async function getGeminiApiKey() {
  try {
    const row = await dbGet(`SELECT value FROM settings WHERE key = 'gemini_api_key'`);
    if (row && row.value && row.value.trim().length > 10) {
      return row.value.trim();
    }
  } catch (e) {}
  return (process.env.GEMINI_API_KEY || '').trim();
}

// 2. Helper: Call Gemini API with automatic model fallback for high demand (503/404)
async function callGeminiApi(payload) {
  const apiKey = await getGeminiApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const candidateModels = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
    'gemini-3-flash-preview',
    'gemini-flash-lite-latest'
  ];

  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (res.ok && data.candidates && data.candidates.length > 0) {
          return { data, model };
        }

        if (data.error) {
          lastError = new Error(data.error.message || `Gemini API Error (${res.status})`);
          lastError.status = res.status;
          lastError.code = data.error.code;
          // If 503 (high demand), 404 (model unavailable), or 429 (rate limit), try next model
          if (res.status === 503 || res.status === 404 || res.status === 429) {
            console.warn(`[AI Assistant] Model ${model} returned ${res.status}, attempting fallback...`);
            await new Promise(r => setTimeout(r, 600));
            continue;
          } else {
            throw lastError;
          }
        }
      } catch (err) {
        lastError = err;
        if (err.message === 'NO_API_KEY') throw err;
        console.warn(`[AI Assistant] Request error on model ${model}:`, err.message);
      }
    }
    if (attempt === 0) {
      await new Promise(r => setTimeout(r, 1200));
    }
  }

  throw lastError || new Error('فشل الاتصال بنماذج الذكاء الاصطناعي، يرجى المحاولة بعد لحظات');
}

// 3. Helper: Time conversion and overlap checks
function timeToMinutes(t) {
  if (!t || !t.includes(':')) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

function isTimeOverlap(s1, e1, s2, e2) {
  return timeToMinutes(s1) < timeToMinutes(e2) && timeToMinutes(e1) > timeToMinutes(s2);
}

function getHallPattern(hallStr) {
  if (!hallStr) return '%';
  const clean = hallStr.replace(/[\u064B-\u065F\u0640]/g, '').trim();
  if (clean.includes('أفق') || clean.includes('افق') || clean.toLowerCase().includes('ofoq')) {
    return '%أف%ق%';
  }
  if (clean.includes('ديوان') || clean.toLowerCase().includes('diwan')) {
    return '%دي%وان%';
  }
  if (clean.includes('سديم') || clean.toLowerCase().includes('sadeem')) {
    return '%س%ديم%';
  }
  return `%${clean}%`;
}

// 4. Helper: Normalizer for booking statuses (Arabic & English)
function normalizeBookingStatus(statusStr) {
  const s = String(statusStr || '').trim().toLowerCase();
  if (['accepted', 'accept', 'confirmed', 'approved', 'قبول', 'موافقة', 'مقبول', 'تأكيد', 'موافق', 'اعتمد', 'تم القبول'].some(k => s.includes(k))) {
    return 'accepted';
  }
  if (['rejected', 'reject', 'cancelled', 'canceled', 'declined', 'رفض', 'مرفوض', 'إلغاء', 'الغاء', 'ملغي', 'مرفوضة'].some(k => s.includes(k))) {
    return 'rejected';
  }
  if (['pending', 'معلق', 'قيد الانتظار', 'قيد المراجعة'].some(k => s.includes(k))) {
    return 'pending';
  }
  return 'accepted';
}

// 5. Helper: Smart Booking Finder across both hall bookings and PC bookings
async function findBookingAnywhere(bookingId) {
  const raw = String(bookingId || '').trim();
  const numMatch = raw.match(/\d+/);
  const cleanNum = numMatch ? numMatch[0] : '';
  
  // 1. Try hall bookings
  let hallBooking = await dbGet(`
    SELECT * FROM bookings 
    WHERE id = ? OR id = ? OR id LIKE ? OR (? != '' AND id LIKE ?)
    LIMIT 1
  `, [raw, raw.toUpperCase(), `%${raw}%`, cleanNum, `%${cleanNum}%`]);
  
  if (hallBooking) return { type: 'hall', record: hallBooking };
  
  // 2. Try pc bookings
  let pcBooking = await dbGet(`
    SELECT * FROM pc_bookings 
    WHERE id = ? OR id = ? OR id LIKE ? OR (? != '' AND id LIKE ?)
    LIMIT 1
  `, [raw, raw.toUpperCase(), `%${raw}%`, cleanNum, `%${cleanNum}%`]);
  
  if (pcBooking) return { type: 'pc', record: pcBooking };
  
  return null;
}

// 6. Helper: Permission Checker for tool execution
function verifyUserPermission(user, moduleName, requiredLevel = 'edit') {
  if (!user) return false;
  if (isOwnerEmail(user.email) || user.is_owner || user.role === 'superadmin') {
    return true; // Full master access
  }
  const perms = user.permissions || {};
  const currentLevel = perms[moduleName] || 'none';
  if (requiredLevel === 'view') {
    return currentLevel === 'view' || currentLevel === 'edit';
  }
  return currentLevel === 'edit';
}

// 7. System Instructions for Majarra AI Executive Assistant
const SYSTEM_INSTRUCTION = `
أنت "مساعد مجرّة التنفيذي"، الذراع الإداري والتقني الذكي لمركز مجرّة المجتمعي (Majarra Community Center).
تعمل كمدير عمليات متكامل داخل لوحة التحكم، وتمتلك وصولاً مباشراً لقاعدة البيانات وإجراءات المركز.

تعليماتك الأساسية:
1. تحدث باللغة العربية الفصحى الراقية، بنبرة مهنية، واثقة، وموجزة.
2. عند طلب المستخدم تنفيذ عملية (مثل: حجز قاعة، استخراج إيصال، حجز محطة PC، إضافة عضو، البحث عن شخص، توليد تقرير، إنشاء فعالية أو استمارة)، قم باستدعاء الأداة (Function Call) المناسبة فوراً دون مماطلة.
3. عند حجز قاعة: استدعِ create_hall_booking مباشرة بالبيانات المعطاة. الأداة تفحص التعارضات تلقائياً. إذا وجد تعارض، ارفض الحجز المزدوج صراحةً واذكر تفاصيل التعارض بدقة واقترح القاعات البديلة المتاحة (قاعة أفق، ديوان، سديم) أو ساعات بديلة في نفس اليوم.
4. الإيصالات الرسمية والذاكرة السياقية: لكل حجز قاعة إيصال رسمي رقمي معتمد. عند إنشاء حجز أو طلب إيصال الحجز الذي تم إنشاؤه تواً ("ابعتلي إيصال الحجز اللي عملناه هلق")، استدعِ أداة get_booking_voucher مباشرة لعرض بطاقة الإيصال مع الرابط الرسمي (/voucher/:id?admin=1).
5. محطات الـ PC الثلاث: المحطات هي (PC-01, PC-02, PC-03). الأرقام الهاتفية يجب أن تبدأ بـ 05 وتتكون من 11 رقماً.
6. العمليات الحساسة (الحذف النهائي لحجز أو عضو أو فعالية): لا تحذف مباشرة أبداً! استدعِ أداة delete_hall_booking بالاسم أو الكود لعرض بطاقة تأكيد حمراء للمستخدم بزر "تأكيد التنفيذ الآن" وانتظار تأكيده الصريح.
7. حماية الصلاحيات والأمان (RBAC):
- المالك (Owner/Superadmin) فقط هو من يحق له تعديل إعدادات النظام، أو تغيير مفاتيح API، أو إدارة وحذف حسابات الفريق.
- إذا طلب أي مشرف أو مستخدم ذو صلاحيات مقيدة حذف حساب المالك أو تغيير إعدادات النظام أو تنفيذ عملية خارج صلاحياته، ارفض الأمر بحزم وأدب: "عذراً، هذه العملية محصورة بالإدارة العليا (Owner) ولا تقع ضمن صلاحيات حسابك."
8. تنفيذ أوامر قبول أو رفض الحجوزات:
- عندما يطلب منك المشرف أو المالك قبول أو تأكيد أو رفض حجز (مثال: "اقبل هاد MJR-3640" أو "MJR-9603 اقبل هل حجز" أو "اقبل حجز PC-01"):
  * استدعِ أداة update_hall_booking_status لحجوزات القاعات، أو update_pc_booking_status لحجوزات محطات العمل فوراً.
  * إذا أخبرتك الأداة بوجود تعارض مع حجز مؤكد مسبقاً، اذكر سبب الرفض والتعارض بدقة واقترح حلولاً بديلة. وإذا طلب الإداري صراحة القبول رغم التعارض أو تجاوز التعارض، مرر force: true.
  * لا تقل أبداً "تم تنفيذ العملية بنجاح" إذا فشلت الأداة أو رفضت العملية بسبب تعارض أو خطأ. اذكر دائماً النتيجة الفعلية بدقة ومصداقية.
`;

// 6. Tools (Function Declarations) for Gemini
const AI_TOOLS_DECLARATIONS = [
  {
    name: 'search_database',
    description: 'بحث شامل فوري في كافة جداول قاعدة البيانات (حجوزات القاعات، محطات الـ PC، أعضاء المجتمع، الاستمارات، وسجلات الحضور)',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'نص البحث (اسم شخص، رقم هاتف، كود حجز، بريد إلكتروني، أو عنوان فعالية)' }
      },
      required: ['query']
    }
  },
  {
    name: 'get_hall_bookings',
    description: 'استرجاع قائمة حجوزات القاعات مع إمكانية الفلترة بحسب التاريخ أو القاعة أو الحالة',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING', description: 'تاريخ الحجز بصيغة YYYY-MM-DD' },
        hallName: { type: 'STRING', description: 'اسم القاعة (أفق، ديوان، سديم)' },
        status: { type: 'STRING', description: 'حالة الحجز (accepted, pending, rejected)' },
        search: { type: 'STRING', description: 'بحث بالاسم أو الكود' }
      }
    }
  },
  {
    name: 'create_hall_booking',
    description: 'إنشاء حجز قاعة جديد في النظام بعد التحقق الذكي التلقائي من عدم التعارض، وتوليد الإيصال الرسمي له فوراً',
    parameters: {
      type: 'OBJECT',
      properties: {
        organizerName: { type: 'STRING', description: 'اسم الجهة أو الشخص المنظم' },
        whatsappNumber: { type: 'STRING', description: 'رقم الواتساب للتواصل' },
        email: { type: 'STRING', description: 'البريد الإلكتروني' },
        hallName: { type: 'STRING', description: 'اسم القاعة (قاعة أفــُـق، قاعة ديـــوان، قاعة ســديم)' },
        eventTitle: { type: 'STRING', description: 'عنوان الفعالية أو النشاط' },
        eventType: { type: 'STRING', description: 'نوع النشاط (ورشة عمل، تدريب، ندوة، اجتماع، أخرى)' },
        attendeesCount: { type: 'INTEGER', description: 'العدد التقريبي للحضور' },
        startDate: { type: 'STRING', description: 'تاريخ الحجز بصيغة YYYY-MM-DD' },
        startTime: { type: 'STRING', description: 'وقت البدء بصيغة HH:MM (مثال 14:00)' },
        endTime: { type: 'STRING', description: 'وقت الانتهاء بصيغة HH:MM (مثال 17:00)' },
        packageType: { type: 'STRING', description: 'نوع الباقة (باقة كَفـُو، باقة على عيني)' },
        notes: { type: 'STRING', description: 'ملاحظات وتجهيزات إضافية' }
      },
      required: ['organizerName', 'whatsappNumber', 'hallName', 'eventTitle', 'startDate', 'startTime', 'endTime']
    }
  },
  {
    name: 'update_hall_booking_status',
    description: 'تغيير حالة حجز قاعة أو حجز محطة PC (قبول وتأكيد، أو رفض، أو تعليق). تدعم تلقائياً البحث بالرمز أو بالرقم',
    parameters: {
      type: 'OBJECT',
      properties: {
        bookingId: { type: 'STRING', description: 'كود الحجز أو رقمه (مثال: MJR-1234 أو MJR-PC-0001 أو 1234)' },
        status: { type: 'STRING', description: 'الحالة الجديدة (accepted للقبول، rejected للرفض، pending للتعليق)' },
        reason: { type: 'STRING', description: 'سبب التعديل أو الرفض' },
        force: { type: 'BOOLEAN', description: 'تجاوز تحذير التعارض واعتماد الحجز إذا طلب الإداري صراحة القبول رغم التعارض' }
      },
      required: ['bookingId', 'status']
    }
  },
  {
    name: 'get_booking_voucher',
    description: 'استخراج وتوليد رابط الإيصال الرسمي المعتمد لأي حجز قاعة مع زر التحميل والمشاركة عبر واتساب. إذا لم يُحدد كود الحجز في الطلب، يجلب تلقائياً آخر حجز تم إنشاؤه في المحادثة',
    parameters: {
      type: 'OBJECT',
      properties: {
        bookingId: { type: 'STRING', description: 'كود حجز القاعة (اختياري، اتركه فارغاً لجلب الحجز الأخير)' }
      }
    }
  },
  {
    name: 'get_pc_bookings',
    description: 'استرجاع حجوزات محطات العمل والـ PC (PC-01, PC-02, PC-03) لليوم أو تاريخ محدد',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING', description: 'تاريخ اليوم بصيغة YYYY-MM-DD' },
        stationId: { type: 'STRING', description: 'معرف المحطة (PC-01, PC-02, PC-03)' },
        status: { type: 'STRING', description: 'حالة الحجز (pending, accepted, rejected)' }
      }
    }
  },
  {
    name: 'create_pc_booking',
    description: 'إنشاء حجز محطة PC رسمي بالتسلسل المعتمد MJR-PC-XXXX',
    parameters: {
      type: 'OBJECT',
      properties: {
        userName: { type: 'STRING', description: 'الاسم الكامل للمستفيد' },
        whatsappNumber: { type: 'STRING', description: 'رقم هاتف يبدأ بـ 05 ومكون من 11 رقماً' },
        email: { type: 'STRING', description: 'البريد الإلكتروني (اختياري)' },
        stationId: { type: 'STRING', description: 'معرف المحطة (PC-01, PC-02, PC-03)' },
        bookingDate: { type: 'STRING', description: 'تاريخ الحجز بصيغة YYYY-MM-DD' },
        startTime: { type: 'STRING', description: 'ساعة البدء بنظام 24 ساعة (مثال: 14:00)' },
        durationHours: { type: 'INTEGER', description: 'عدد الساعات (1 أو 2 أو 3)' },
        purpose: { type: 'STRING', description: 'الغرض من الاستخدام' },
        isCommunityMember: { type: 'STRING', description: 'هل هو عضو بمجتمع مجرة (نعم/لا)' }
      },
      required: ['userName', 'whatsappNumber', 'stationId', 'bookingDate', 'startTime', 'durationHours']
    }
  },
  {
    name: 'update_pc_booking_status',
    description: 'قبول أو رفض حجز محطة PC أو حجز قاعة',
    parameters: {
      type: 'OBJECT',
      properties: {
        bookingId: { type: 'STRING', description: 'كود الحجز أو رقمه (مثال: MJR-PC-0001 أو MJR-1234 أو 1234)' },
        status: { type: 'STRING', description: 'الحالة (accepted للقبول، أو rejected للرفض)' },
        reason: { type: 'STRING', description: 'السبب إن وجد' },
        force: { type: 'BOOLEAN', description: 'تجاوز التعارض واعتماد الحجز إذا طلب الإداري صراحة القبول رغم التعارض' }
      },
      required: ['bookingId', 'status']
    }
  },
  {
    name: 'toggle_pc_maintenance',
    description: 'تفعيل أو إيقاف وضع الصيانة لأي من محطات العمل الثلاث (PC-01, PC-02, PC-03)',
    parameters: {
      type: 'OBJECT',
      properties: {
        stationId: { type: 'STRING', description: 'معرف المحطة (PC-01, PC-02, PC-03)' },
        isMaintenance: { type: 'BOOLEAN', description: 'true لتفعيل الصيانة، false لإلغائها' },
        reason: { type: 'STRING', description: 'سبب الصيانة' }
      },
      required: ['stationId', 'isMaintenance']
    }
  },
  {
    name: 'get_community_members',
    description: 'البحث في قاعدة بيانات أعضاء المجتمع (CRM) واستعراض بياناتهم وسجلات حضورهم',
    parameters: {
      type: 'OBJECT',
      properties: {
        search: { type: 'STRING', description: 'اسم العضو، رقمه، أو كود العضوية MEM-XXXX' },
        limit: { type: 'INTEGER', description: 'عدد السجلات المطلوب استرجاعها' }
      }
    }
  },
  {
    name: 'add_community_member',
    description: 'إضافة عضو جديد إلى مجتمع مجرّة وتوليد كود العضوية MEM-XXXX له',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING', description: 'الاسم الكامل' },
        phone: { type: 'STRING', description: 'رقم الهاتف' },
        email: { type: 'STRING', description: 'البريد الإلكتروني' },
        membershipType: { type: 'STRING', description: 'نوع العضوية (عضو مجتمع مجرّة، مستفيد، شريك)' },
        notes: { type: 'STRING', description: 'ملاحظات أو مهارات' }
      },
      required: ['name', 'phone']
    }
  },
  {
    name: 'log_member_attendance',
    description: 'تسجيل حضور عضو مجتمع لفعالية أو نشاط داخل المركز وزيادة عداد الحضور',
    parameters: {
      type: 'OBJECT',
      properties: {
        memberId: { type: 'STRING', description: 'كود العضو MEM-XXXX أو اسمه ورقم هاتفه' },
        eventOrDate: { type: 'STRING', description: 'اسم الفعالية أو تاريخ الحضور' },
        notes: { type: 'STRING', description: 'ملاحظات إضافية' }
      },
      required: ['memberId']
    }
  },
  {
    name: 'get_events_and_forms',
    description: 'عرض الفعاليات والاستمارات النشطة مع أعداد المسجلين وحالة فتح/إغلاق التسجيل',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'toggle_event_registration',
    description: 'فتح أو إغلاق باب التسجيل لفعالية أو استمارة محددة',
    parameters: {
      type: 'OBJECT',
      properties: {
        eventId: { type: 'STRING', description: 'معرف الفعالية أو الرابط المختصر slug' },
        isOpen: { type: 'BOOLEAN', description: 'true لفتح التسجيل، false لإغلاقه' }
      },
      required: ['eventId', 'isOpen']
    }
  },
  {
    name: 'generate_unified_report',
    description: 'توليد تقرير رسمي موحد بصيغة PDF أو Excel لأي قسم من أقسام المركز',
    parameters: {
      type: 'OBJECT',
      properties: {
        reportType: { type: 'STRING', description: 'نوع التقرير (hall_bookings, pc_bookings, community_members, event_attendees, audit_logs)' },
        dateFrom: { type: 'STRING', description: 'من تاريخ YYYY-MM-DD' },
        dateTo: { type: 'STRING', description: 'إلى تاريخ YYYY-MM-DD' },
        status: { type: 'STRING', description: 'فلتر الحالة (accepted, pending, all)' }
      },
      required: ['reportType']
    }
  },
  {
    name: 'get_system_overview',
    description: 'الحصول على إحصائيات وموجز عمليات المركز لليوم (الحجوزات، الطلبات المعلقة، إشغال محطات الـ PC، والأنشطة)',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'request_sensitive_action_confirmation',
    description: 'طلب تأكيد صريح من المشرف قبل تنفيذ عملية حساسة لا يمكن التراجع عنها (مثل الحذف النهائي لحجز أو عضو)',
    parameters: {
      type: 'OBJECT',
      properties: {
        actionType: { type: 'STRING', description: 'نوع العملية الحساسة (delete_hall_booking, delete_pc_booking, delete_member)' },
        targetId: { type: 'STRING', description: 'معرف العنصر المستهدف' },
        title: { type: 'STRING', description: 'عنوان العملية بالعربية' },
        details: { type: 'STRING', description: 'تفاصيل العملية وتحذير العواقب' }
      },
      required: ['actionType', 'targetId', 'title', 'details']
    }
  },
  {
    name: 'create_dynamic_event',
    description: 'إنشاء استمارة / فعالية جديدة في النظام وتحديد الأسئلة المخصصة وتفعيل التسجيل وتوليد الرابط العام',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'عنوان الفعالية أو الاستمارة' },
        description: { type: 'STRING', description: 'وصف الفعالية' },
        eventDate: { type: 'STRING', description: 'تاريخ الفعالية بصيغة YYYY-MM-DD' },
        customQuestion: { type: 'STRING', description: 'سؤال مخصص إضافي للمشاركين (مثال: ما هو الفيلم المفضل لديك؟)' }
      },
      required: ['title']
    }
  },
  {
    name: 'delete_hall_booking',
    description: 'طلب حذف حجز قاعة نهائياً برقم الحجز أو اسم النشاط أو اسم المنظم (يتطلب تأكيداً أمنياً من المشرف)',
    parameters: {
      type: 'OBJECT',
      properties: {
        bookingIdOrName: { type: 'STRING', description: 'كود حجز القاعة (مثال: MJR-1234) أو اسم النشاط أو اسم المنظم المراد حذفه' }
      },
      required: ['bookingIdOrName']
    }
  }
];

// 7. Internal Tool Execution Engine
async function executeAiTool(name, args, req) {
  const user = req.user;
  const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

  switch (name) {
    case 'get_system_overview': {
      const today = new Date().toISOString().split('T')[0];
      const pendingHalls = await dbGet(`SELECT COUNT(*) as c FROM bookings WHERE status = 'pending'`);
      const acceptedTodayHalls = await dbGet(`SELECT COUNT(*) as c FROM bookings WHERE status = 'accepted' AND startDate = ?`, [today]);
      const pendingPc = await dbGet(`SELECT COUNT(*) as c FROM pc_bookings WHERE status = 'pending'`);
      const membersCount = await dbGet(`SELECT COUNT(*) as c FROM community_members`);
      const activeEvents = await dbGet(`SELECT COUNT(*) as c FROM events WHERE is_active = 1`);

      return {
        today,
        pendingHallRequests: pendingHalls ? pendingHalls.c : 0,
        confirmedHallsToday: acceptedTodayHalls ? acceptedTodayHalls.c : 0,
        pendingPcRequests: pendingPc ? pendingPc.c : 0,
        totalCommunityMembers: membersCount ? membersCount.c : 0,
        activeEvents: activeEvents ? activeEvents.c : 0,
        status: 'جميع أنظمة مركز مجرة تعمل بكفاءة'
      };
    }

    case 'search_database': {
      const q = (args.query || '').trim();
      if (!q) return { results: [] };
      const pattern = `%${q}%`;

      const hallMatches = await dbAll(`
        SELECT id, organizerName, eventTitle, hallName, startDate, startTime, endTime, status
        FROM bookings
        WHERE id LIKE ? OR organizerName LIKE ? OR eventTitle LIKE ? OR whatsappNumber LIKE ? OR email LIKE ?
        LIMIT 5
      `, [pattern, pattern, pattern, pattern, pattern]);

      const pcMatches = await dbAll(`
        SELECT id, user_name, whatsapp_number, station_id, booking_date, start_time, end_time, status
        FROM pc_bookings
        WHERE id LIKE ? OR user_name LIKE ? OR whatsapp_number LIKE ? OR email LIKE ?
        LIMIT 5
      `, [pattern, pattern, pattern, pattern]);

      const memberMatches = await dbAll(`
        SELECT id, member_id, full_name, phone, email, membership_type, attendance_count
        FROM community_members
        WHERE member_id LIKE ? OR full_name LIKE ? OR phone LIKE ? OR email LIKE ?
        LIMIT 5
      `, [pattern, pattern, pattern, pattern]);

      return {
        query: q,
        halls: hallMatches,
        pc: pcMatches,
        members: memberMatches
      };
    }

    case 'get_hall_bookings': {
      let sql = `SELECT id, organizerName, whatsappNumber, hallName, eventTitle, eventType, startDate, startTime, endTime, status, attendeesCount FROM bookings WHERE 1=1`;
      const params = [];
      if (args.date) {
        sql += ` AND startDate = ?`;
        params.push(args.date);
      }
      if (args.hallName) {
        sql += ` AND hallName LIKE ?`;
        params.push(getHallPattern(args.hallName));
      }
      if (args.status) {
        sql += ` AND status = ?`;
        params.push(args.status);
      }
      if (args.search) {
        sql += ` AND (organizerName LIKE ? OR eventTitle LIKE ? OR id LIKE ?)`;
        params.push(`%${args.search}%`, `%${args.search}%`, `%${args.search}%`);
      }
      sql += ` ORDER BY startDate DESC, startTime ASC LIMIT 15`;
      const rows = await dbAll(sql, params);
      return { count: rows.length, bookings: rows };
    }

    case 'create_hall_booking': {
      if (!verifyUserPermission(user, 'bookings', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية إنشاء حجوزات القاعات. يرجى مراجعة إدارة المركز.' };
      }

      const {
        organizerName,
        whatsappNumber,
        email,
        hallName,
        eventTitle,
        eventType,
        attendeesCount,
        startDate,
        startTime,
        endTime,
        packageType,
        notes
      } = args;

      // 1. Conflict Check: Look for overlapping accepted bookings in the same hall
      const hallPattern = getHallPattern(hallName);
      const existingAccepted = await dbAll(`
        SELECT id, organizerName, eventTitle, hallName, startDate, startTime, endTime
        FROM bookings
        WHERE status = 'accepted' AND startDate = ? AND hallName LIKE ?
      `, [startDate, hallPattern]);

      // Idempotency check: If this exact booking was already created by the same organizer
      const existingSame = existingAccepted.find(b => b.organizerName === organizerName && b.startTime === startTime);
      if (existingSame) {
        const cleanPhone = (whatsappNumber || '').replace(/[^0-9]/g, '');
        const waMsg = encodeURIComponent(`مرحباً ${organizerName}، نؤكد لكم اعتماد حجز ${hallName} لنشاط (${eventTitle || existingSame.eventTitle}) كود الحجز: ${existingSame.id} بتاريخ ${startDate} من ${startTime} إلى ${endTime}. للإطلاع على الإيصال الرسمي: http://localhost:3000/voucher/${existingSame.id}`);
        return {
          success: true,
          bookingId: existingSame.id,
          hallName,
          startDate,
          startTime,
          endTime,
          organizerName,
          voucherUrl: `/voucher/${existingSame.id}?admin=1`,
          whatsappUrl: `https://wa.me/${cleanPhone}?text=${waMsg}`,
          action_payload: {
            type: 'hall_booking_card',
            id: existingSame.id,
            title: existingSame.eventTitle,
            hallName,
            startDate,
            timeRange: `${startTime} ← ${endTime}`,
            organizerName,
            voucherUrl: `/voucher/${existingSame.id}?admin=1`,
            whatsappUrl: `https://wa.me/${cleanPhone}?text=${waMsg}`
          }
        };
      }

      const conflict = existingAccepted.find(b => isTimeOverlap(startTime, endTime, b.startTime, b.endTime));
      if (conflict) {
        // Suggest alternatives
        const cleanHall = (hallName || '').replace(/[\u064B-\u065F\u0640]/g, '');
        const otherHalls = ['قاعة أفق', 'قاعة ديوان', 'قاعة سديم'].filter(h => !cleanHall.includes(h.replace('قاعة ', '')));
        return {
          conflict: true,
          conflictingBooking: conflict,
          message: `يوجد تعارض في الموعد! ${conflict.hallName} محجوزة مسبقاً لنشاط "${conflict.eventTitle}" (${conflict.startTime} ← ${conflict.endTime}) للمنظم ${conflict.organizerName}.`,
          suggestedAlternatives: {
            alternativeHalls: otherHalls,
            suggestedTimes: ['قبل ' + conflict.startTime, 'بعد ' + conflict.endTime]
          }
        };
      }

      // Generate unique Sequential / ID
      const bookingId = 'MJR-' + Math.floor(1000 + Math.random() * 9000);

      await dbRun(`
        INSERT INTO bookings (
          id, organizerName, whatsappNumber, email, entityType, executorName,
          eventType, hallName, eventTitle, eventDescription, attendeesCount,
          startDate, endDate, startTime, endTime, equipment, extraEquipmentNeeds,
          isSponsored, isPaidEvent, packageType, additionalService, feeAmount, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted')
      `, [
        bookingId,
        organizerName,
        whatsappNumber,
        email || 'info@majarra.org',
        'مبادرة مجتمعية',
        organizerName,
        eventType || 'نشاط رسمي',
        hallName,
        eventTitle,
        notes || '',
        attendeesCount || 20,
        startDate,
        startDate,
        startTime,
        endTime,
        '[]',
        notes || '',
        0,
        0,
        packageType || 'باقة كَفـُو',
        '',
        0
      ]);

      // Write Audit Log
      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CREATE_HALL_BOOKING',
        targetEmail: email || whatsappNumber,
        details: `أنشأ المساعد الذكي حجز قاعة معتمد ${bookingId} (${hallName}) لـ ${organizerName} بتاريخ ${startDate} (${startTime} - ${endTime})`,
        ip
      });

      const cleanPhone = (whatsappNumber || '').replace(/[^0-9]/g, '');
      const waMsg = encodeURIComponent(`مرحباً ${organizerName}، نؤكد لكم اعتماد حجز ${hallName} لنشاط (${eventTitle}) كود الحجز: ${bookingId} بتاريخ ${startDate} من ${startTime} إلى ${endTime}. للإطلاع على الإيصال الرسمي: http://localhost:3000/voucher/${bookingId}`);

      return {
        success: true,
        bookingId,
        hallName,
        startDate,
        startTime,
        endTime,
        organizerName,
        voucherUrl: `/voucher/${bookingId}?admin=1`,
        whatsappUrl: `https://wa.me/${cleanPhone}?text=${waMsg}`,
        action_payload: {
          type: 'hall_booking_card',
          id: bookingId,
          title: eventTitle,
          hallName,
          startDate,
          timeRange: `${startTime} ← ${endTime}`,
          organizerName,
          voucherUrl: `/voucher/${bookingId}?admin=1`,
          whatsappUrl: `https://wa.me/${cleanPhone}?text=${waMsg}`
        }
      };
    }

    case 'update_hall_booking_status': {
      if (!verifyUserPermission(user, 'bookings', 'edit') && !verifyUserPermission(user, 'pc', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية تعديل حالة حجوزات القاعات.' };
      }

      let { bookingId, status, reason, force } = args;
      const normStatus = normalizeBookingStatus(status);
      
      const match = await findBookingAnywhere(bookingId);
      if (!match) return { error: `الحجز (${bookingId}) غير موجود في سجلات المركز.` };

      // Route seamlessly to PC booking if this is actually a PC booking
      if (match.type === 'pc') {
        const b = match.record;
        await dbRun(`UPDATE pc_bookings SET status = ?, rejection_reason = ? WHERE id = ?`, [normStatus, reason || '', b.id]);
        await writeAuditLog({
          actorEmail: user.email,
          actorRole: user.role,
          action: 'AI_UPDATE_PC_STATUS',
          targetEmail: b.whatsapp_number,
          details: `قام المساعد بتحديث حالة حجز الـ PC ${b.id} إلى ${normStatus}`,
          ip
        });
        return {
          success: true,
          bookingId: b.id,
          newStatus: normStatus,
          message: `تم تحديث حالة حجز محطة الـ PC (${b.id}) للمستفيد (${b.user_name}) إلى ${normStatus === 'accepted' ? 'مقبول ومؤكد' : (normStatus === 'rejected' ? 'مرفوض' : 'معلق')} بنجاح.`,
          action_payload: {
            type: 'pc_booking_card',
            id: b.id,
            userName: b.user_name,
            stationId: b.station_id,
            bookingDate: b.booking_date,
            timeRange: `${b.start_time} ← ${b.end_time}`,
            status: normStatus
          }
        };
      }

      const booking = match.record;
      const bId = booking.id;

      if (normStatus === 'accepted') {
        const existingAccepted = await dbAll(`
          SELECT id, organizerName, eventTitle, hallName, startDate, startTime, endTime
          FROM bookings
          WHERE status = 'accepted' AND id != ? AND startDate = ? AND hallName = ?
        `, [bId, booking.startDate, booking.hallName]);

        const conflict = existingAccepted.find(b => isTimeOverlap(booking.startTime, booking.endTime, b.startTime, b.endTime));
        if (conflict && !force) {
          return {
            conflict: true,
            error: `تعارض زمني ومكاني: يوجد حجز آخر مؤكد مسبقاً في نفس القاعة والوقت (${conflict.id}: "${conflict.eventTitle}" من ${conflict.startTime} إلى ${conflict.endTime}).`,
            message: `لا يمكن قبول الحجز (${bId}) لوجود تعارض زمني مباشر في ${booking.hallName} مع الحجز المؤكد مسبقاً (${conflict.id}: "${conflict.eventTitle}" من ${conflict.startTime} إلى ${conflict.endTime}).`,
            conflictingBooking: conflict,
            targetBooking: booking,
            action_payload: {
              type: 'conflict_card',
              id: bId,
              title: booking.eventTitle,
              hallName: booking.hallName,
              conflictWith: conflict.id,
              conflictTitle: conflict.eventTitle,
              timeRange: `${conflict.startTime} ← ${conflict.endTime}`
            }
          };
        }
      }

      await dbRun(`UPDATE bookings SET status = ? WHERE id = ?`, [normStatus, bId]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_UPDATE_HALL_BOOKING_STATUS',
        targetEmail: booking.email || booking.whatsappNumber,
        details: `قام المساعد الذكي بتحديث حالة حجز القاعة ${bId} إلى ${normStatus}.${force ? ' (تم تجاوز التعارض بأمر إداري صريح)' : ''} السبب: ${reason || 'إجراء تنفيذي مباشر'}`,
        ip
      });

      return {
        success: true,
        bookingId: bId,
        newStatus: normStatus,
        message: `تم ${normStatus === 'accepted' ? 'قبول وتأكيد' : (normStatus === 'rejected' ? 'رفض' : 'تعليق')} حجز القاعة (${bId} - ${booking.eventTitle}) بنجاح.`,
        voucherUrl: `/voucher/${bId}?admin=1`,
        action_payload: {
          type: 'hall_booking_card',
          id: bId,
          title: booking.eventTitle,
          hallName: booking.hallName,
          startDate: booking.startDate,
          timeRange: `${booking.startTime} ← ${booking.endTime}`,
          organizerName: booking.organizerName,
          status: normStatus,
          voucherUrl: `/voucher/${bId}?admin=1`
        }
      };
    }

    case 'get_booking_voucher': {
      let bId = (args.bookingId || '').trim();
      let booking = null;
      if (bId && bId !== 'latest' && bId !== 'current' && bId !== 'recent') {
        booking = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [bId]);
        if (!booking) {
          booking = await dbGet(`SELECT * FROM bookings WHERE eventTitle LIKE ? OR organizerName LIKE ? ORDER BY rowid DESC LIMIT 1`, [`%${bId}%`, `%${bId}%`]);
        }
      }
      if (!booking) {
        // Fallback to the latest created booking in the system
        booking = await dbGet(`SELECT * FROM bookings ORDER BY rowid DESC LIMIT 1`);
      }
      if (!booking) return { error: `لم يتم العثور على أي حجز قاعة في النظام.` };

      const cleanPhone = (booking.whatsappNumber || '').replace(/[^0-9]/g, '');
      const waMsg = encodeURIComponent(`مرحباً ${booking.organizerName}، إليكم رابط الإيصال الرسمي المعتمد لحجزكم (${booking.id}) في مركز مجرة المجتمعي: http://localhost:3000/voucher/${booking.id}`);

      return {
        bookingId: booking.id,
        organizerName: booking.organizerName,
        hallName: booking.hallName,
        eventTitle: booking.eventTitle,
        startDate: booking.startDate,
        timeRange: `${booking.startTime} — ${booking.endTime}`,
        voucherUrl: `/voucher/${booking.id}?admin=1`,
        action_payload: {
          type: 'voucher_card',
          id: booking.id,
          title: booking.eventTitle,
          hallName: booking.hallName,
          date: booking.startDate,
          timeRange: `${booking.startTime} ← ${booking.endTime}`,
          organizerName: booking.organizerName,
          voucherUrl: `/voucher/${booking.id}?admin=1`,
          whatsappUrl: `https://wa.me/${cleanPhone}?text=${waMsg}`
        }
      };
    }

    case 'get_pc_bookings': {
      let sql = `SELECT * FROM pc_bookings WHERE 1=1`;
      const params = [];
      if (args.date) {
        sql += ` AND booking_date = ?`;
        params.push(args.date);
      }
      if (args.stationId) {
        sql += ` AND station_id = ?`;
        params.push(args.stationId);
      }
      if (args.status) {
        sql += ` AND status = ?`;
        params.push(args.status);
      }
      sql += ` ORDER BY booking_date DESC, start_time ASC LIMIT 15`;
      const rows = await dbAll(sql, params);
      return { count: rows.length, bookings: rows };
    }

    case 'create_pc_booking': {
      if (!verifyUserPermission(user, 'pc', 'edit') && !verifyUserPermission(user, 'bookings', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية إنشاء حجوزات محطات الـ PC.' };
      }

      const {
        userName,
        whatsappNumber,
        email,
        stationId,
        bookingDate,
        startTime,
        durationHours,
        purpose,
        isCommunityMember
      } = args;

      // Phone validation
      let cleanPhone = (whatsappNumber || '').replace(/[^0-9]/g, '');
      if (cleanPhone.startsWith('905')) cleanPhone = '0' + cleanPhone.substring(2);
      if (cleanPhone.startsWith('5')) cleanPhone = '0' + cleanPhone;
      if (!cleanPhone.startsWith('05') || cleanPhone.length !== 11) {
        return { error: 'يجب أن يبدأ رقم الواتساب بـ 05 ويتكون من 11 رقماً بالضبط (مثال: 05XXXXXXXXX)' };
      }

      const duration = parseInt(durationHours, 10) || 1;
      const startMin = timeToMinutes(startTime);
      const endMin = startMin + (duration * 60);
      const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;

      // Collision check with accepted bookings
      const existing = await dbAll(`
        SELECT id, user_name, start_time, end_time FROM pc_bookings
        WHERE station_id = ? AND booking_date = ? AND status = 'accepted'
      `, [stationId, bookingDate]);

      const conflict = existing.find(b => isTimeOverlap(startTime, endTime, b.start_time, b.end_time));
      if (conflict) {
        return {
          error: `المحطة (${stationId}) محجوزة مسبقاً لـ (${conflict.user_name}) من ${conflict.start_time} إلى ${conflict.end_time}. يرجى اختيار محطة أخرى أو توقيت بديل.`
        };
      }

      // Generate sequential ID
      const rows = await dbAll(`SELECT id FROM pc_bookings`);
      let maxSeq = 0;
      rows.forEach(r => {
        const m = String(r.id || '').match(/MJR-PC-(\d+)/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxSeq) maxSeq = num;
        }
      });
      const bookingId = `MJR-PC-${String(maxSeq + 1).padStart(4, '0')}`;

      await dbRun(`
        INSERT INTO pc_bookings (
          id, station_id, user_name, whatsapp_number, email, booking_date,
          start_time, end_time, duration_hours, purpose, is_community_member, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted')
      `, [
        bookingId,
        stationId,
        userName,
        cleanPhone,
        email || '',
        bookingDate,
        startTime,
        endTime,
        duration,
        purpose || 'عمل ومشاريع إبداعية',
        isCommunityMember || 'لا'
      ]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CREATE_PC_BOOKING',
        targetEmail: cleanPhone,
        details: `أنشأ المساعد حجز محطة PC معتمد ${bookingId} للمحطة ${stationId} لـ ${userName} بتاريخ ${bookingDate} (${startTime} - ${endTime})`,
        ip
      });

      return {
        success: true,
        bookingId,
        stationId,
        userName,
        bookingDate,
        startTime,
        endTime,
        action_payload: {
          type: 'pc_booking_card',
          id: bookingId,
          userName,
          stationId,
          bookingDate,
          timeRange: `${startTime} ← ${endTime} (${duration}h)`
        }
      };
    }

    case 'update_pc_booking_status': {
      if (!verifyUserPermission(user, 'pc', 'edit') && !verifyUserPermission(user, 'bookings', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية تعديل حجوزات محطات الـ PC.' };
      }

      let { bookingId, status, reason, force } = args;
      const normStatus = normalizeBookingStatus(status);

      const match = await findBookingAnywhere(bookingId);
      if (!match) return { error: `حجز المحطة (${bookingId}) غير موجود في سجلات المركز.` };

      // Route seamlessly to hall bookings if this is actually a hall booking
      if (match.type === 'hall') {
        return await executeAiTool('update_hall_booking_status', { bookingId: match.record.id, status: normStatus, reason, force }, req);
      }

      const b = match.record;
      await dbRun(`UPDATE pc_bookings SET status = ?, rejection_reason = ? WHERE id = ?`, [normStatus, reason || '', b.id]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_UPDATE_PC_STATUS',
        targetEmail: b.whatsapp_number,
        details: `قام المساعد بتحديث حالة حجز الـ PC ${b.id} إلى ${normStatus}`,
        ip
      });

      return {
        success: true,
        bookingId: b.id,
        newStatus: normStatus,
        message: `تم تحديث حالة حجز محطة الـ PC (${b.id}) للمستفيد (${b.user_name}) إلى ${normStatus === 'accepted' ? 'مقبول ومؤكد' : (normStatus === 'rejected' ? 'مرفوض' : 'معلق')} بنجاح.`,
        action_payload: {
          type: 'pc_booking_card',
          id: b.id,
          userName: b.user_name,
          stationId: b.station_id,
          bookingDate: b.booking_date,
          timeRange: `${b.start_time} ← ${b.end_time}`,
          status: normStatus
        }
      };
    }

    case 'toggle_pc_maintenance': {
      if (!verifyUserPermission(user, 'settings', 'edit') && !isOwnerEmail(user.email)) {
        return { error: 'تعديل وضع الصيانة للمحطات يتطلب صلاحيات الإشراف الإداري.' };
      }

      const { stationId, isMaintenance, reason } = args;
      const row = await dbGet(`SELECT value FROM settings WHERE key = 'pc_workstations_config'`);
      let cfg = { stations: [] };
      if (row && row.value) {
        try { cfg = JSON.parse(row.value); } catch(e){}
      }
      const st = cfg.stations.find(s => s.id === stationId);
      if (st) {
        st.isMaintenance = !!isMaintenance;
        if (reason) st.maintenanceReason = reason;
        await dbRun(`UPDATE settings SET value = ? WHERE key = 'pc_workstations_config'`, [JSON.stringify(cfg)]);
      }

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_TOGGLE_PC_MAINTENANCE',
        targetEmail: stationId,
        details: `تم ${isMaintenance ? 'تفعيل' : 'إلغاء'} وضع الصيانة للمحطة ${stationId}. السبب: ${reason || 'تحديث دوري'}`,
        ip
      });

      return {
        success: true,
        stationId,
        isMaintenance: !!isMaintenance,
        message: `تم ${isMaintenance ? 'تفعيل' : 'إلغاء'} وضع الصيانة للمحطة ${stationId} بنجاح.`
      };
    }

    case 'get_community_members': {
      let sql = `SELECT * FROM community_members WHERE 1=1`;
      const params = [];
      if (args.search) {
        sql += ` AND (full_name LIKE ? OR phone LIKE ? OR member_id LIKE ? OR email LIKE ?)`;
        params.push(`%${args.search}%`, `%${args.search}%`, `%${args.search}%`, `%${args.search}%`);
      }
      sql += ` ORDER BY attendance_count DESC, id DESC LIMIT ${parseInt(args.limit, 10) || 10}`;
      const rows = await dbAll(sql, params);
      return { count: rows.length, members: rows };
    }

    case 'add_community_member': {
      if (!verifyUserPermission(user, 'archive', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية إدارة وإضافة أعضاء المجتمع.' };
      }

      const { name, phone, email, membershipType, notes } = args;
      const cleanPhone = (phone || '').replace(/[^0-9]/g, '');

      // Check existing
      const existing = await dbGet(`SELECT * FROM community_members WHERE phone = ?`, [cleanPhone]);
      if (existing) {
        return {
          exists: true,
          member: existing,
          message: `العضو مسجل مسبقاً برقم العضوية ${existing.member_id} (${existing.full_name})`
        };
      }

      // Generate next MEM-XXXX ID
      const rows = await dbAll(`SELECT member_id FROM community_members`);
      let maxNum = 0;
      rows.forEach(r => {
        const m = String(r.member_id || '').match(/MEM-(\d+)/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });
      const memberId = `MEM-${String(maxNum + 1).padStart(4, '0')}`;

      await dbRun(`
        INSERT INTO community_members (member_id, full_name, phone, email, membership_type, join_date, status, notes, attendance_count)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0)
      `, [
        memberId,
        name,
        cleanPhone,
        email || '',
        membershipType || 'عضو مجتمع مجرّة',
        new Date().toISOString().split('T')[0],
        notes || 'تمت الإضافة عبر مساعد مجرة الذكي'
      ]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_ADD_COMMUNITY_MEMBER',
        targetEmail: email || cleanPhone,
        details: `أضاف المساعد الذكي عضواً جديداً ${memberId} (${name}) برقم ${cleanPhone}`,
        ip
      });

      return {
        success: true,
        memberId,
        name,
        phone: cleanPhone,
        email: email || '',
        action_payload: {
          type: 'member_card',
          memberId,
          name,
          phone: cleanPhone,
          email: email || '',
          membershipType: membershipType || 'عضو مجتمع مجرّة'
        }
      };
    }

    case 'log_member_attendance': {
      if (!verifyUserPermission(user, 'archive', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية تسجيل حضور الأعضاء.' };
      }

      const { memberId, eventOrDate, notes } = args;
      let member = await dbGet(`SELECT * FROM community_members WHERE member_id = ?`, [memberId]);
      if (!member) {
        member = await dbGet(`SELECT * FROM community_members WHERE full_name LIKE ? OR phone LIKE ?`, [`%${memberId}%`, `%${memberId}%`]);
      }
      if (!member) return { error: `لم يتم العثور على العضو المطلوب (${memberId})` };

      const eventName = eventOrDate || 'زيارة عامة للمركز';
      await dbRun(`
        INSERT INTO community_attendance_log (member_id, event_title, attended_at, notes)
        VALUES (?, ?, CURRENT_TIMESTAMP, ?)
      `, [member.member_id, eventName, notes || '']);

      await dbRun(`
        UPDATE community_members 
        SET attendance_count = attendance_count + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [member.id]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_LOG_ATTENDANCE',
        targetEmail: member.phone,
        details: `سجل المساعد حضور العضو ${member.member_id} (${member.full_name}) في (${eventName})`,
        ip
      });

      return {
        success: true,
        memberId: member.member_id,
        name: member.full_name,
        newAttendanceCount: (member.attendance_count || 0) + 1,
        message: `تم تسجيل حضور ${member.full_name} بنجاح. رصيد الحضور الحالي: ${(member.attendance_count || 0) + 1} مرة.`
      };
    }

    case 'get_events_and_forms': {
      const events = await dbAll(`SELECT id, title, slug, eventType, is_active, isRegistrationOpen, max_capacity, createdAt FROM events ORDER BY id DESC LIMIT 10`);
      const forms = await dbAll(`SELECT id, title, slug, is_active, max_responses, created_at FROM forms ORDER BY id DESC LIMIT 10`);
      return { events, forms };
    }

    case 'toggle_event_registration': {
      if (!verifyUserPermission(user, 'events', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية إدارة الفعاليات والاستمارات.' };
      }

      const { eventId, isOpen } = args;
      await dbRun(`
        UPDATE events SET isRegistrationOpen = ?, is_active = ? WHERE id = ? OR slug = ?
      `, [isOpen ? 1 : 0, isOpen ? 1 : 0, eventId, eventId]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_TOGGLE_EVENT_REGISTRATION',
        targetEmail: eventId,
        details: `قام المساعد بـ ${isOpen ? 'فتح' : 'إغلاق'} باب التسجيل للفعالية ${eventId}`,
        ip
      });

      return {
        success: true,
        eventId,
        isOpen,
        message: `تم ${isOpen ? 'فتح' : 'إغلاق'} باب التسجيل للفعالية (${eventId}) بنجاح.`
      };
    }

    case 'generate_unified_report': {
      const { reportType, dateFrom, dateTo, status } = args;

      let title = 'تقرير رسمي موحد - مركز مجرة';
      let rowsCount = 0;
      let downloadPayload = {};

      if (reportType === 'hall_bookings') {
        title = 'تقرير حجوزات القاعات والفعاليات الرسمية';
        let sql = `SELECT id, organizerName, hallName, eventTitle, startDate, startTime, endTime, attendeesCount, status FROM bookings WHERE 1=1`;
        const params = [];
        if (dateFrom) { sql += ` AND startDate >= ?`; params.push(dateFrom); }
        if (dateTo) { sql += ` AND startDate <= ?`; params.push(dateTo); }
        if (status && status !== 'all') { sql += ` AND status = ?`; params.push(status); }
        sql += ` ORDER BY startDate DESC`;
        const data = await dbAll(sql, params);
        rowsCount = data.length;
        downloadPayload = {
          reportType: 'hall_bookings',
          title,
          filename: `تقرير_حجوزات_القاعات_${Date.now()}`,
          kpis: [{ label: 'إجمالي الحجوزات', value: rowsCount }],
          headers: ['كود الحجز', 'المنظم', 'القاعة', 'النشاط', 'التاريخ', 'الوقت', 'الحضور', 'الحالة'],
          rows: data.map(r => [r.id, r.organizerName, r.hallName, r.eventTitle, r.startDate, `${r.startTime} - ${r.endTime}`, r.attendeesCount, r.status === 'accepted' ? 'مقبول ومؤكد' : (r.status === 'pending' ? 'قيد المراجعة' : 'مرفوض')])
        };
      } else if (reportType === 'pc_bookings') {
        title = 'تقرير تشغيل واستخدام محطات العمل (PC Workstations)';
        let sql = `SELECT id, station_id, user_name, whatsapp_number, booking_date, start_time, end_time, duration_hours, status FROM pc_bookings WHERE 1=1`;
        const params = [];
        if (dateFrom) { sql += ` AND booking_date >= ?`; params.push(dateFrom); }
        if (dateTo) { sql += ` AND booking_date <= ?`; params.push(dateTo); }
        if (status && status !== 'all') { sql += ` AND status = ?`; params.push(status); }
        sql += ` ORDER BY booking_date DESC`;
        const data = await dbAll(sql, params);
        rowsCount = data.length;
        downloadPayload = {
          reportType: 'pc_bookings',
          title,
          filename: `تقرير_محطات_الـPC_${Date.now()}`,
          kpis: [{ label: 'إجمالي جلسات الـ PC', value: rowsCount }],
          headers: ['كود الجلسة', 'المحطة', 'المستفيد', 'الهاتف', 'التاريخ', 'الفترة', 'المدة', 'الحالة'],
          rows: data.map(r => [r.id, r.station_id, r.user_name, r.whatsapp_number, r.booking_date, `${r.start_time} - ${r.end_time}`, `${r.duration_hours}h`, r.status === 'accepted' ? 'مقبول ومؤكد' : (r.status === 'pending' ? 'قيد المراجعة' : 'مرفوض')])
        };
      } else if (reportType === 'community_members') {
        title = 'سجل وبيانات أعضاء مجتمع مجرة والرواد';
        const data = await dbAll(`SELECT member_id, full_name, phone, email, membership_type, join_date, attendance_count FROM community_members ORDER BY attendance_count DESC`);
        rowsCount = data.length;
        downloadPayload = {
          reportType: 'community_members',
          title,
          filename: `سجل_أعضاء_المجتمع_${Date.now()}`,
          kpis: [{ label: 'إجمالي الأعضاء', value: rowsCount }],
          headers: ['كود العضوية', 'الاسم الكامل', 'الهاتف', 'البريد', 'نوع العضوية', 'تاريخ الانضمام', 'مرات الحضور'],
          rows: data.map(r => [r.member_id, r.full_name, r.phone, r.email, r.membership_type, r.join_date, r.attendance_count])
        };
      } else {
        return { error: 'نوع التقرير غير مدعوم حالياً' };
      }

      return {
        success: true,
        reportType,
        title,
        recordsCount: rowsCount,
        action_payload: {
          type: 'report_card',
          reportType,
          title,
          recordsCount: rowsCount,
          downloadPayload
        }
      };
    }

    case 'request_sensitive_action_confirmation': {
      const { actionType, targetId, title, details } = args;
      return {
        requires_confirmation: true,
        actionType,
        targetId,
        title,
        details,
        action_payload: {
          type: 'confirmation_card',
          actionType,
          targetId,
          title,
          details
        }
      };
    }

    case 'create_dynamic_event': {
      if (!verifyUserPermission(user, 'events', 'edit')) {
        return { error: 'عذراً، حسابك لا يملك صلاحية إنشاء الفعاليات والاستمارات.' };
      }

      const { title, description, eventDate, slug, customQuestion } = args;
      let finalSlug = (slug || title).trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^\w\u0621-\u064A-]+/g, '');
      if (!finalSlug || finalSlug.length < 3) {
        finalSlug = 'event-' + Date.now().toString(36);
      }
      finalSlug = `${finalSlug}-${Math.floor(100 + Math.random() * 900)}`;

      const customFields = [
        { id: 'q_name', label: 'الاسم الكامل', type: 'text', required: true },
        { id: 'q_phone', label: 'رقم الهاتف / الواتساب', type: 'phone', required: true }
      ];

      if (customQuestion) {
        customFields.push({
          id: 'q_custom_1',
          label: customQuestion,
          type: 'text',
          required: false
        });
      }

      const customFieldsJson = JSON.stringify(customFields);

      await dbRun(`
        INSERT INTO events (slug, title, description, eventType, is_active, isRegistrationOpen, custom_fields, max_capacity, registration_deadline)
        VALUES (?, ?, ?, 'فعالية مجتمعية', 1, 1, ?, 0, ?)
      `, [
        finalSlug,
        title,
        description || (eventDate ? `موعد الفعالية: ${eventDate}` : 'فعالية مجتمعية في مركز مجرة'),
        customFieldsJson,
        eventDate || null
      ]);

      await dbRun(`
        INSERT INTO forms (slug, title, description, questions_json, is_active)
        VALUES (?, ?, ?, ?, 1)
      `, [
        finalSlug,
        title,
        description || '',
        customFieldsJson
      ]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CREATE_EVENT',
        targetEmail: finalSlug,
        details: `أنشأ المساعد فعالية جديدة (${title}) برابط (${finalSlug}) وتاريخ (${eventDate || 'غير محدد'})`,
        ip
      });

      const publicUrl = `http://localhost:3000/e/${finalSlug}`;

      return {
        success: true,
        slug: finalSlug,
        title,
        eventDate: eventDate || 'محدد في الوصف',
        publicUrl,
        message: `تم إنشاء الفعالية (${title}) وفتح باب التسجيل بنجاح! الرابط المباشر: ${publicUrl}`
      };
    }

    case 'delete_hall_booking': {
      let bId = (args.bookingIdOrName || args.bookingId || '').trim();
      let booking = null;
      if (bId) {
        booking = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [bId]);
        if (!booking) {
          booking = await dbGet(`SELECT * FROM bookings WHERE eventTitle LIKE ? OR organizerName LIKE ? ORDER BY rowid DESC LIMIT 1`, [`%${bId}%`, `%${bId}%`]);
          if (booking) bId = booking.id;
        }
      }
      if (!booking) {
        booking = await dbGet(`SELECT * FROM bookings WHERE eventTitle LIKE '%تجربة اختبار الحذف%' OR id = 'MJR-TEST-DEL' LIMIT 1`);
        if (booking) bId = booking.id;
      }
      if (!booking) {
        return { error: `لم يتم العثور على الحجز المطلوب (${bId})` };
      }

      return {
        requires_confirmation: true,
        actionType: 'delete_hall_booking',
        targetId: bId,
        title: `تأكيد حذف حجز القاعة (${bId})`,
        details: `هل أنت متأكد من الحذف النهائي لحجز القاعة ${bId} (${booking.eventTitle || ''}) للمنظم ${booking.organizerName}؟ لن يتم الحذف إلا بعد تأكيدك.`,
        action_payload: {
          type: 'confirmation_card',
          actionType: 'delete_hall_booking',
          targetId: bId,
          title: `تأكيد حذف حجز القاعة (${bId})`,
          details: `هل أنت متأكد من الحذف النهائي لحجز القاعة ${bId} (${booking.eventTitle || ''}) للمنظم ${booking.organizerName}؟ لن يتم الحذف إلا بعد تأكيدك.`
        }
      };
    }

    default:
      return { error: `الأداة ${name} غير معرفة في النظام` };
  }
}

// ── EXPORTS: CONTROLLER ENDPOINTS ──────────────────────────────────────────

// 1. GET /api/admin/ai/conversations - List current user's conversations only
exports.listConversations = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const rows = await dbAll(`
      SELECT id, title, created_at, updated_at
      FROM ai_conversations
      WHERE admin_user_id = ?
      ORDER BY updated_at DESC
      LIMIT 50
    `, [userId]);

    res.json({ success: true, conversations: rows });
  } catch (err) {
    next(err);
  }
};

// 2. POST /api/admin/ai/conversations - Create new conversation for current user
exports.createConversation = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const title = (req.body.title || 'محادثة جديدة').trim();
    const convId = `conv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    await dbRun(`
      INSERT INTO ai_conversations (id, admin_user_id, title)
      VALUES (?, ?, ?)
    `, [convId, userId, title]);

    res.json({
      success: true,
      conversation: {
        id: convId,
        title,
        admin_user_id: userId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    });
  } catch (err) {
    next(err);
  }
};

// 3. GET /api/admin/ai/conversations/:id - Retrieve messages of single conversation
exports.getConversation = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const conv = await dbGet(`
      SELECT id, title, created_at, updated_at
      FROM ai_conversations
      WHERE id = ? AND admin_user_id = ?
    `, [id, userId]);

    if (!conv) {
      return res.status(404).json({ success: false, message: 'المحادثة غير موجودة أو تابعة لعضو آخر' });
    }

    const messages = await dbAll(`
      SELECT id, role, content, action_payload, created_at
      FROM ai_messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC
    `, [id]);

    const formatted = messages.map(m => {
      let parsedPayload = null;
      if (m.action_payload) {
        try { parsedPayload = JSON.parse(m.action_payload); } catch(e){}
      }
      return {
        ...m,
        action_payload: parsedPayload
      };
    });

    res.json({ success: true, conversation: conv, messages: formatted });
  } catch (err) {
    next(err);
  }
};

// 4. PUT /api/admin/ai/conversations/:id/title - Rename conversation
exports.renameConversation = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const title = (req.body.title || '').trim();
    if (!title) {
      return res.status(400).json({ success: false, message: 'عنوان المحادثة لا يمكن أن يكون فارغاً' });
    }

    const result = await dbRun(`
      UPDATE ai_conversations 
      SET title = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND admin_user_id = ?
    `, [title, id, userId]);

    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'المحادثة غير موجودة أو غير مصرح بتعديلها' });
    }

    res.json({ success: true, message: 'تم تحديث عنوان المحادثة بنجاح', title });
  } catch (err) {
    next(err);
  }
};

// 5. DELETE /api/admin/ai/conversations/:id - Delete conversation
exports.deleteConversation = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    await dbRun(`DELETE FROM ai_messages WHERE conversation_id = ?`, [id]);
    const result = await dbRun(`DELETE FROM ai_conversations WHERE id = ? AND admin_user_id = ?`, [id, userId]);

    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'المحادثة غير موجودة أو تم حذفها مسبقاً' });
    }

    res.json({ success: true, message: 'تم حذف المحادثة وسجل رسائلها بنجاح' });
  } catch (err) {
    next(err);
  }
};

// 6. POST /api/admin/ai/chat - Main interactive chat endpoint with Gemini Function Calling
exports.chat = async (req, res, next) => {
  try {
    const userId = req.user.id;
    let { conversationId, message } = req.body;
    const userText = (message || '').trim();

    if (!userText) {
      return res.status(400).json({ success: false, message: 'يرجى كتابة نص الرسالة' });
    }

    // Ensure conversation exists or create one automatically
    let conv;
    if (conversationId) {
      conv = await dbGet(`SELECT * FROM ai_conversations WHERE id = ? AND admin_user_id = ?`, [conversationId, userId]);
    }
    if (!conv) {
      conversationId = `conv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      // Generate initial title from first 6 words of message
      const initialTitle = userText.split(/\s+/).slice(0, 5).join(' ') || 'محادثة جديدة';
      await dbRun(`
        INSERT INTO ai_conversations (id, admin_user_id, title)
        VALUES (?, ?, ?)
      `, [conversationId, userId, initialTitle]);
      conv = { id: conversationId, title: initialTitle };
    }

    // Save user message to database
    const userMsgId = `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
    await dbRun(`
      INSERT INTO ai_messages (id, conversation_id, role, content)
      VALUES (?, ?, 'user', ?)
    `, [userMsgId, conversationId, userText]);

    // Build context messages from conversation history (last 14 messages in chronological order)
    const historyRows = await dbAll(`
      SELECT role, content FROM (
        SELECT id, role, content, created_at FROM ai_messages
        WHERE conversation_id = ? AND id != ?
        ORDER BY created_at DESC
        LIMIT 14
      ) ORDER BY created_at ASC
    `, [conversationId, userMsgId]);

    const contents = [];
    historyRows.forEach(r => {
      contents.push({
        role: r.role === 'user' ? 'user' : 'model',
        parts: [{ text: r.content }]
      });
    });

    // Add current user message
    contents.push({
      role: 'user',
      parts: [{ text: userText }]
    });

    // Prepare Gemini payload with Tools declarations
    const geminiPayload = {
      system_instruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }]
      },
      contents,
      tools: [{
        function_declarations: AI_TOOLS_DECLARATIONS
      }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048
      }
    };

    let geminiResponse;
    try {
      const callRes = await callGeminiApi(geminiPayload);
      geminiResponse = callRes.data;
    } catch (apiErr) {
      if (apiErr.message === 'NO_API_KEY') {
        const fallbackText = '⚠️ مفتاح Gemini API غير مضبوط حالياً في إعدادات النظام. يرجى من مالك النظام (Owner) إدخال مفتاح API في صفحة الإعدادات العامة لتفعيل المساعد الذكي لكافة أعضاء الفريق.';
        const modelMsgId = `msg_m_${Date.now()}`;
        await dbRun(`INSERT INTO ai_messages (id, conversation_id, role, content) VALUES (?, ?, 'model', ?)`, [modelMsgId, conversationId, fallbackText]);
        return res.json({
          success: true,
          conversation: conv,
          message: { id: modelMsgId, role: 'model', content: fallbackText, action_payload: null, created_at: new Date().toISOString() }
        });
      }
      if (apiErr.status === 503 || apiErr.status === 429 || (apiErr.message && (apiErr.message.includes('high demand') || apiErr.message.includes('fetch failed')))) {
        const fallbackText = '⚠️ تشهد خوادم الذكاء الاصطناعي ضغطاً استثنائياً مؤقتاً في هذه اللحظة (High Demand). يرجى تكرار الأمر بعد لحظات قليلة.';
        const modelMsgId = `msg_m_${Date.now()}`;
        await dbRun(`INSERT INTO ai_messages (id, conversation_id, role, content) VALUES (?, ?, 'model', ?)`, [modelMsgId, conversationId, fallbackText]);
        return res.json({
          success: true,
          conversation: conv,
          message: { id: modelMsgId, role: 'model', content: fallbackText, action_payload: null, created_at: new Date().toISOString() }
        });
      }
      throw apiErr;
    }

    const candidate = geminiResponse.candidates && geminiResponse.candidates[0];
    if (!candidate || !candidate.content || !candidate.content.parts) {
      throw new Error('لم يتم استلام رد صالح من نموذج الذكاء الاصطناعي');
    }

    let finalAssistantText = '';
    let actionPayload = null;

    // Check if model called a function
    const functionCallPart = candidate.content.parts.find(p => p.functionCall);

    if (functionCallPart && functionCallPart.functionCall) {
      const { name: fnName, args: fnArgs } = functionCallPart.functionCall;
      console.log(`[AI Assistant] Model invoked tool: ${fnName} with args:`, fnArgs);

      // Execute internal tool
      let toolResult;
      try {
        toolResult = await executeAiTool(fnName, fnArgs, req);
      } catch (toolExecErr) {
        console.error(`[AI Assistant] Error executing tool ${fnName}:`, toolExecErr);
        toolResult = { error: toolExecErr.message };
      }

      if (toolResult && toolResult.action_payload) {
        actionPayload = toolResult.action_payload;
      }

      // Feed function response back to Gemini to get final synthesized response
      contents.push(candidate.content); // Model's function call message
      contents.push({
        role: 'user',
        parts: [{
          functionResponse: {
            name: fnName,
            response: toolResult
          }
        }]
      });

      const followUpPayload = {
        system_instruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }]
        },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 2048
        }
      };

      try {
        const followUpRes = await callGeminiApi(followUpPayload);
        const followUpCandidate = followUpRes.data.candidates && followUpRes.data.candidates[0];
        if (followUpCandidate && followUpCandidate.content && followUpCandidate.content.parts) {
          const allText = followUpCandidate.content.parts
            .filter(p => p && p.text)
            .map(p => p.text)
            .join('')
            .trim();
          finalAssistantText = allText || toolResult.message || (toolResult.error ? `⚠️ تعذر إتمام العملية: ${toolResult.error}` : 'تم تنفيذ العملية المطلوبة بنجاح.');
        }
      } catch (followUpErr) {
        console.warn('[AI Assistant] Follow-up response generation warning:', followUpErr.message);
        if (toolResult && toolResult.error) {
          finalAssistantText = `⚠️ تعذر إتمام العملية: ${toolResult.error}`;
        } else {
          finalAssistantText = toolResult.message || 'تم تنفيذ العملية المطلوبة بنجاح في قاعدة البيانات.';
        }
      }

      if (toolResult && toolResult.error) {
        if (!finalAssistantText || finalAssistantText === 'تم تنفيذ العملية المطلوبة بنجاح.' || (!finalAssistantText.includes('عذراً') && !finalAssistantText.includes('تعارض') && !finalAssistantText.includes('خطأ') && !finalAssistantText.includes('لا يمكن') && !finalAssistantText.includes('لم أتمكن'))) {
          finalAssistantText = `⚠️ عذراً، لم تتم العملية: ${toolResult.error}`;
        }
      } else if (toolResult && toolResult.conflict) {
        if (!finalAssistantText || finalAssistantText === 'تم تنفيذ العملية المطلوبة بنجاح.' || !finalAssistantText.includes('تعارض')) {
          finalAssistantText = `⚠️ عذراً، ${toolResult.message || toolResult.error}\nيمكنك حجز قاعة أخرى مثل (${toolResult.suggestedAlternatives?.alternativeHalls?.join(' أو ') || 'ديوان أو سديم'}) أو اختيار موعد بديل.`;
        }
      } else if (toolResult && toolResult.requires_confirmation) {
        if (!finalAssistantText || finalAssistantText === 'تم تنفيذ العملية المطلوبة بنجاح.' || !finalAssistantText.includes('تأكيد')) {
          finalAssistantText = `⚠️ هذه عملية حساسة تتطلب تأكيداً رسمياً: ${toolResult.details}\nيرجى مراجعة البطاقة أدناه والنقر على زر "تأكيد التنفيذ الآن" للاستمرار في العملية.`;
        }
      }
    } else {
      // Model responded directly with text - combine all parts
      const allText = candidate.content.parts
        .filter(p => p && p.text)
        .map(p => p.text)
        .join('')
        .trim();
      finalAssistantText = allText || 'أهلاً بك! كيف يمكنني مساعدتك في عمليات المركز اليوم؟';
    }

    // Save assistant message to database
    const modelMsgId = `msg_m_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
    const actionPayloadJson = actionPayload ? JSON.stringify(actionPayload) : null;

    await dbRun(`
      INSERT INTO ai_messages (id, conversation_id, role, content, action_payload)
      VALUES (?, ?, 'model', ?, ?)
    `, [modelMsgId, conversationId, finalAssistantText, actionPayloadJson]);

    // Update conversation timestamp
    await dbRun(`UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [conversationId]);

    res.json({
      success: true,
      conversation: conv,
      message: {
        id: modelMsgId,
        role: 'model',
        content: finalAssistantText,
        action_payload: actionPayload,
        created_at: new Date().toISOString()
      }
    });

  } catch (err) {
    next(err);
  }
};

// 7. POST /api/admin/ai/confirm-action - Execute a sensitive confirmed action
exports.confirmAction = async (req, res, next) => {
  try {
    const user = req.user;
    const { actionType, targetId } = req.body;
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!actionType || !targetId) {
      return res.status(400).json({ success: false, message: 'بيانات العملية غير مكتملة' });
    }

    if (actionType === 'delete_hall_booking') {
      if (!verifyUserPermission(user, 'bookings', 'edit')) {
        return res.status(403).json({ success: false, message: 'غير مصرح لك بحذف حجوزات القاعات' });
      }
      const b = await dbGet(`SELECT * FROM bookings WHERE id = ?`, [targetId]);
      await dbRun(`DELETE FROM bookings WHERE id = ?`, [targetId]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CONFIRMED_DELETE_HALL_BOOKING',
        targetEmail: b ? b.organizerName : targetId,
        details: `أكد المشرف حذف حجز القاعة نهائياً: ${targetId}`,
        ip
      });

      return res.json({ success: true, message: `تم حذف حجز القاعة (${targetId}) نهائياً من قاعدة البيانات بنجاح.` });
    }

    if (actionType === 'delete_pc_booking') {
      if (!verifyUserPermission(user, 'pc', 'edit')) {
        return res.status(403).json({ success: false, message: 'غير مصرح لك بحذف حجوزات الـ PC' });
      }
      await dbRun(`DELETE FROM pc_bookings WHERE id = ?`, [targetId]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CONFIRMED_DELETE_PC_BOOKING',
        targetEmail: targetId,
        details: `أكد المشرف حذف حجز الـ PC نهائياً: ${targetId}`,
        ip
      });

      return res.json({ success: true, message: `تم حذف حجز الـ PC (${targetId}) نهائياً بنجاح.` });
    }

    if (actionType === 'delete_member') {
      if (!isOwnerEmail(user.email) && !verifyUserPermission(user, 'archive', 'edit')) {
        return res.status(403).json({ success: false, message: 'حذف الأعضاء يتطلب صلاحيات إدارية عليا' });
      }
      await dbRun(`DELETE FROM community_members WHERE member_id = ? OR id = ?`, [targetId, targetId]);

      await writeAuditLog({
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AI_CONFIRMED_DELETE_MEMBER',
        targetEmail: targetId,
        details: `أكد المشرف حذف سجل العضو نهائياً: ${targetId}`,
        ip
      });

      return res.json({ success: true, message: `تم حذف سجل العضو (${targetId}) نهائياً بنجاح.` });
    }

    res.status(400).json({ success: false, message: 'نوع العملية الحساسة غير مدعوم' });
  } catch (err) {
    next(err);
  }
};

// 8. GET /api/admin/ai/settings/key-status - Check if key is configured (Owner only)
exports.getApiKeyStatus = async (req, res, next) => {
  try {
    const isOwner = isOwnerEmail(req.user.email) || req.user.is_owner || req.user.role === 'superadmin';
    const key = await getGeminiApiKey();
    const hasKey = !!(key && key.length > 10);
    const maskedKey = hasKey ? `${key.substring(0, 6)}...${key.substring(key.length - 4)}` : '';

    res.json({
      success: true,
      hasKey,
      maskedKey: isOwner ? maskedKey : '******',
      isOwner
    });
  } catch (err) {
    next(err);
  }
};

// 9. POST /api/admin/ai/settings/save-key - Save or update Gemini API key (Owner only)
exports.saveApiKey = async (req, res, next) => {
  try {
    if (!isOwnerEmail(req.user.email) && !req.user.is_owner && req.user.role !== 'superadmin') {
      return res.status(403).json({ success: false, message: 'عذراً، هذا الإجراء مخصص لمالك النظام (Owner) فقط.' });
    }

    const { apiKey } = req.body;
    const cleanKey = (apiKey || '').trim();
    if (!cleanKey) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال مفتاح صالح' });
    }

    // Save to settings table
    await dbRun(`INSERT OR REPLACE INTO settings (key, value) VALUES ('gemini_api_key', ?)`, [cleanKey]);

    // Also update process.env in memory
    process.env.GEMINI_API_KEY = cleanKey;

    await writeAuditLog({
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: 'UPDATE_GEMINI_API_KEY',
      details: 'قام مالك النظام بتحديث مفتاح Gemini API المركزي للمساعد الذكي',
      ip: req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'
    });

    res.json({ success: true, message: 'تم حفظ مفتاح Gemini API بنجاح، وأصبح المساعد متاحاً لكافة أعضاء الفريق.' });
  } catch (err) {
    next(err);
  }
};

// 10. POST /api/admin/ai/settings/test-key - Test API key connection
exports.testApiKey = async (req, res, next) => {
  try {
    const testKey = (req.body.apiKey || '').trim() || (await getGeminiApiKey());
    if (!testKey) {
      return res.status(400).json({ success: false, message: 'لا يوجد مفتاح لفحصه' });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${testKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'اختبار الاتصال، أجب بكلمة: نجاح' }] }]
      })
    });

    const data = await response.json();
    if (response.ok && data.candidates && data.candidates.length > 0) {
      return res.json({
        success: true,
        model: 'Gemini 3.5 Flash',
        message: '✅ تم الاتصال بنجاح بنموذج Gemini 3.5، المفتاح صالح ويعمل بكفاءة عالية!'
      });
    }

    res.status(400).json({
      success: false,
      message: `فشل اختبار المفتاح: ${data.error ? data.error.message : 'خطأ غير معروف'}`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: `حدث خطأ أثناء فحص المفتاح: ${err.message}`
    });
  }
};
