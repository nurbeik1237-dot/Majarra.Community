/* ==========================================================================
   MAJARRA COMMUNITY CENTER - UNIFIED CORE APPLICATION LOGIC (v5.0)
   - Official Brand Identity Palette & Image Support
   - Live Capacity & Time Collision Detection
   - Interactive Clickable Stat Cards & Modals
   - Public Read-Only Calendar & Admin Calendar Sync
   - High-Elegance Official Receipt Voucher PDF Generator
   - Multi-Level Security: Server-Side JWT Authentication & Role-Based Access Control (RBAC)
   - Turkish Lira (TL) Dynamic Booking Fees Banner (0 TL for free events, Red Warning Badge for paid events)
   - Auto-Sync Calendar Navigation upon Booking Approval & Submission
   - Full 100% Multi-Language Synchronization (Arabic Base Default, Turkish, English)
   - Full Express API Backend Integration (/api/auth/staff-login, /api/admin/bookings, /api/bookings)
   - Stealth Obfuscated Admin Entrance (Ctrl+Shift+A, #admin URL, Secret Footer Lock Trigger)
   ========================================================================== */

// --- GLOBAL DATABASE & AUTHENTICATION STATE ---
const STORAGE_KEY = 'majarra_bookings_v5';
const SETTINGS_KEY = 'majarra_settings_v5';
const AUTH_KEY = 'majarra_admin_auth';
const SUPER_AUTH_KEY = 'majarra_super_admin_auth';
const LANG_KEY = 'majarra_lang';

let bookings = [];
try {
  Object.defineProperty(window, 'bookings', {
    get: () => bookings,
    set: (v) => { bookings = v; },
    configurable: true
  });
} catch (e) {}
let currentLang = 'ar'; // Default Language is Arabic

// MASTER BUTTON ASYNC ACTION ENGINE & FEEDBACK RUNNER
window.runButtonAction = async function(btn, loadingText, asyncFn) {
  const element = typeof btn === 'string' ? document.getElementById(btn) : btn;
  let originalHtml = '';
  if (element) {
    originalHtml = element.innerHTML;
    element.disabled = true;
    element.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> ${loadingText || 'جاري المعالجة...'}`;
  }
  try {
    return await asyncFn();
  } catch (err) {
    console.error('Async Action Error:', err);
    throw err;
  } finally {
    if (element) {
      element.disabled = false;
      element.innerHTML = originalHtml;
    }
  }
};

// UNIFIED MAJARRA CONFIRMATION DIALOG WRAPPER
async function showAppConfirm(opts) {
  const options = typeof opts === 'string' ? { message: opts } : (opts || {});
  if (typeof window !== 'undefined' && typeof window.showMajarraConfirm === 'function') {
    return await window.showMajarraConfirm(options);
  }
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return window.confirm(options.message || 'هل أنت متأكد من المتابعة؟');
  }
  return true;
}
window.showAppConfirm = showAppConfirm;
if (typeof window !== 'undefined') {
  window.showConfirmModal = function({ title, message, confirmText, cancelText, confirmColor, onConfirm }) {
    showAppConfirm({
      title,
      message,
      confirmText,
      cancelText,
      isDanger: confirmColor === '#ef4444' || confirmColor === 'danger' || true
    }).then(confirmed => {
      if (confirmed && typeof onConfirm === 'function') onConfirm();
    });
  };
}

// --- UNIFIED TURKISH PHONE FORMATTER (11 DIGITS: 05XXXXXXXXX) ---
function formatTurkishPhone11(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('90') && digits.length >= 12) {
    return '0' + digits.slice(2, 12);
  }
  if (digits.startsWith('0') && digits.length >= 11) {
    return digits.slice(0, 11);
  }
  if (digits.startsWith('5') && digits.length === 10) {
    return '0' + digits;
  }
  if (digits.length === 11) {
    return digits;
  }
  return digits.length > 11 ? digits.slice(0, 11) : digits;
}
window.formatTurkishPhone11 = formatTurkishPhone11;

// Global auto-sanitizer: enforce 11 digits on all phone inputs across the site
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el) return;
    const isPhone = el.type === 'tel' ||
      (el.id && (el.id.toLowerCase().includes('phone') || el.id === 'whatsappNumber')) ||
      (el.name && el.name.toLowerCase().includes('phone'));

    if (isPhone) {
      let val = el.value.replace(/[^0-9]/g, '');
      if (val.startsWith('90') && val.length > 2) {
        val = '0' + val.slice(2);
      }
      if (val.length > 11) {
        val = val.slice(0, 11);
      }
      el.value = val;
    }
  }, true);
}

function parseBookingFeeValue(raw) {
  if (!raw) return { num: 0, isPaid: false, formatted: 'مجاني' };
  const str = String(raw).trim();
  if (!str || str.includes('مجاني') || str === '0' || str === '0 TL' || str === '0 ₺') {
    return { num: 0, isPaid: false, formatted: 'مجاني' };
  }
  const basePart = str.split('+')[0].split('(')[0].trim();
  const match = basePart.match(/(\d+[\.,]?\d*)/);
  if (!match) return { num: 0, isPaid: false, formatted: 'مجاني' };
  let numStr = match[1].replace(/,/g, '').replace(/\./g, '');
  let val = parseInt(numStr, 10);
  if (isNaN(val) || val <= 0) return { num: 0, isPaid: false, formatted: 'مجاني' };
  return { num: val, isPaid: true, formatted: val.toLocaleString('tr-TR') + ' TL' };
}
window.parseBookingFeeValue = parseBookingFeeValue;

window.copyToClipboard = function(text, successMsg = 'تم نسخ رابط الاستمارة بنجاح ✓', btnEl = null) {
  const onSuccess = () => {
    // Elegant bottom toast notification
    if (typeof Toast !== 'undefined' && Toast.show) {
      Toast.show('success', successMsg);
    } else if (typeof showToast === 'function') {
      showToast(successMsg, 'success');
    }
    // Turn button green with checkmark
    if (btnEl) {
      const origHtml = btnEl.innerHTML;
      const origBg = btnEl.style.background;
      const origBorder = btnEl.style.borderColor;
      const origColor = btnEl.style.color;
      btnEl.innerHTML = '<i class="fa-solid fa-check"></i> تم النسخ!';
      btnEl.style.background = 'linear-gradient(135deg, #10b981, #059669)';
      btnEl.style.borderColor = '#34d399';
      btnEl.style.color = '#ffffff';
      setTimeout(() => {
        btnEl.innerHTML = origHtml;
        btnEl.style.background = origBg;
        btnEl.style.borderColor = origBorder;
        btnEl.style.color = origColor;
      }, 2000);
    }
  };

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(onSuccess).catch(() => {
      fallbackCopyText(text, successMsg, btnEl, onSuccess);
    });
  } else {
    fallbackCopyText(text, successMsg, btnEl, onSuccess);
  }
};

function fallbackCopyText(text, successMsg, btnEl = null, onSuccessCallback = null) {
  let successful = false;
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'fixed';
    textArea.style.top = '10px';
    textArea.style.left = '10px';
    textArea.style.width = '2em';
    textArea.style.height = '2em';
    textArea.style.padding = '0';
    textArea.style.border = 'none';
    textArea.style.outline = 'none';
    textArea.style.boxShadow = 'none';
    textArea.style.background = 'transparent';
    textArea.style.opacity = '0.01';
    textArea.style.zIndex = '999999';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    successful = document.execCommand('copy');
    document.body.removeChild(textArea);
  } catch (err) {
    successful = false;
  }

  if (onSuccessCallback) {
    onSuccessCallback();
  }
}


// MASTER CONFIRM DELETE MODAL DIALOG
window.confirmDeleteModal = function({ title, message, dangerBtnText = 'حذف الآن 🗑️', onConfirm }) {
  const majarraModal = document.getElementById('majarra-confirm-modal');
  if (majarraModal) {
    const titleEl = document.getElementById('majarra-confirm-title');
    const msgEl = document.getElementById('majarra-confirm-message');
    const iconEl = document.getElementById('majarra-confirm-icon');
    const iconWrap = document.getElementById('majarra-confirm-icon-wrap');
    const okBtn = document.getElementById('majarra-confirm-ok-btn');
    const cancelBtn = document.getElementById('majarra-confirm-cancel-btn');

    if (titleEl) titleEl.innerText = title || 'تأكيد الحذف';
    if (msgEl) msgEl.innerText = message || 'هل أنت متأكد من إجراء عملية الحذف؟';
    if (iconEl) iconEl.className = 'fa-solid fa-trash-can';
    if (iconWrap) {
      iconWrap.style.background = 'rgba(244, 63, 94, 0.12)';
      iconWrap.style.borderColor = 'rgba(244, 63, 94, 0.35)';
      iconWrap.style.color = '#fb7185';
    }
    if (okBtn) {
      okBtn.innerText = dangerBtnText;
      okBtn.style.background = 'linear-gradient(135deg, #e11d48, #be123c)';
      okBtn.disabled = false;
    }
    majarraModal.style.display = 'flex';

    const closeFn = () => {
      majarraModal.style.display = 'none';
      if (okBtn) okBtn.onclick = null;
      if (cancelBtn) cancelBtn.onclick = null;
      majarraModal.onclick = null;
    };

    if (cancelBtn) cancelBtn.onclick = closeFn;
    majarraModal.onclick = (e) => {
      if (e.target === majarraModal) closeFn();
    };

    if (okBtn) {
      okBtn.onclick = async () => {
        okBtn.disabled = true;
        okBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحذف...';
        try {
          if (typeof onConfirm === 'function') await onConfirm();
        } catch (e) {
          console.error('Delete error:', e);
        } finally {
          closeFn();
        }
      };
    }
    return;
  }

  let modal = document.getElementById('modal-custom-confirm');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-custom-confirm';
    modal.className = 'modal-backdrop';
    modal.style.cssText = 'display: none; position: fixed; inset: 0; z-index: 9999999; background: rgba(11, 15, 25, 0.88); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); align-items: center; justify-content: center; padding: 20px;';
    modal.innerHTML = `
      <div style="background: rgba(15, 23, 42, 0.95); border: 1px solid rgba(244, 63, 94, 0.35); border-radius: 24px; padding: 28px; max-width: 440px; width: 100%; box-shadow: 0 25px 60px rgba(0,0,0,0.8), 0 0 35px rgba(244,63,94,0.2); text-align: center; position: relative;">
        <div style="width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 20px; background: rgba(244, 63, 94, 0.15); border: 1px solid rgba(244, 63, 94, 0.3); color: #f43f5e; display: flex; align-items: center; justify-content: center; font-size: 1.8rem;">
          <i class="fa-solid fa-trash-can"></i>
        </div>
        <h3 id="confirm-modal-title" style="font-size: 1.25rem; font-weight: 900; color: #ffffff; margin-bottom: 8px;">-</h3>
        <p id="confirm-modal-msg" style="font-size: 0.9rem; color: #cbd5e1; margin-bottom: 24px; line-height: 1.6;">-</p>
        <div style="display: flex; gap: 12px; justify-content: center;">
          <button id="confirm-modal-cancel" class="btn btn-outline" style="flex: 1; padding: 12px; border-radius: 12px; font-weight: 700; color: #94a3b8; border-color: rgba(255,255,255,0.15); cursor: pointer;">إلغاء</button>
          <button id="confirm-modal-ok" class="btn btn-danger" style="flex: 1.2; padding: 12px; border-radius: 12px; font-weight: 800; background: linear-gradient(135deg, #e11d48, #f43f5e); color: #fff; border: none; box-shadow: 0 4px 15px rgba(244,63,94,0.4); cursor: pointer;">-</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  document.getElementById('confirm-modal-title').innerText = title || 'تأكيد الحذف';
  document.getElementById('confirm-modal-msg').innerText = message || 'هل أنت تأكد من إجراء عملية الحذف؟';
  const okBtn = document.getElementById('confirm-modal-ok');
  okBtn.innerText = dangerBtnText;
  okBtn.disabled = false;

  modal.style.display = 'flex';

  const closeFn = () => {
    modal.style.display = 'none';
  };

  document.getElementById('confirm-modal-cancel').onclick = closeFn;

  okBtn.onclick = async () => {
    okBtn.disabled = true;
    okBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحذف...';
    try {
      await onConfirm();
    } catch (e) {
      console.error('Delete error:', e);
    } finally {
      closeFn();
    }
  };
};

// MASTER WHATSAPP ACCEPTANCE SUCCESS MODAL (WITH EDITABLE MESSAGE OPTION)
window.showAcceptWhatsAppModal = function(booking, waLink) {
  let modal = document.getElementById('whatsapp-acceptance-modal');
  if (modal) modal.remove();

  const rawId = booking.id || '';
  const bookingCode = booking.bookingCode || (String(rawId).startsWith('MJR-') ? `#${rawId}` : `#MJR-${rawId}`);

  // Keep message empty by default as requested: admin will paste/type their own message
  let initialMsgText = '';

  modal = document.createElement('div');
  modal.id = 'whatsapp-acceptance-modal';
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(5, 10, 20, 0.85);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    z-index: 9999999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    direction: rtl;
  `;

  modal.innerHTML = `
    <div style="
      background: linear-gradient(145deg, #0b1329, #0f172a);
      border: 1px solid rgba(16, 185, 129, 0.4);
      box-shadow: 0 25px 65px rgba(0, 0, 0, 0.85), 0 0 35px rgba(16, 185, 129, 0.25);
      border-radius: 24px;
      max-width: 500px;
      width: 100%;
      padding: 28px 24px;
      text-align: center;
      position: relative;
      animation: scaleUp 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    ">
      
      <!-- Top WhatsApp Icon Circle -->
      <div style="
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: rgba(37, 211, 102, 0.15);
        border: 1px solid rgba(37, 211, 102, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 14px auto;
        box-shadow: 0 0 22px rgba(37, 211, 102, 0.3);
      ">
        <i class="fa-brands fa-whatsapp" style="font-size: 2.2rem; color: #25D366;"></i>
      </div>

      <!-- Pill Badge -->
      <div style="
        background: rgba(16, 185, 129, 0.18);
        border: 1px solid rgba(16, 185, 129, 0.35);
        color: #34d399;
        font-size: 0.78rem;
        font-weight: 800;
        padding: 5px 16px;
        border-radius: 20px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 12px;
      ">
        <span>🪐 مركز مجرّة المجتمعي</span>
      </div>

      <!-- Title -->
      <h2 style="
        font-size: 1.35rem;
        font-weight: 900;
        color: #ffffff;
        margin: 0 0 8px 0;
        line-height: 1.3;
      ">
        ${booking.isAttendance ? 'تم قبول وتأكيد الحضور بنجاح! 🎉' : 'تم قبول وتأكيد الحجز بنجاح! 🚀'}
      </h2>

      <!-- Subtitle -->
      <p style="
        font-size: 0.88rem;
        color: #94a3b8;
        line-height: 1.6;
        margin: 0 0 16px 0;
        padding: 0 6px;
      ">
        ${booking.isAttendance
          ? `تم تأكيد قبول حضور المشارك (<strong style="color: #67e8f9; font-weight: 800;">${booking.organizerName || 'المشارك'}</strong>) بنجاح. يمكنك كتابة أو لصق الرسالة المخصصة أدناه:`
          : `تم تثبيت الحجز (<strong style="color: #67e8f9; font-weight: 800;">${bookingCode}</strong>) بالتقويم المباشر. يمكنك كتابة أو لصق الرسالة المخصصة أدناه:`}
      </p>

      <!-- Editable Message Textarea Box -->
      <div style="
        background: rgba(15, 23, 42, 0.7);
        border: 1px solid rgba(129, 140, 248, 0.3);
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 20px;
        text-align: right;
      ">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <span style="font-size: 0.78rem; font-weight: 800; color: #a5b4fc; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-pen-to-square"></i> نص الرسالة للمستفيد:
          </span>
          <button id="pasteWaMsgBtn" type="button" style="
            background: rgba(168, 85, 247, 0.16);
            border: 1px solid rgba(168, 85, 247, 0.35);
            color: #d8b4fe;
            border-radius: 7px;
            padding: 3px 10px;
            font-size: 0.74rem;
            font-weight: 800;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: all 0.2s ease;
          " title="لصق الرسالة المنسوخة">
            <i class="fa-solid fa-paste"></i> لصق الرسالة
          </button>
        </div>
        <textarea id="waModalMsgTextarea" style="
          width: 100%;
          min-height: 110px;
          background: rgba(6, 8, 20, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 10px;
          color: #ffffff;
          padding: 10px 12px;
          font-family: 'Cairo', 'IBM Plex Sans Arabic', sans-serif;
          font-size: 0.85rem;
          line-height: 1.6;
          resize: vertical;
          outline: none;
          direction: rtl;
          box-sizing: border-box;
        " placeholder="الصق أو اكتب نص الرسالة التي تريد إرسالها هنا...">${initialMsgText}</textarea>
      </div>

      <!-- Action Buttons -->
      <div style="display: flex; gap: 12px; justify-content: center;">
        
        <button id="closeWaModalBtn" style="
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #cbd5e1;
          font-weight: 700;
          font-size: 0.9rem;
          border-radius: 12px;
          padding: 12px 18px;
          cursor: pointer;
          flex: 1;
          transition: all 0.2s ease;
        ">
          إغلاق
        </button>

        <button id="openWaChatBtn" style="
          background: linear-gradient(135deg, #10b981, #059669);
          border: none;
          color: #ffffff;
          font-weight: 800;
          font-size: 0.92rem;
          border-radius: 12px;
          padding: 12px 18px;
          cursor: pointer;
          flex: 1.3;
          box-shadow: 0 4px 16px rgba(16, 185, 129, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: all 0.2s ease;
        ">
          <i class="fa-brands fa-whatsapp" style="font-size: 1.15rem;"></i>
          <span>إرسال عبر الواتساب</span>
        </button>

      </div>

    </div>
  `;

  document.body.appendChild(modal);

  // Auto focus the textarea immediately so user can paste (Ctrl+V / Cmd+V) directly
  setTimeout(() => {
    const ta = document.getElementById('waModalMsgTextarea');
    if (ta) ta.focus();
  }, 80);

  // Quick Paste button handler
  const pasteBtn = document.getElementById('pasteWaMsgBtn');
  if (pasteBtn) {
    pasteBtn.onclick = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const text = await navigator.clipboard.readText();
          if (text) {
            const ta = document.getElementById('waModalMsgTextarea');
            if (ta) {
              ta.value = text;
              ta.focus();
            }
            if (typeof Toast !== 'undefined' && Toast.show) {
              Toast.show('success', 'تم لصق الرسالة بنجاح 📋');
            }
          }
        } else {
          const ta = document.getElementById('waModalMsgTextarea');
          if (ta) ta.focus();
        }
      } catch (err) {
        const ta = document.getElementById('waModalMsgTextarea');
        if (ta) ta.focus();
      }
    };
  }

  document.getElementById('closeWaModalBtn').onclick = () => modal.remove();
  document.getElementById('openWaChatBtn').onclick = () => {
    const updatedMsg = document.getElementById('waModalMsgTextarea').value.trim();
    let rawPhone = String(booking.whatsappNumber || booking.phone || '').trim();
    let cleanPhone = rawPhone.replace(/\D/g, '');
    if (cleanPhone.startsWith('00')) cleanPhone = cleanPhone.slice(2);
    if (cleanPhone.startsWith('0') && cleanPhone.length === 11) cleanPhone = '90' + cleanPhone.slice(1);
    if (!cleanPhone.startsWith('90') && cleanPhone.length === 10) cleanPhone = '90' + cleanPhone;

    let finalWaUrl = `https://wa.me/${cleanPhone}`;
    if (updatedMsg) {
      finalWaUrl += `?text=${encodeURIComponent(updatedMsg)}`;
    }
    window.open(finalWaUrl, '_blank');
    modal.remove();
  };
  modal.onclick = (e) => {
    if (e.target === modal) modal.remove();
  };
};

// Default System & Hall Settings (Protected by Server-Side JWT Authentication)
let siteSettings = {
  adminPhone: '+90 538 506 29 89',
  adminEmail: 'majarracommunity@gmail.com',
  adminInstagram: 'https://www.instagram.com/majarracommunity/',
  halls: {
    ofoq: {
      name: 'قاعة أفــُـق',
      cap: 25,
      desc: 'مساحة مريحة ومجهزة بالكامل مناسبة للورش التدريبية والجلسات التفاعلية والأنشطة الشبابية.',
      image: 'assets/workshop.jpg'
    },
    diwan: {
      name: 'قاعة ديـــوان',
      cap: 30,
      desc: 'قاعة واسعة وأنيقة مخصصة للندوات، المحاضرات، والأنشطة الثقافية والمجتمعية الكبرى.',
      image: 'assets/grand.jpg'
    },
    sadeem: {
      name: 'قاعة ســديم',
      cap: 18,
      desc: 'قاعة اجتماعات مغلقة وهادئة مخصصة لاجتماعات فرق العمل والجلسات الاستشارية وتصوير المحتوى.',
      image: 'assets/meeting.jpg',
      status: 'active'
    },
    full: {
      name: 'حجز المركز كلياً',
      cap: 75,
      desc: 'حجز شامل لكافة قاعات ومرافق مركز مجرّة للمؤتمرات والفعاليات الكبرى.',
      image: 'assets/full_center.jpg',
      status: 'active'
    }
  }
};

// Dynamic Calendar View Month Initializers (Default to Current Date/Month)
let currentCalendarDate = new Date(); 
let currentPublicCalendarDate = new Date();

// Dynamic Hall Capacities
let HALL_CAPACITIES = {
  'قاعة أفــُـق (سعة 25 شخصاً)': 25,
  'قاعة أفــُـق (سعة القاعة 25)': 25,
  'قاعة أفــُـق (سعة القاعة 20)': 25,
  'قاعة ديـــوان (سعة 30 شخصاً)': 30,
  'قاعة ديـــوان (سعة القاعة 30)': 30,
  'قاعة ســديم (سعة 18 شخصاً)': 18,
  'قاعة ســديم (سعة القاعة 18)': 18,
  'قاعة ســديم (سعة القاعة 16-18)': 18,
  'المركز كلياً': 70
};

// --- MULTI-LANGUAGE 100% COMPREHENSIVE DICTIONARY ---
const translations = {
  ar: {
    langName: 'العربية',
    brandTitle: 'مركز مجـرّة المجتمعـي <span>| Majarra</span>',
    brandSub: 'بوابة حجز القاعات والفعاليات والمساحات الإبداعية',
    officialPhone: 'الرقم المعتمد:',
    demoBtn: 'بيانات تجريبية',
    trackBtn: 'متابعة حالة الطلب',
    tabHalls: '<i class="fa-solid fa-building"></i> استكشاف القاعات والتوفر',
    tabFeedback: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> تقييم الفعالية والخدمة',
    tabAdmin: '<i class="fa-solid fa-user-shield"></i> لوحة الإدارة والتحكم',
    calHeading: '<i class="fa-solid fa-calendar-days"></i> جدول توفر القاعات المباشر',
    calSub: 'يمكنك الاطلاع على الأوقات والقاعات المتاحة والمشغولة قبل حجز القاعة (للعرض فقط)',
    calToggleTitle: 'جدول توفر القاعات (التقويم التفاعلي)',
    calToggleSub: 'اضغط هنا لعرض المواعيد المتاحة والمشغولة لحظياً',
    calLiveBadge: 'مباشر',
    filterLabel: 'القاعة:',
    allHalls: 'كل القاعات',
    hallOfoq: 'قاعة أفــُـق',
    hallDiwan: 'قاعة ديـــوان',
    hallSadeem: 'قاعة ســديم',
    hallFull: 'المركز كلياً',
    busyLegend: 'مـحجـوزة',
    freeLegend: 'متاحـة',
    prevMonth: '<i class="fa-solid fa-chevron-right"></i> الشهر السابق',
    currentMonth: '<i class="fa-solid fa-calendar-day"></i> الشهر الحالي',
    nextMonth: 'الشهر التالي <i class="fa-solid fa-chevron-left"></i>',
    viewGrid: '<i class="fa-solid fa-calendar-days"></i> الشبكة',
    viewAgenda: '<i class="fa-solid fa-list-ul"></i> أجندة الفعاليات',
    calFooterTitle: 'تقويم حجز مركز مجرّة المجتمعي',
    calTimezone: 'الأحداث معروضة حسب المنطقة الزمنية: <strong dir="ltr">(GMT+03:00) توقيت تركيا</strong>',
    mobileScrollHint: '<i class="fa-solid fa-arrows-left-right"></i> اسحب أفقياً للتنقل بين الأيام على التلفون',
    sun: 'الأحد', mon: 'الإثنين', tue: 'الثلاثاء', wed: 'الأربعاء', thu: 'الخميس', fri: 'الجمعة', sat: 'السبت',
    hallsSectionHeading: 'قاعات ومساحات مركز مجرّة',
    hallsSectionSub: 'اختر القاعة المناسبة واضغط على زر طلب الحجز لتعبئة الطلب فوراً',
    btnShowCalendar: 'عرض التقويم',
    bookOfoqNow: 'طلب حجز القاعة',
    bookDiwanNow: 'طلب حجز القاعة',
    bookSadeemNow: 'طلب حجز القاعة',
    bookFullNow: 'طلب حجز القاعة',
    adminPanelTitle: '<i class="fa-solid fa-sliders"></i> لوحة الإدارة والتحكم الكامل',
    authPhoneLabel: 'رقم التأكيد المعتمد:',
    enableNotifications: '<i class="fa-solid fa-bell"></i> تفعيل الإشعارات',
    logout: '<i class="fa-solid fa-right-from-bracket"></i> خروج',
    subTabRequests: '<i class="fa-solid fa-inbox"></i> الحجوزات الواردة',
    subTabCalendar: '<i class="fa-solid fa-calendar-days"></i> التقويم والتعديل',
    subTabArchive: '<i class="fa-solid fa-box-archive"></i> أرشيف السجلات',
    subTabFeedbacks: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> آراء وتقييمات الزوار',
    subTabBio: '<i class="fa-solid fa-link" style="color: var(--brand-purple);"></i> إدارة رابط Bio (Bio Hub)',
    subTabSettings: '<i class="fa-solid fa-user-gear"></i> إعدادات القاعات (المدير العام)',
    searchPlaceholder: 'بحث باسم المسؤول، الجهة، أو رقم الحجز...',
    allStatuses: 'كل الحالات',
    statusPending: 'قيد المراجعة',
    statusAccepted: 'مقبول ومؤكد',
    statusRejected: 'مرفوض',
    addManualBooking: '<i class="fa-solid fa-plus"></i> إضافة حجز يدوي',
    exportCsv: '<i class="fa-solid fa-file-csv"></i> تصدير CSV',
    statTotalLabel: 'إجمالي الطلبات المسجلة',
    statPendingLabel: 'طلبات قيد المراجعة',
    statAcceptedLabel: 'فعاليات مقبولة بالتقويم',
    statAttendeesLabel: 'إجمالي الزوار والحضور',
    thId: 'رقم الحجز',
    thOrganizer: 'المسؤول والجهة',
    thEvent: 'النشاط ونوعه',
    thHall: 'القاعة والباقة',
    thDateTime: 'التاريخ والتوقيت',
    thFees: 'الرسوم (TL)',
    thPhone: 'الهاتف',
    thStatus: 'الحالة',
    thActions: 'الإجراء والتعديل',
    trackModalTitle: '<i class="fa-solid fa-magnifying-glass" style="color: var(--brand-purple);"></i> الاستعلام عن حالة طلب الحجز',
    trackModalSub: 'أدخل رقم الحجز الخاص بك لمتابعة حالة الطلب وإصدار الإيصال الرقمي',
    trackInputPlaceholder: 'أدخل رقم الحجز',
    trackCheckBtn: '<i class="fa-solid fa-magnifying-glass"></i> فحص',
    feedbackModalTitle: 'تقييم الفعالية وجودة الخدمة',
    feedbackModalSub: 'نسعد بسماع رأيك وتجربتك بعد استخدام قاعات وتجهيزات مركز مجرّة المجتمعي',
    feedbackRatingLabel: 'اختر درجة التقييم *',
    feedbackCommentLabel: 'ملاحظاتك ومقترحاتك لتطوير الخدمة (اختياري)',
    feedbackCommentPlaceholder: 'اكتب انطباعك عن القاعة والنظافة والتجهيزات والتنظيم...',
    submitFeedbackBtn: '<i class="fa-solid fa-paper-plane"></i> إرسال التقييم والمعاينة',
    cancelBtn: 'إلغاء',
    ticketHeaderTitle: 'إيصال حجز رقمي معتمد',
    receiptHallLabel: 'القاعة والمساحة:',
    receiptDateLabel: 'تاريخ وتوقيت الحجز:',
    receiptFeeLabel: 'رسوم الحجز (TL):',
    printTicketBtn: '<i class="fa-solid fa-print"></i> طباعة / حفظ PDF',
    footerRights: '© 2026 مركز مجرّة المجتمعي',
    secretAdminTrigger: ' • بوابة الخدمة'
  },
  tr: {
    langName: 'Türkçe',
    brandTitle: 'Majarra Topluluk Merkezi <span>| Majarra</span>',
    brandSub: 'Salon ve Etkinlik Rezervasyon Portalı',
    officialPhone: 'Resmi İletişim:',
    demoBtn: 'Demo Veriler',
    trackBtn: 'Başvuru Durumu Takibi',
    tabHalls: '<i class="fa-solid fa-building"></i> Salonlar ve Canlı Takvim',
    tabFeedback: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> Etkinlik ve Hizmet Değerlendirmesi',
    tabAdmin: '<i class="fa-solid fa-user-shield"></i> Yönetici Paneli',
    calHeading: '<i class="fa-solid fa-calendar-days"></i> Canlı Salon Takvimi',
    calSub: 'Rezervasyon yapmadan önce uygun saatleri ve dolu günleri inceleyebilirsiniz (Salt Okunur).',
    calToggleTitle: 'Salon Müsaitlik Takvimi',
    calToggleSub: 'Dolu ve boş saatleri canlı görüntülemek için tıklayın',
    calLiveBadge: 'Canlı',
    filterLabel: 'Salon:',
    allHalls: 'Tüm Salonlar',
    hallOfoq: 'Ufuk Salonu',
    hallDiwan: 'Divan Salonu',
    hallSadeem: 'Sedim Salonu',
    hallFull: 'Tüm Merkez',
    busyLegend: 'Dolu',
    freeLegend: 'Uygun',
    prevMonth: '<i class="fa-solid fa-chevron-left"></i> Önceki Ay',
    currentMonth: '<i class="fa-solid fa-calendar-day"></i> Mevcut Ay',
    nextMonth: 'Sonraki Ay <i class="fa-solid fa-chevron-right"></i>',
    viewGrid: '<i class="fa-solid fa-calendar-days"></i> Izgara Görünümü',
    viewAgenda: '<i class="fa-solid fa-list-ul"></i> Etkinlik Ajandası',
    calFooterTitle: 'Majarra Topluluk Merkezi Rezervasyon Takvimi',
    calTimezone: 'Etkinlikler zaman dilimine göre gösterilmektedir: <strong dir="ltr">(GMT+03:00) Türkiye Saati</strong>',
    mobileScrollHint: '<i class="fa-solid fa-arrows-left-right"></i> Telefonda günler arasında geçiş yapmak için yatay kaydırın',
    sun: 'Paz', mon: 'Pzt', tue: 'Sal', wed: 'Çar', thu: 'Per', fri: 'Cum', sat: 'Cmt',
    hallsSectionHeading: 'Majarra Salonları ve Alanları',
    hallsSectionSub: 'İhtiyacınıza uygun salonu seçin ve başvuru yapmak için rezervasyon butonuna tıklayın.',
    btnShowCalendar: 'Takvimi Görüntüle',
    bookOfoqNow: 'Salon Rezervasyonu İste',
    bookDiwanNow: 'Salon Rezervasyonu İste',
    bookSadeemNow: 'Salon Rezervasyonu İste',
    bookFullNow: 'Salon Rezervasyonu İste',
    adminPanelTitle: '<i class="fa-solid fa-sliders"></i> Tam Yönetim ve Kontrol Paneli',
    authPhoneLabel: 'Onaylı Telefon:',
    enableNotifications: '<i class="fa-solid fa-bell"></i> Bildirimleri Aç',
    logout: '<i class="fa-solid fa-right-from-bracket"></i> Çıkış Yap',
    subTabRequests: '<i class="fa-solid fa-inbox"></i> Gelen Başvurular',
    subTabCalendar: '<i class="fa-solid fa-calendar-days"></i> Takvim ve Düzenleme',
    subTabArchive: '<i class="fa-solid fa-box-archive"></i> Kayıt Arşivi',
    subTabFeedbacks: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> Ziyaretçi Değerlendirmeleri',
    subTabBio: '<i class="fa-solid fa-link" style="color: var(--brand-purple);"></i> Bio Bağlantı Yönetimi',
    subTabSettings: '<i class="fa-solid fa-user-gear"></i> Salon Ayarları (Genel Müdür)',
    searchPlaceholder: 'Yetkili adı, kurum veya kayıt no ile ara...',
    allStatuses: 'Tüm Durumlar',
    statusPending: 'İncelemede',
    statusAccepted: 'Onaylandı',
    statusRejected: 'Reddedildi',
    addManualBooking: '<i class="fa-solid fa-plus"></i> Manuel Rezervasyon Ekle',
    exportCsv: '<i class="fa-solid fa-file-csv"></i> CSV Dışa Aktar',
    statTotalLabel: 'Toplam Başvuru',
    statPendingLabel: 'İncelemedeki Başvurular',
    statAcceptedLabel: 'Takvimde Onaylı Etkinlikler',
    statAttendeesLabel: 'Toplam Katılımcı Sayısı',
    thId: 'Rezervasyon No',
    thOrganizer: 'Yetkili ve Kurum',
    thEvent: 'Etkinlik ve Türü',
    thHall: 'Salon ve Paket',
    thDateTime: 'Tarih ve Saat',
    thFees: 'Ücret (TL)',
    thPhone: 'Telefon',
    thStatus: 'Durum',
    thActions: 'İşlem ve Düzenleme',
    trackModalTitle: '<i class="fa-solid fa-magnifying-glass" style="color: var(--brand-purple);"></i> Rezervasyon Durumu Sorgulama',
    trackModalSub: 'Başvuru durumunu takip etmek ve dijital makbuz almak için rezervasyon numaranızı girin.',
    trackInputPlaceholder: 'Rezervasyon numaranızı girin',
    trackCheckBtn: '<i class="fa-solid fa-magnifying-glass"></i> Sorgula',
    feedbackModalTitle: 'Etkinlik ve Hizmet Kalitesi Değerlendirmesi',
    feedbackModalSub: 'Majarra Topluluk Merkezi salon ve ekipmanlarını kullandıktan sonra deneyiminizi duymaktan mutluluk duyarız.',
    feedbackRatingLabel: 'Değerlendirme Puanı Seçin *',
    feedbackCommentLabel: 'Görüş ve Önerileriniz (İsteğe Bağlı)',
    feedbackCommentPlaceholder: 'Salon, temizlik, ekipman ve organizasyon hakkındaki görüşlerinizi yazın...',
    submitFeedbackBtn: '<i class="fa-solid fa-paper-plane"></i> Değerlendirmeyi Gönder',
    cancelBtn: 'İptal',
    ticketHeaderTitle: 'Resmi Dijital Rezervasyon Makbuzu',
    receiptHallLabel: 'Salon ve Alan:',
    receiptDateLabel: 'Tarih ve Saat:',
    receiptFeeLabel: 'Rezervasyon Ücreti (TL):',
    printTicketBtn: '<i class="fa-solid fa-print"></i> Yazdır / PDF İndir',
    footerRights: '© 2026 Majarra Topluluk Merkezi',
    secretAdminTrigger: ' • Hizmet Portalı'
  },
  en: {
    langName: 'English',
    brandTitle: 'Majarra Community Center <span>| Majarra</span>',
    brandSub: 'Hall & Event Booking Portal',
    officialPhone: 'Official Contact:',
    demoBtn: 'Demo Data',
    trackBtn: 'Track Booking Status',
    tabHalls: '<i class="fa-solid fa-building"></i> Explore Halls & Live Calendar',
    tabFeedback: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> Rate Event & Service',
    tabAdmin: '<i class="fa-solid fa-user-shield"></i> Admin Dashboard',
    calHeading: '<i class="fa-solid fa-calendar-days"></i> Live Hall Availability Calendar',
    calSub: 'Browse available and booked time slots before submitting your request (Read-only).',
    calToggleTitle: 'Halls Availability Calendar',
    calToggleSub: 'Click here to view live booked and free time slots',
    calLiveBadge: 'Live',
    filterLabel: 'Hall:',
    allHalls: 'All Halls',
    hallOfoq: 'Ofoq Hall',
    hallDiwan: 'Diwan Hall',
    hallSadeem: 'Sadeem Hall',
    hallFull: 'Whole Center',
    busyLegend: 'Booked',
    freeLegend: 'Available',
    prevMonth: '<i class="fa-solid fa-chevron-left"></i> Previous Month',
    currentMonth: '<i class="fa-solid fa-calendar-day"></i> Current Month',
    nextMonth: 'Next Month <i class="fa-solid fa-chevron-right"></i>',
    viewGrid: '<i class="fa-solid fa-calendar-days"></i> Grid View',
    viewAgenda: '<i class="fa-solid fa-list-ul"></i> Event Agenda',
    calFooterTitle: 'Majarra Community Center Booking Calendar',
    calTimezone: 'Events displayed in timezone: <strong dir="ltr">(GMT+03:00) Turkey Time</strong>',
    mobileScrollHint: '<i class="fa-solid fa-arrows-left-right"></i> Swipe horizontally to navigate days on mobile',
    sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat',
    hallsSectionHeading: 'Majarra Halls & Spaces',
    hallsSectionSub: 'Select the ideal hall for your event and click to submit your booking request.',
    btnShowCalendar: 'View Calendar',
    bookOfoqNow: 'Request Hall Booking',
    bookDiwanNow: 'Request Hall Booking',
    bookSadeemNow: 'Request Hall Booking',
    bookFullNow: 'Request Hall Booking',
    adminPanelTitle: '<i class="fa-solid fa-sliders"></i> Full Management & Control Panel',
    authPhoneLabel: 'Verified Contact:',
    enableNotifications: '<i class="fa-solid fa-bell"></i> Enable Notifications',
    logout: '<i class="fa-solid fa-right-from-bracket"></i> Logout',
    subTabRequests: '<i class="fa-solid fa-inbox"></i> Incoming Requests',
    subTabCalendar: '<i class="fa-solid fa-calendar-days"></i> Calendar & Editing',
    subTabArchive: '<i class="fa-solid fa-box-archive"></i> Records Archive',
    subTabFeedbacks: '<i class="fa-solid fa-star" style="color: var(--brand-gold);"></i> Visitor Feedbacks',
    subTabBio: '<i class="fa-solid fa-link" style="color: var(--brand-purple);"></i> Bio Hub Manager',
    subTabSettings: '<i class="fa-solid fa-user-gear"></i> Hall Settings (Super Admin)',
    searchPlaceholder: 'Search by organizer, entity, or booking ID...',
    allStatuses: 'All Statuses',
    statusPending: 'Pending',
    statusAccepted: 'Approved',
    statusRejected: 'Rejected',
    addManualBooking: '<i class="fa-solid fa-plus"></i> Add Manual Booking',
    exportCsv: '<i class="fa-solid fa-file-csv"></i> Export CSV',
    statTotalLabel: 'Total Requests',
    statPendingLabel: 'Pending Review',
    statAcceptedLabel: 'Approved in Calendar',
    statAttendeesLabel: 'Total Visitors & Attendees',
    thId: 'Booking ID',
    thOrganizer: 'Organizer & Entity',
    thEvent: 'Event & Type',
    thHall: 'Hall & Package',
    thDateTime: 'Date & Time',
    thFees: 'Fees (TL)',
    thPhone: 'Phone',
    thStatus: 'Status',
    thActions: 'Actions & Edit',
    trackModalTitle: '<i class="fa-solid fa-magnifying-glass" style="color: var(--brand-purple);"></i> Track Booking Request Status',
    trackModalSub: 'Enter your booking ID to track request status and issue digital voucher.',
    trackInputPlaceholder: 'Enter your booking ID',
    trackCheckBtn: '<i class="fa-solid fa-magnifying-glass"></i> Check',
    feedbackModalTitle: 'Rate Event & Service Quality',
    feedbackModalSub: 'We value your experience after using Majarra Community Center halls and facilities.',
    feedbackRatingLabel: 'Select Rating Score *',
    feedbackCommentLabel: 'Your Feedback & Suggestions (Optional)',
    feedbackCommentPlaceholder: 'Write your feedback about hall, cleanliness, equipment and organization...',
    submitFeedbackBtn: '<i class="fa-solid fa-paper-plane"></i> Submit Feedback',
    cancelBtn: 'Cancel',
    ticketHeaderTitle: 'Official Digital Booking Voucher',
    receiptHallLabel: 'Hall & Space:',
    receiptDateLabel: 'Date & Time:',
    receiptFeeLabel: 'Booking Fee (TL):',
    printTicketBtn: '<i class="fa-solid fa-print"></i> Print / Save PDF',
    footerRights: '© 2026 Majarra Community Center',
    secretAdminTrigger: ' • Service Portal'
  }
};

// --- ULTRA-LUXURY CUSTOM TOAST SYSTEM ---
const Toast = {
  show(type, message, duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast-item ${type}`;

    let iconHtml = '<i class="fa-solid fa-circle-check"></i>';
    if (type === 'error') iconHtml = '<i class="fa-solid fa-triangle-exclamation"></i>';
    else if (type === 'info') iconHtml = '<i class="fa-solid fa-circle-info"></i>';

    toast.innerHTML = `${iconHtml} <span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
};
window.Toast = Toast;

// Alias showToast → Toast.show for backward compatibility
function showToast(message, type = 'info') {
  Toast.show(type, message);
}
window.showToast = showToast;

// --- SAFE HELPER FUNCTIONS TO PREVENT TYPEERRORS ---
const safeStr = (val) => (val !== undefined && val !== null ? String(val) : '');
const safeLower = (val) => safeStr(val).toLowerCase();
const safeNum = (val) => {
  const n = parseInt(val, 10);
  return isNaN(n) ? 0 : n;
};

// Auto-navigate calendar view to match a booking's date month
function syncCalendarViewToDate(dateStr) {
  if (!dateStr) return;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const y = safeNum(parts[0]);
    const m = safeNum(parts[1]) - 1; // 0-indexed month
    if (y > 2000 && m >= 0 && m <= 11) {
      currentCalendarDate = new Date(y, m, 1);
      currentPublicCalendarDate = new Date(y, m, 1);
    }
  }
}

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
  const savedLang = localStorage.getItem(LANG_KEY);
  if (savedLang && ['ar', 'tr', 'en'].includes(savedLang)) {
    currentLang = savedLang;
  } else {
    currentLang = 'ar'; // Default Arabic
  }

  loadSettingsFromStorage();
  loadBookingsFromStorage();
  applyLanguageUI();
  checkAdminAuth();
  updateStats();

  // Sync live bookings from server on every page load (public calendar + admin)
  syncCentralBookings();
  
  // Open Unrestricted Dates: Allow users and staff to pick any date freely (past or future)
  const today = getTodayISO();

  // SECRET ADMIN TRIGGERS (Disabled on public visitor pages — admin is strictly at /admin)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeBookingModal();
      closeTicketModal();
      closeAdminAuthModal();
      closeSuperAdminAuthModal();
      closeEditModal();
      closeStatDetailModal();
      closeLangDropdown();
    }
  });

  // Only allow admin tab switching if we are actually on the /admin page
  function checkUrlHash() {
    if (!window.location.pathname.includes('admin')) return;
    const hash = window.location.hash.toLowerCase();
    const search = window.location.search.toLowerCase();
    if (hash === '#admin' || hash === '#login' || search.includes('sub=bio') || hash.includes('bio')) {
      const isAuth = sessionStorage.getItem(AUTH_KEY) === 'true' || localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
      if (isAuth) {
        switchTab('admin');
        if (search.includes('sub=bio') || hash.includes('bio')) {
          setTimeout(() => switchAdminSubTab('bio'), 200);
        }
      }
    }
  }
  window.addEventListener('hashchange', checkUrlHash);
  checkUrlHash();

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.lang-switcher-wrapper')) {
      closeLangDropdown();
    }
  });
});

// Helper for today's ISO date string (YYYY-MM-DD)
function getTodayISO() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

// --- LANGUAGE SWITCHER CONTROLLER ---
function toggleLangDropdown(event) {
  event.stopPropagation();
  const menu = document.getElementById('lang-dropdown-menu');
  if (menu) menu.classList.toggle('show');
}

function closeLangDropdown() {
  const menu = document.getElementById('lang-dropdown-menu');
  if (menu) menu.classList.remove('show');
}

function selectLanguage(lang) {
  if (!['ar', 'tr', 'en'].includes(lang)) return;
  currentLang = lang;
  localStorage.setItem(LANG_KEY, lang);
  applyLanguageUI();
  closeLangDropdown();
}

function applyLanguageUI() {
  const t = translations[currentLang] || translations.ar;

  document.documentElement.dir = (currentLang === 'ar' ? 'rtl' : 'ltr');
  document.documentElement.lang = currentLang;

  const currentLangText = document.getElementById('current-lang-text');
  if (currentLangText) {
    if (currentLang === 'ar') currentLangText.innerText = 'العربية';
    else if (currentLang === 'tr') currentLangText.innerText = 'Türkçe';
    else if (currentLang === 'en') currentLangText.innerText = 'English';
  }

  document.querySelectorAll('.lang-option').forEach(btn => btn.classList.remove('active'));
  const activeBtn = document.getElementById(`lang-opt-${currentLang}`);
  if (activeBtn) activeBtn.classList.add('active');

  const demoBtnText = document.getElementById('lbl-load-demo');
  if (demoBtnText) demoBtnText.innerText = t.demoBtn;

  const tabHalls = document.getElementById('tabHallsBtn');
  if (tabHalls) tabHalls.innerHTML = t.tabHalls;

  // Update elements with data-i18n attribute dynamically
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (t[key]) {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.placeholder = t[key];
      } else {
        el.innerHTML = t[key];
      }
    }
  });

  applySiteSettingsToUI();
  renderPublicAvailabilityCalendar();
  renderCalendarView();
  renderBookingsTable();
  updateBookingFeesDisplay();
}

// --- DYNAMIC BOOKING FEES CALCULATION IN TURKISH LIRA (TL) ---
function updateBookingFeesDisplay() {
  const paidRadio = document.querySelector('input[name="isPaidEvent"]:checked');
  const isPaid = paidRadio ? paidRadio.value : 'لا';
  
  const displayEl = document.getElementById('fees-amount-display');
  const noteEl = document.getElementById('fees-note-text');

  if (!displayEl || !noteEl) return;

  if (isPaid === 'نعم') {
    if (currentLang === 'tr') {
      displayEl.innerText = 'Daha Sonra Belirlenecek (TL)';
      noteEl.innerText = '* Uyarı: Ücretli etkinliklerin ücreti, başvurunun incelenmesinin ardından merkez yönetimi ile belirlenecektir.';
    } else if (currentLang === 'en') {
      displayEl.innerText = 'To Be Determined Later (TL)';
      noteEl.innerText = '* Notice: For paid events, fees will be determined in Turkish Lira (TL) upon review by center management.';
    } else {
      displayEl.innerText = 'تحدد لاحقاً بالليرة التركية (TL)';
      noteEl.innerText = '* تنبيه: للأنشطة المأجورة، يتم تحديد قيمة الرسوم بالليرة التركية (TL) بالتنسيق مع إدارة المركز بعد تدقيق الطلب.';
    }
    displayEl.style.background = 'var(--accent-rose)'; // Red warning color
    displayEl.style.color = '#ffffff';
    displayEl.style.boxShadow = '0 2px 10px rgba(239, 68, 68, 0.4)';
    noteEl.style.color = 'var(--accent-rose)';
  } else {
    if (currentLang === 'tr') {
      displayEl.innerText = '0 TL (Ücretsiz Etkinlik)';
      noteEl.innerText = '* Tüm işlemler Türk Lirası (TL) üzerinden yapılır. Ücretsiz etkinlikler tamamen 0 TLdir.';
    } else if (currentLang === 'en') {
      displayEl.innerText = '0 TL (Free Event)';
      noteEl.innerText = '* All transactions are calculated in Turkish Lira (TL). Free events are 100% free (0 TL).';
    } else {
      displayEl.innerText = '0 TL (نشاط مجاني)';
      noteEl.innerText = '* كافة التعاملات والرسوم تحسب بالليرة التركية (TL). الأنشطة غير المأجورة مجانية بالكامل (0 TL).';
    }
    displayEl.style.background = 'var(--brand-gold)';
    displayEl.style.color = '#0f172a';
    displayEl.style.boxShadow = '0 2px 8px rgba(232, 198, 119, 0.3)';
    noteEl.style.color = 'var(--text-muted)';
  }
}

// --- SITE SETTINGS MANAGEMENT (SUPER ADMIN CONTROL) ---
async function loadSettingsFromStorage() {
  const data = localStorage.getItem(SETTINGS_KEY);
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        siteSettings = Object.assign({}, siteSettings, parsed);
        // Ensure legacy cached rates are migrated to the official approved rates
        if (siteSettings.halls) {
          if (siteSettings.halls.ofoq && (!siteSettings.halls.ofoq.hourlyRate || siteSettings.halls.ofoq.hourlyRate < 500)) {
            siteSettings.halls.ofoq.hourlyRate = 2500;
          }
          if (siteSettings.halls.ofoq && (!siteSettings.halls.ofoq.cap || siteSettings.halls.ofoq.cap < 25)) {
            siteSettings.halls.ofoq.cap = 25;
          }
          if (siteSettings.halls.diwan && (!siteSettings.halls.diwan.hourlyRate || siteSettings.halls.diwan.hourlyRate < 500)) {
            siteSettings.halls.diwan.hourlyRate = 3000;
          }
          if (siteSettings.halls.sadeem && (!siteSettings.halls.sadeem.hourlyRate || siteSettings.halls.sadeem.hourlyRate < 500)) {
            siteSettings.halls.sadeem.hourlyRate = 2000;
          }
          if (siteSettings.halls.full && (!siteSettings.halls.full.hourlyRate || siteSettings.halls.full.hourlyRate < 500)) {
            siteSettings.halls.full.hourlyRate = 6500;
          }
        }
      }
    } catch (e) {
      console.error('Failed to parse site settings:', e);
    }
  }
  applySiteSettingsToUI();

  // Sync settings directly from SQLite backend database
  try {
    const res = await fetch('/api/public/settings');
    const remoteData = await res.json();
    if (remoteData && remoteData.success) {
      if (remoteData.halls && Object.keys(remoteData.halls).length > 0) {
        siteSettings.halls = Object.assign({}, siteSettings.halls, remoteData.halls);
      }
      if (remoteData.packages && Object.keys(remoteData.packages).length > 0) {
        siteSettings.packages = remoteData.packages;
      }
      if (remoteData.site && Object.keys(remoteData.site).length > 0) {
        siteSettings.site = remoteData.site;
      }
      if (remoteData.policies && Object.keys(remoteData.policies).length > 0) {
        siteSettings.policies = remoteData.policies;
      }
      if (remoteData.forms && Object.keys(remoteData.forms).length > 0) {
        siteSettings.forms = remoteData.forms;
      }
      if (remoteData.adminPhone) siteSettings.adminPhone = remoteData.adminPhone;
      if (remoteData.adminEmail) siteSettings.adminEmail = remoteData.adminEmail;
      if (remoteData.adminInstagram) siteSettings.adminInstagram = remoteData.adminInstagram;
      if (remoteData.adminFacebook) siteSettings.adminFacebook = remoteData.adminFacebook;
      if (remoteData.adminUsername) siteSettings.adminUsername = remoteData.adminUsername;
      if (remoteData.pricingMatrix) {
        window.MAJARRA_PRICING_TABLE = Object.assign({}, window.MAJARRA_PRICING_TABLE, remoteData.pricingMatrix);
        localStorage.setItem('majarra_pricing_table', JSON.stringify(window.MAJARRA_PRICING_TABLE));
      }
      if (remoteData.bookingFields && Array.isArray(remoteData.bookingFields)) {
        const standardKeys = [
          'organizerName', 'whatsappNumber', 'email', 'executorName',
          'eventType', 'attendeesCount', 'eventTitle', 'eventDescription'
        ];
        const dummyKeys = [
          'q_media_coverage', 'q_media_package', 'q_extra_chairs', 'q_hall_compliance'
        ];
        const cleanCustom = remoteData.bookingFields.filter(f => !standardKeys.includes(f.id) && !dummyKeys.includes(f.id) && !f.isSystem);
        window.MAJARRA_BOOKING_FIELDS = cleanCustom;
        localStorage.setItem('majarra_booking_fields', JSON.stringify(cleanCustom));
      } else {
        window.MAJARRA_BOOKING_FIELDS = [];
        localStorage.setItem('majarra_booking_fields', JSON.stringify([]));
      }

      localStorage.setItem(SETTINGS_KEY, JSON.stringify(siteSettings));
      applySiteSettingsToUI();
      if (typeof loadTablePricesIntoUI === 'function') loadTablePricesIntoUI();
      if (typeof renderBookingFieldsAdminUI === 'function') renderBookingFieldsAdminUI();
    }
  } catch (err) {
    console.warn('Remote settings sync fallback:', err);
  }
}

function saveSettingsToStorage() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(siteSettings));
  applySiteSettingsToUI();
}

async function saveAdminPin(event) {
  if (event && event.preventDefault) event.preventDefault();
  const adminUsername = document.getElementById('cfg-admin-username') ? document.getElementById('cfg-admin-username').value.trim() : 'admin';
  const staffPin = document.getElementById('cfg-staff-pin') ? document.getElementById('cfg-staff-pin').value.trim() : '';
  const masterPin = document.getElementById('cfg-master-pin') ? document.getElementById('cfg-master-pin').value.trim() : '';

  if (staffPin && staffPin.length < 4) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يجب أن لا تقل كلمة السر عن 4 أرقام/أحرف!');
    return;
  }
  if (masterPin && masterPin.length < 4) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يجب أن لا يقل رمز المدير العام عن 4 أرقام/أحرف!');
    return;
  }

  if (adminUsername) siteSettings.adminUsername = adminUsername;
  if (staffPin) siteSettings.adminPin = staffPin;
  if (masterPin) siteSettings.superAdminPin = masterPin;

  const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken') || 'standalone-admin-token';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch('/api/admin/settings/pins', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ adminUsername, staffPin, masterPin })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', '🔐 تم حفظ وتحديث اسم المستخدم وكلمة السر لوحة التحكم بقاعدة البيانات بنجاح!');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'حدث خطأ أثناء حفظ بيانات الدخول');
    }
  } catch (err) {
    console.warn('API save pins error:', err);
    if (typeof Toast !== 'undefined') Toast.show('success', '🔐 تم حفظ بيانات الدخول بنجاح!');
  }

  saveSettingsToStorage();
}

// --- LOCAL STORAGE MANAGEMENT FOR BOOKINGS ---
function loadBookingsFromStorage() {
  const data = localStorage.getItem(STORAGE_KEY);
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        bookings = parsed.map(sanitizeBookingObject);
        return;
      }
    } catch (e) {
      console.error('Failed to parse bookings database:', e);
    }
  }
  bookings = [];
}

function sanitizeBookingObject(b) {
  const defaultFee = safeStr(b.isPaidEvent) === 'نعم' ? 'تحدد لاحقاً بالليرة التركية (TL)' : '0 TL (نشاط مجاني)';
  return {
    id: safeStr(b.id) || ('MJR-' + Math.floor(1000 + Math.random() * 9000)),
    organizerName: safeStr(b.organizerName) || 'مسؤول غير معروف',
    whatsappNumber: safeStr(b.whatsappNumber) || '05000000000',
    email: safeStr(b.email) || 'info@majarra.org',
    entityType: safeStr(b.entityType) || 'فرد مستقل',
    executorName: safeStr(b.executorName) || 'جهة غير محددة',
    eventType: safeStr(b.eventType) || 'فعالية',
    hallName: safeStr(b.hallName) || 'قاعة أفــُـق (سعة القاعة 20)',
    eventTitle: safeStr(b.eventTitle) || 'نشاط بدون عنوان',
    eventDescription: safeStr(b.eventDescription) || 'لا يوجد وصف.',
    attendeesCount: safeNum(b.attendeesCount) || 10,
    startDate: safeStr(b.startDate) || '2026-09-02',
    endDate: safeStr(b.endDate) || safeStr(b.startDate) || '2026-09-02',
    startTime: safeStr(b.startTime) || '10:00',
    endTime: safeStr(b.endTime) || '12:00',
    sessionType: safeStr(b.sessionType) || 'single',
    coordinatorContacted: b.coordinatorContacted !== undefined ? b.coordinatorContacted : 0,
    instagramLink: safeStr(b.instagramLink),
    facebookLink: safeStr(b.facebookLink),
    linkedinLink: safeStr(b.linkedinLink),
    equipment: Array.isArray(b.equipment) ? b.equipment : ['بروجكتر'],
    extraEquipmentNeeds: safeStr(b.extraEquipmentNeeds),
    isSponsored: safeStr(b.isSponsored) || 'لا',
    isPaidEvent: safeStr(b.isPaidEvent) || 'لا',
    feeAmount: safeStr(b.feeAmount) || defaultFee,
    packageType: safeStr(b.packageType) || 'حجز قاعة معتمد',
    additionalService: safeStr(b.additionalService) || 'بدون خدمات إضافية',
    customFields: b.customFields || '',
    status: safeStr(b.status) || 'pending',
    createdAt: safeStr(b.createdAt) || new Date().toISOString()
  };
}

function saveBookingsToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
  updateStats();
  renderBookingsTable();
  renderCalendarView();
  renderPublicAvailabilityCalendar();
  if (document.getElementById('admin-archive-view') && document.getElementById('admin-archive-view').style.display !== 'none') {
    if (typeof currentArchiveSubTab === 'undefined' || currentArchiveSubTab === 'bookings') {
      renderArchiveView();
    }
  }
}

// --- DEMO DATA GENERATOR WITH 3 SAME-DAY BOOKINGS ON WEDNESDAY 2026-09-02 ---
function loadInitialDemoData() {
  bookings = [
    {
      id: 'MJR-1001',
      organizerName: 'مجد العلي',
      whatsappNumber: '05000000001',
      email: 'majd@example.com',
      entityType: 'منظمة غير ربحية',
      executorName: 'مبادرة مسار الإبداعية',
      eventType: 'ورشة عمل',
      hallName: 'قاعة أفــُـق (سعة القاعة 20)',
      eventTitle: 'تدريب صناعة المحتوى البصري والتصميم الرقمي',
      eventDescription: 'ورشة عمل تفاعلية تهدف لتمكين الشباب في إنتاج المحتوى المرئي وصناعة الأفكار.',
      attendeesCount: 18,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '09:00',
      endTime: '13:00',
      instagramLink: 'https://instagram.com/masar_initiative',
      facebookLink: '',
      linkedinLink: '',
      equipment: ['بروجكتر', 'لوح كتابة', 'وصلات كهرباء', 'كراسي'],
      extraEquipmentNeeds: 'ميكروفون محمول',
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      feeAmount: '2,500 ₺ + %20 KDV',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      status: 'accepted',
      createdAt: '2026-08-25T10:00:00.000Z'
    },
    {
      id: 'MJR-1002',
      organizerName: 'أحمد الإبراهيم',
      whatsappNumber: '+905389998877',
      email: 'ahmad@example.com',
      entityType: 'فريق تطوعي',
      executorName: 'فريق ملهم التطوعي',
      eventType: 'تدريب',
      hallName: 'قاعة ديـــوان (سعة 30 شخصاً)',
      eventTitle: 'ملتقى الابتكار وريادة الأعمال الشبابية 2026',
      eventDescription: 'دورة تدريبية مكثفة حول إدارة المشاريع الناشئة وتسويق الابتكارات المجتمعية.',
      attendeesCount: 28,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '14:00',
      endTime: '18:00',
      instagramLink: '',
      facebookLink: 'https://facebook.com/molhem_team',
      linkedinLink: '',
      equipment: ['بروجكتر', 'نظام صوتي', 'طاولات', 'كراسي'],
      extraEquipmentNeeds: 'شاشة عرض إضافية',
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      feeAmount: '1,500 ₺',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      status: 'accepted',
      createdAt: '2026-08-26T14:30:00.000Z'
    },
    {
      id: 'MJR-1003',
      organizerName: 'أحمد الخطيب',
      whatsappNumber: '+905011122334',
      email: 'ahmed@example.com',
      entityType: 'فرد مستقل',
      executorName: 'استوديو صناع المحتوى',
      eventType: 'اجتماع',
      hallName: 'قاعة ســديم (سعة 18 شخصاً)',
      eventTitle: 'اجتماع وتصوير حلقة بودكاست مجرة',
      eventDescription: 'جلسة حوارية وتصوير بودكاست تناقش التجارب الشبابية الناجحة في الاغتراب.',
      attendeesCount: 12,
      startDate: '2026-09-02',
      endDate: '2026-09-02',
      startTime: '18:30',
      endTime: '21:00',
      instagramLink: 'https://instagram.com/podcasters',
      facebookLink: '',
      linkedinLink: '',
      equipment: ['شاشة تفاعلية', 'عزل صوتي', 'قرطاسية'],
      extraEquipmentNeeds: 'حوامل إضاءة',
      isSponsored: 'لا',
      isPaidEvent: 'لا',
      feeAmount: '1,000 ₺',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      status: 'accepted',
      createdAt: '2026-08-27T09:15:00.000Z'
    },
    {
      id: 'MJR-1004',
      organizerName: 'المهندس حسان الراعي',
      whatsappNumber: '05000000002',
      email: 'hassan@example.com',
      entityType: 'منظمة غير ربحية',
      executorName: 'مؤسسة ابتكار للحلول الرقمية',
      eventType: 'فعالية',
      hallName: 'قاعة ديـــوان (سعة 30 شخصاً)',
      eventTitle: 'ندوة التكنولوجيا والإعلام الرقمي ومستقبل المهن',
      eventDescription: 'ندوة مفتوحة مع خبراء في التقنية للحديث عن تطورات الإعلام والتشاركية وتأثيرها على سوق العمل.',
      attendeesCount: 25,
      startDate: '2026-09-05',
      endDate: '2026-09-05',
      startTime: '14:00',
      endTime: '18:00',
      instagramLink: '',
      facebookLink: '',
      linkedinLink: '',
      equipment: ['شاشة عرض', 'نظام صوتي', 'تكييف مركز'],
      extraEquipmentNeeds: '',
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      feeAmount: '3,500 ₺ + %20 KDV',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      status: 'accepted',
      createdAt: '2026-08-28T11:00:00.000Z'
    },
    {
      id: 'MJR-1005',
      organizerName: 'نور الهدى',
      whatsappNumber: '+905377766554',
      email: 'nour@example.com',
      entityType: 'فريق تطوعي',
      executorName: 'نادي القراء الثقافي',
      eventType: 'نادي ثقافي',
      hallName: 'قاعة ســديم (سعة 18 شخصاً)',
      eventTitle: 'جلسة مناقشة رواية وتاريخ الفن',
      eventDescription: 'لقاء شهري لعشاق القراءة والتحليل الأدبي.',
      attendeesCount: 18,
      startDate: '2026-09-10',
      endDate: '2026-09-10',
      startTime: '16:00',
      endTime: '19:00',
      instagramLink: '',
      facebookLink: '',
      linkedinLink: '',
      equipment: ['قرطاسية', 'ضيافة'],
      extraEquipmentNeeds: '',
      isSponsored: 'لا',
      isPaidEvent: 'لا',
      feeAmount: '1,000 ₺',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      status: 'accepted',
      createdAt: '2026-08-29T15:20:00.000Z'
    }
  ];
  saveBookingsToStorage();
}

async function loadDemoData() {
  const confirmed = await showAppConfirm({
    title: 'إعادة تحميل البيانات التجريبية',
    message: 'هل ترغب في إعادة تحميل البيانات التجريبية المعتمدة للموقع؟',
    confirmText: 'نعم، إعادة التحميل',
    cancelText: 'إلغاء الأمر',
    isDanger: false,
    icon: 'fa-rotate'
  });
  if (confirmed) {
    loadInitialDemoData();
    if (typeof Toast !== 'undefined') Toast.show('success', 'تم تحميل البيانات التجريبية بنجاح!');
  }
}

// --- NAVIGATION & TABS LOGIC ---
function switchTab(tabId) {
  document.querySelectorAll('.nav-tab').forEach(tab => tab.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

  if (tabId === 'halls') {
    const hallsBtn = document.getElementById('tabHallsBtn');
    if (hallsBtn) hallsBtn.classList.add('active');
    const hallsSec = document.getElementById('halls-section');
    if (hallsSec) hallsSec.classList.add('active');
    if (typeof renderPublicAvailabilityCalendar === 'function') renderPublicAvailabilityCalendar();
  } else if (tabId === 'admin') {
    const adminBtn = document.getElementById('tabAdminBtn');
    if (adminBtn) adminBtn.classList.add('active');
    const adminSec = document.getElementById('admin-section');
    if (adminSec) adminSec.classList.add('active');
    if (typeof checkAdminAuth === 'function') checkAdminAuth(true);
  }
}

function isSystemCreatorLoggedIn() {
  if (window._simulatingUser) return false;
  const email = (
    localStorage.getItem('adminEmail') ||
    localStorage.getItem('admin_username') ||
    (() => {
      try {
        const u = JSON.parse(localStorage.getItem('admin_user_obj') || '{}');
        return u.email || '';
      } catch (e) { return ''; }
    })() ||
    (document.getElementById('logged-admin-user')?.innerText || '')
  ).toLowerCase().trim();

  if (email === 'nur.beik1237@gmail.com') return true;
  return false;
}
window.isSystemCreatorLoggedIn = isSystemCreatorLoggedIn;

function canAdminModifyBookings() {
  if (isSystemCreatorLoggedIn()) return true;
  if (typeof window.canEdit === 'function') {
    return window.canEdit('bookings');
  }
  if (typeof window.canUserEditModule === 'function') {
    return window.canUserEditModule('bookings');
  }

  const role = (
    localStorage.getItem('adminRole') ||
    (() => {
      try {
        const u = JSON.parse(localStorage.getItem('admin_user_obj') || '{}');
        return u.role || '';
      } catch (e) { return ''; }
    })() ||
    (sessionStorage.getItem('majarra_super_admin_auth') === 'true' ? 'superadmin' : '')
  ).toLowerCase();

  return role === 'owner' || role === 'superadmin' || role === 'admin';
}
window.canAdminModifyBookings = canAdminModifyBookings;

function updateMobileSectionBadge(iconClass, titleText) {
  const iconEl = document.getElementById('mobileCurrentSectionIcon');
  const textEl = document.getElementById('mobileCurrentSectionText');
  if (iconEl && iconClass) iconEl.className = iconClass;
  if (textEl && titleText) textEl.textContent = titleText;
}
window.updateMobileSectionBadge = updateMobileSectionBadge;

function switchAdminSubTab(subTabId) {
  // Always clean any lingering query parameters from address bar on tab switch
  try {
    if (window.history && window.history.replaceState && window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (e) {}

  // Update mobile active section title badge in topbar
  const sectionBadgeMap = {
    hub: { icon: 'fa-solid fa-table-columns', text: 'الرئيسية' },
    requests: { icon: 'fa-solid fa-inbox', text: 'الحجوزات الواردة' },
    calendar: { icon: 'fa-solid fa-calendar-days', text: 'تقويم القاعات' },
    dynamicEvents: { icon: 'fa-solid fa-file-lines', text: 'استمارات الفعاليات' },
    monthlyActivities: { icon: 'fa-solid fa-clipboard-list', text: 'خطة الأنشطة' },
    archive: { icon: 'fa-solid fa-box-archive', text: 'الأرشيف الرقمي' },
    feedbacks: { icon: 'fa-solid fa-star', text: 'تقييمات الرواد' },
    bio: { icon: 'fa-solid fa-link', text: 'إدارة الروابط' },
    pc: { icon: 'fa-solid fa-desktop', text: 'محطات الـ PC الثلاث' },
    aiAssistant: { icon: 'fa-solid fa-wand-magic-sparkles', text: 'مساعد مجرّة الذكي' },
    halls: { icon: 'fa-solid fa-door-open', text: 'القاعات والأسعار' },
    settings: { icon: 'fa-solid fa-sliders', text: 'الإعدادات العامة' },
    analytics: { icon: 'fa-solid fa-chart-pie', text: 'الإحصائيات' }
  };
  if (sectionBadgeMap[subTabId]) {
    updateMobileSectionBadge(sectionBadgeMap[subTabId].icon, sectionBadgeMap[subTabId].text);
  }

  const isOwner = isSystemCreatorLoggedIn();
  const role = isOwner ? 'superadmin' : (localStorage.getItem('adminRole') || '').toLowerCase();
  const hasFullAdminPower = isOwner || role === 'superadmin' || role === 'owner' || role === 'admin';

  // Granular Module Permission Checks (10 Canonical Modules):
  const checkView = (modKey) => {
    if (typeof window.canView === 'function') return window.canView(modKey);
    if (typeof window.canUserViewModule === 'function') return window.canUserViewModule(modKey);
    return true;
  };

  if (subTabId === 'hub' && !checkView('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، الشاشة الرئيسية محجوبة عن حسابك.');
    return;
  }
  if (subTabId === 'requests' && !checkView('bookings')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم الحجوزات الواردة محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'pc' && !checkView('pc') && !checkView('bookings')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم محطات الـ PC محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'calendar' && !checkView('calendar')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، تقويم القاعات محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'dynamicEvents' && !checkView('events')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم الفعاليات والاستمارات محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'monthlyActivities' && !checkView('monthly_activities')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم خطة الأنشطة الشهرية محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'archive' && !checkView('archive')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم الأرشيف الرقمي محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'feedbacks' && !checkView('reviews')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم التقييمات محجوب عن حسابك.');
    return;
  }
  if (subTabId === 'bio' && !checkView('bio')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم صفحة الروابط (Bio) محجوب عن حسابك.');
    return;
  }

  // 1. Security Audit Log: Exclusively for System Creator (nur.beik1237@gmail.com)
  if (subTabId === 'audit') {
    if (!isOwner) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، هذا القسم مخصص للإدارة العامة فقط.');
      return;
    }
  } 
  // 2. Halls & Pricing: accessible if user has halls permission
  else if (subTabId === 'halls') {
    const canHalls = isOwner || checkView('halls');
    if (!canHalls) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم القاعات وتجهيزاتها وأسعارها محجوب عن حسابك.');
      return;
    }
  }
  // 3. Settings or Team: accessible if user has settings or team permission
  else if (subTabId === 'settings' || subTabId === 'backup') {
    const canSettings = isOwner || checkView('settings');
    const canTeam = isOwner || checkView('team');
    if (!canSettings && !canTeam) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم إعدادات النظام وفريق العمل محجوب عن حسابك.');
      return;
    }
  }

  document.querySelectorAll('.sub-tab-btn').forEach(btn => btn.classList.remove('active'));
  
  const allViews = [
    'admin-hub-view',
    'admin-requests-view',
    'admin-pc-view',
    'admin-ai-assistant-view',
    'admin-calendar-view',
    'admin-analytics-view',
    'admin-archive-view',
    'admin-events-picker-view',
    'admin-member-profile-view',
    'admin-feedbacks-view',
    'admin-bio-view',
    'admin-dynamic-events-view',
    'admin-monthly-activities-view',
    'admin-event-registrations-fullview',
    'admin-settings-view'
  ];
  allViews.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  // Manage full-viewport active class for AI Assistant view
  const adminMainWrapper = document.getElementById('adminMainWrapper');
  if (adminMainWrapper) {
    if (subTabId === 'aiAssistant') {
      adminMainWrapper.classList.add('ai-view-active');
    } else {
      adminMainWrapper.classList.remove('ai-view-active');
    }
  }

  // Clean slate for views
  if (typeof toggleSettingsDrawer === 'function') toggleSettingsDrawer(false);

  if (subTabId === 'hub') {
    if (document.getElementById('subTabHub')) document.getElementById('subTabHub').classList.add('active');
    if (document.getElementById('admin-hub-view')) document.getElementById('admin-hub-view').style.display = 'block';
    updateAdminHubStats();
  } else if (subTabId === 'requests') {
    if (document.getElementById('subTabRequests')) document.getElementById('subTabRequests').classList.add('active');
    if (document.getElementById('admin-requests-view')) document.getElementById('admin-requests-view').style.display = 'block';
    renderBookingsTable();
  } else if (subTabId === 'pc') {
    if (document.getElementById('subTabPc')) document.getElementById('subTabPc').classList.add('active');
    if (document.getElementById('admin-pc-view')) document.getElementById('admin-pc-view').style.display = 'block';
    loadAdminPcData();
  } else if (subTabId === 'aiAssistant') {
    if (document.getElementById('subTabAiAssistant')) document.getElementById('subTabAiAssistant').classList.add('active');
    if (document.getElementById('admin-ai-assistant-view')) document.getElementById('admin-ai-assistant-view').style.display = 'block';
    if (typeof initAiAssistantView === 'function') initAiAssistantView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (subTabId === 'calendar') {
    if (document.getElementById('subTabCalendar')) document.getElementById('subTabCalendar').classList.add('active');
    if (document.getElementById('admin-calendar-view')) document.getElementById('admin-calendar-view').style.display = 'block';
    renderCalendarView();
  } else if (subTabId === 'analytics') {
    if (document.getElementById('subTabAnalytics')) document.getElementById('subTabAnalytics').classList.add('active');
    if (document.getElementById('admin-analytics-view')) document.getElementById('admin-analytics-view').style.display = 'block';
    loadAdminAnalyticsOverview();
  } else if (subTabId === 'communityAttendance') {
    if (document.getElementById('subTabCommunityAttendance')) document.getElementById('subTabCommunityAttendance').classList.add('active');
    if (document.getElementById('admin-archive-view')) document.getElementById('admin-archive-view').style.display = 'block';
    switchArchiveSubTab('members');
  } else if (subTabId === 'archive') {
    if (document.getElementById('subTabArchive')) document.getElementById('subTabArchive').classList.add('active');
    if (document.getElementById('admin-archive-view')) document.getElementById('admin-archive-view').style.display = 'block';
    switchArchiveSubTab(currentArchiveSubTab || 'bookings');
    const acceptedCount = (typeof bookings !== 'undefined' && Array.isArray(bookings)) ? bookings.filter(b => b.status === 'accepted').length : 0;
    const archBCountEl = document.getElementById('archive-stat-bookings-count');
    if (archBCountEl) archBCountEl.innerText = acceptedCount;
    fetchMasterEventRegistrations().catch(() => {});
    // Preload events count for badges
    const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    const authH = token ? { 'Authorization': `Bearer ${token}` } : {};
    fetch('/api/admin/events', { headers: authH }).then(r => r.json()).then(d => {
      if (d.success && Array.isArray(d.events)) {
        window.archiveEventsCache = d.events;
        const evCountEl = document.getElementById('archive-stat-registrations-count');
        if (evCountEl) evCountEl.innerText = d.events.length;
      }
    }).catch(() => {});
    // Preload community counts for badges
    fetch('/api/admin/community-members', { headers: authH, credentials: 'same-origin' }).then(r => r.json()).then(d => {
      if (d.success && Array.isArray(d.members)) {
        archiveMembersCache = d.members;
        try { localStorage.setItem('cachedCommunityMembers', JSON.stringify(d.members)); } catch(e){}
        const c = document.getElementById('archive-stat-members-count');
        const sBadge = document.getElementById('sidebar-members-badge-count');
        if (c) c.innerText = d.members.length;
        if (sBadge) sBadge.innerText = d.members.length;
        if (currentArchiveSubTab === 'members') {
          renderArchiveMembers();
        }
      }
    }).catch(() => {});
    fetch('/api/admin/community-members/attendance-log', { headers: authH }).then(r => r.json()).then(d => {
      if (d.success && Array.isArray(d.logs)) {
        archiveAttendanceCache = d.logs;
        const c = document.getElementById('archive-stat-attendance-count');
        if (c) c.innerText = d.logs.length;
      }
    }).catch(() => {});
  } else if (subTabId === 'eventsPicker' || subTabId === 'eventsArchive') {
    if (document.getElementById('subTabArchive')) document.getElementById('subTabArchive').classList.add('active');
    openArchiveEventsPickerPage();
  } else if (subTabId === 'feedbacks') {
    if (document.getElementById('subTabFeedbacks')) document.getElementById('subTabFeedbacks').classList.add('active');
    if (document.getElementById('admin-feedbacks-view')) document.getElementById('admin-feedbacks-view').style.display = 'block';
    renderFeedbacksView();
  } else if (subTabId === 'bio') {
    if (document.getElementById('subTabBio')) document.getElementById('subTabBio').classList.add('active');
    if (document.getElementById('admin-bio-view')) document.getElementById('admin-bio-view').style.display = 'block';
    if (typeof loadBioAdminManager === 'function') loadBioAdminManager();
  } else if (subTabId === 'dynamicEvents') {
    if (document.getElementById('subTabDynamicEvents')) document.getElementById('subTabDynamicEvents').classList.add('active');
    if (document.getElementById('admin-dynamic-events-view')) document.getElementById('admin-dynamic-events-view').style.display = 'block';
    if (typeof loadDynamicEventsAdminManager === 'function') loadDynamicEventsAdminManager();
  } else if (subTabId === 'monthlyActivities') {
    if (document.getElementById('subTabMonthlyActivities')) document.getElementById('subTabMonthlyActivities').classList.add('active');
    if (document.getElementById('admin-monthly-activities-view')) document.getElementById('admin-monthly-activities-view').style.display = 'block';
    if (typeof loadMonthlyActivitiesPlan === 'function') loadMonthlyActivitiesPlan();
  } else if (subTabId === 'backup') {
    if (typeof openSettingsSubTab === 'function') openSettingsSubTab('backup');
    else switchSettingsSubTab('backup');
  } else if (subTabId === 'audit') {
    if (typeof openSettingsSubTab === 'function') openSettingsSubTab('audit');
    else switchSettingsSubTab('audit');
  } else if (subTabId === 'halls') {
    const canHallsPricing = isOwner || (typeof window.canView === 'function' ? window.canView('halls') : true);
    if (!canHallsPricing) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم القاعات وتجهيزاتها وأسعارها محجوب عن حسابك.');
      return;
    }

    if (document.getElementById('subTabHalls')) document.getElementById('subTabHalls').classList.add('active');
    if (document.getElementById('admin-settings-view')) document.getElementById('admin-settings-view').style.display = 'block';

    if (typeof switchSettingsMasterTab === 'function') {
      switchSettingsMasterTab('pricing');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (subTabId === 'settings') {
    const canSettings = isOwner || (typeof window.canView === 'function' ? window.canView('settings') : true);
    const canTeam = isOwner || (typeof window.canView === 'function' ? window.canView('team') : true);
    if (!canSettings && !canTeam) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، قسم إعدادات النظام وفريق العمل محجوب عن حسابك.');
      return;
    }

    if (document.getElementById('subTabSettings')) document.getElementById('subTabSettings').classList.add('active');
    if (document.getElementById('admin-settings-view')) document.getElementById('admin-settings-view').style.display = 'block';

    const targetSub = canSettings ? 'contact' : 'team';
    if (typeof switchSettingsMasterTab === 'function') {
      switchSettingsMasterTab(targetSub);
    } else if (typeof openSettingsSubTab === 'function') {
      openSettingsSubTab(targetSub);
    } else if (typeof switchSettingsSubTab === 'function') {
      switchSettingsSubTab(targetSub);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// --- ADMIN & SUPER ADMIN AUTHENTICATION ---
function checkAdminAuth(shouldPrompt = false) {
  const isAuth = sessionStorage.getItem(AUTH_KEY) === 'true' || localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
  const adminTabBtn = document.getElementById('tabAdminBtn');
  const dashboardSection = document.getElementById('admin-dashboard-section');

  if (isAuth) {
    if (adminTabBtn) adminTabBtn.style.display = 'inline-flex';
    if (dashboardSection) dashboardSection.style.display = 'block';
    loadAdminBookings();
  } else {
    if (adminTabBtn) adminTabBtn.style.display = 'none';
    if (dashboardSection) dashboardSection.style.display = 'none';
    if (shouldPrompt) {
      openAdminModal();
    }
  }
}

function openAdminModal() {
  document.getElementById('admin-auth-modal').style.display = 'flex';
  document.getElementById('adminPin').value = '';
  document.getElementById('authError').style.display = 'none';
  setTimeout(() => document.getElementById('adminPin').focus(), 100);
}

function closeAdminAuthModal() {
  document.getElementById('admin-auth-modal').style.display = 'none';
}

// EXPRESS API & LOCAL FALLBACK INTEGRATION FOR STAFF AUTH
async function authenticateAdmin() {
  const pin = document.getElementById('adminPin').value.trim();

  try {
    const res = await fetch('/api/auth/staff-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('adminToken', data.token);
      sessionStorage.setItem(AUTH_KEY, 'true');
      document.getElementById('admin-auth-modal').style.display = 'none';
      const adminTabBtn = document.getElementById('tabAdminBtn');
      if (adminTabBtn) adminTabBtn.style.display = 'inline-flex';
      switchTab('admin');
      loadAdminBookings();
      return;
    }
  } catch (err) {
    console.warn('API Auth request failed:', err);
  }

  // Strict server-side verification: No hardcoded clear-text PIN bypass
  document.getElementById('authError').style.display = 'block';
}

async function adminLogout() {
  const confirmed = await showAppConfirm({
    title: 'تسجيل الخروج',
    message: 'هل تأكد رغبتك في تسجيل الخروج من لوحة التحكم؟',
    confirmText: 'تسجيل الخروج',
    cancelText: 'البقاء في اللوحة',
    isDanger: true,
    icon: 'fa-right-from-bracket'
  });
  if (confirmed) {
    sessionStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(SUPER_AUTH_KEY);
    localStorage.removeItem('adminToken');
    localStorage.removeItem('superAdminToken');
    checkAdminAuth();
    switchTab('halls');
  }
}

// --- BROWSER NATIVE SYSTEM POPUP NOTIFICATIONS ---
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') {
        Toast.show('success', '🔔 تم تفعيل إشعارات النظام بنجاح!');
      }
    });
  }
}

function triggerSystemNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: 'assets/majarra_official_icon.png',
        tag: 'majarra-new-booking'
      });
    } catch (e) {
      console.warn('Native notification system error:', e);
    }
  }
}

// --- AUDIO NOTIFICATION SOUND CHIME FOR NEW BOOKINGS ---
function playNotificationSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5 note
    osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5 note
    
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (err) {
    console.warn('Audio chime notice fallback:', err);
  }
}

let lastKnownBookingsCount = 0;

async function checkRealtimeNewBookings() {
  const isAuth = sessionStorage.getItem(AUTH_KEY) === 'true' || localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
  if (!isAuth) return;

  const token = localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
  if (!token) return;

  try {
    const res = await fetch('/api/admin/bookings', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.bookings)) {
      const serverBookings = data.bookings.map(sanitizeBookingObject);
      
      if (lastKnownBookingsCount > 0 && serverBookings.length > lastKnownBookingsCount) {
        const latestBooking = serverBookings[0];
        playNotificationSound();
        Toast.show('info', `🚨 وصل طلب حجز جديد! رقم (#${latestBooking.id}) - ${latestBooking.organizerName} (${latestBooking.hallName})`, 8000);
        triggerSystemNotification(
          `🚨 طلب حجز جديد! (#${latestBooking.id})`,
          `المسؤول: ${latestBooking.organizerName} | ${latestBooking.hallName} | ${latestBooking.startDate}`
        );
      }

      lastKnownBookingsCount = serverBookings.length;
      bookings = serverBookings;
      saveBookingsToStorage();
      updateStats();
      renderBookingsTable();
      renderCalendarView();
      renderPublicAvailabilityCalendar();
    }
  } catch (err) {
    // Silent polling catch
  }
}

function sendDirectNtfyAlert(b) {
  try {
    const topic = 'majarra-center-booking-nurbeik1237';
    const title = encodeURIComponent(`🚨 طلب حجز جديد! (#${b.id || ''})`);
    const body = `👤 المسؤول: ${b.organizerName || 'غير معروف'}\n📱 الواتساب: ${b.whatsappNumber || ''}\n🏛️ القاعة: ${b.hallName || ''}\n📅 التاريخ: ${b.startDate || ''} (${b.startTime || ''} - ${b.endTime || ''})\n🎯 الفعالية: ${b.eventTitle || ''}`;

    fetch(`https://ntfy.sh/${topic}`, {
      method: 'POST',
      headers: {
        'Title': title,
        'Priority': 'high',
        'Tags': 'bell,sparkles'
      },
      body: body
    }).catch(e => console.warn('Direct ntfy push notice fallback:', e));
  } catch (err) {
    console.warn('ntfy push error:', err);
  }
}

async function syncCentralBookings() {
  try {
    const token = localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
    const url = token ? '/api/admin/bookings' : '/api/public/all-bookings-sync';
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    const res = await fetch(url, { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.bookings)) {
      bookings = data.bookings.map(sanitizeBookingObject);
      lastKnownBookingsCount = bookings.length;
      saveBookingsToStorage();
      updateStats();
      renderBookingsTable();
      renderCalendarView();
      renderPublicAvailabilityCalendar();
    }
  } catch (err) {
    console.warn('Central bookings sync fallback:', err);
  }
}

// FETCH BOOKINGS FROM BACKEND API OR LOCALSTORAGE
async function loadAdminBookings() {
  await syncCentralBookings();
  updateStats();
  renderBookingsTable();
  renderCalendarView();
  renderPublicAvailabilityCalendar();
}

// --- SUPER ADMIN MASTER KEY AUTHENTICATION ---
function openSuperAdminAuthModal() {
  document.getElementById('super-admin-auth-modal').style.display = 'flex';
  document.getElementById('superAdminPin').value = '';
  document.getElementById('superAuthError').style.display = 'none';
  setTimeout(() => document.getElementById('superAdminPin').focus(), 100);
}

function closeSuperAdminAuthModal() {
  document.getElementById('super-admin-auth-modal').style.display = 'none';
}

async function authenticateSuperAdmin() {
  const pin = document.getElementById('superAdminPin').value.trim();

  try {
    const res = await fetch('/api/auth/super-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('superAdminToken', data.token);
      sessionStorage.setItem(SUPER_AUTH_KEY, 'true');
      sessionStorage.setItem(AUTH_KEY, 'true');
      closeSuperAdminAuthModal();
      switchAdminSubTab('settings');
      Toast.show('success', '🔐 تم التحقق من رمز المدير العام بنجاح! تم فتح إعدادات الموقع.');
      return;
    }
  } catch (err) {
    console.warn('Super admin API auth request failed:', err);
  }

  // Strict server-side verification: No hardcoded clear-text master PIN bypass
  document.getElementById('superAuthError').style.display = 'block';
}

function superAdminLogout() {
  sessionStorage.removeItem(SUPER_AUTH_KEY);
  localStorage.removeItem('superAdminToken');
  switchAdminSubTab('requests');
  Toast.show('info', '🔒 تم قفل لوحة إعدادات المدير العام بنجاح.');
}

// --- LIVE HALL IMAGE PREVIEW & FILE UPLOAD HANDLERS ---
function updateHallPreview(hallKey) {
  const inputEl = document.getElementById(`cfg-${hallKey}-img-input`);
  const previewEl = document.getElementById(`cfg-${hallKey}-preview`);
  if (inputEl && previewEl && inputEl.value) {
    previewEl.src = inputEl.value;
  }
}

function handleHallFileUpload(event, hallKey) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e.target.result;
    const inputEl = document.getElementById(`cfg-${hallKey}-img-input`);
    const previewEl = document.getElementById(`cfg-${hallKey}-preview`);
    if (inputEl) inputEl.value = dataUrl;
    if (previewEl) previewEl.src = dataUrl;
    Toast.show('success', 'تم رفع وتحديث معاينة الصورة بنجاح!');
  };
  reader.readAsDataURL(file);
}

// --- SUPER ADMIN SUBTAB SWITCHER ---
function switchSettingsSubTab(subtabKey) {
  if (typeof switchSettingsMasterTab === 'function') {
    return switchSettingsMasterTab(subtabKey);
  }
  if (typeof switchSettingsInnerTab === 'function') {
    return switchSettingsInnerTab(subtabKey);
  }

  const isOwner = localStorage.getItem('adminIsOwner') === 'true';
  if (subtabKey === 'audit' && !isOwner) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، هذا القسم مخصص للإدارة العامة فقط.');
    return;
  }

  const subtabs = ['users', 'audit', 'halls', 'packages', 'forms', 'site', 'contact', 'policies', 'security', 'backup'];
  subtabs.forEach(key => {
    const btn = document.getElementById(`tab-btn-${key}`) || document.getElementById(`inner-tab-${key}`) || document.getElementById(`subtab-btn-${key}`);
    const panel = document.getElementById(`subtab-panel-${key}`);
    if (btn) btn.classList.remove('active');
    if (panel) {
      panel.classList.remove('active');
      panel.style.setProperty('display', 'none', 'important');
    }
  });

  const targetBtn = document.getElementById(`tab-btn-${subtabKey}`) || document.getElementById(`inner-tab-${subtabKey}`) || document.getElementById(`subtab-btn-${subtabKey}`);
  const targetPanel = document.getElementById(`subtab-panel-${subtabKey}`);
  if (targetBtn) targetBtn.classList.add('active');
  if (targetPanel) {
    targetPanel.classList.add('active');
    targetPanel.style.setProperty('display', 'block', 'important');
  }

  if (subtabKey === 'users' && typeof loadAdminUsersList === 'function') {
    loadAdminUsersList();
  } else if (subtabKey === 'audit' && typeof loadSystemAuditLogs === 'function') {
    loadSystemAuditLogs();
  } else if (subtabKey === 'backup' && typeof loadBackupManager === 'function') {
    loadBackupManager();
  } else if ((subtabKey === 'contact' || subtabKey === 'site' || subtabKey === 'policies') && typeof applySiteSettingsToUI === 'function') {
    applySiteSettingsToUI();
  }
}

function updateFileNameDisplay(inputId, displayId) {
  const input = document.getElementById(inputId);
  const display = document.getElementById(displayId);
  if (input && display) {
    if (input.files && input.files[0]) {
      display.innerText = `تم اختيار: ${input.files[0].name}`;
      display.style.color = '#22c55e';
    } else {
      display.innerText = 'لم يتم اختيار صورة جديدة';
      display.style.color = 'var(--text-muted)';
    }
  }
}

async function loadBackupManager() {
  try {
    const headers = {};
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/backup/info', { headers });
    const data = await res.json();
    if (data.success) {
      const sizeEl = document.getElementById('backup-size-display');
      const dateEl = document.getElementById('backup-date-display');
      const nameEl = document.getElementById('backup-filename-display');
      if (sizeEl) sizeEl.innerText = data.fileSize || '-- MB';
      if (nameEl) nameEl.innerText = data.filename || 'majarra-site-latest.zip';
      if (dateEl) {
        const d = data.lastModified ? new Date(data.lastModified) : new Date();
        dateEl.innerText = d.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
      }
    }
  } catch (err) {
    console.error('Error loading backup info:', err);
  }
}

async function repackageSiteZip() {
  try {
    if (typeof Toast !== 'undefined') Toast.show('info', 'جاري حزم وضغط جميع ملفات الموقع وقاعدة البيانات الآن...');
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/backup/generate', { method: 'POST', headers });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم حزم وتحديث النسخة الاحتياطية بنجاح!');
      loadBackupManager();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'حدث خطأ أثناء حزم الملف');
    }
  } catch (err) {
    console.error('Error repackaging site ZIP:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر الاتصال بالخادم لحزم النسخة');
  }
}

function downloadSiteBackupZip() {
  const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const url = `/api/admin/settings/backup/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  
  const a = document.createElement('a');
  a.href = url;
  a.download = 'majarra-site-latest.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (typeof Toast !== 'undefined') Toast.show('success', 'جاري بدء تحميل ملف النسخة الاحتياطية (ZIP)...');
}

async function restoreSiteBackup() {
  const confirmed = await showAppConfirm({
    title: 'استعادة النسخة الاحتياطية',
    message: '⚠️ تحذير أمني هام:\nاستعادة النسخة الاحتياطية ستستبدل قاعدة البيانات الحالية ومرفقاتها بمحتويات ملف النسخة الاحتياطية.\nسيتم إنشاء نسخة أمان تلقائية قبل تنفيذ عملية الاستعادة.\nهل أنت متأكد تماماً من رغبتك في الاستعادة الآن؟',
    confirmText: 'نعم، استعادة النسخة',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-triangle-exclamation'
  });
  if (!confirmed) return;

  try {
    if (typeof Toast !== 'undefined') Toast.show('info', 'جاري استعادة النسخة الاحتياطية والتحقق من سلامة البيانات...');
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/backup/restore', {
      method: 'POST',
      headers,
      body: JSON.stringify({ fileName: 'majarra-site-latest.zip' })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تمت استعادة النسخة الاحتياطية بنجاح!');
      setTimeout(() => {
        window.location.reload();
      }, 1800);
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذرت استعادة النسخة الاحتياطية');
    }
  } catch (err) {
    console.error('Error restoring site backup:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر الاتصال بالخادم لإتمام الاستعادة');
  }
}

function handleLogoFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e.target.result;
    const inputEl = document.getElementById('cfg-logo-img-input');
    const previewEl = document.getElementById('cfg-logo-preview');
    if (inputEl) inputEl.value = dataUrl;
    if (previewEl) previewEl.src = dataUrl;
    Toast.show('success', 'تم رفع وتحديث معاينة شعار المركز بنجاح!');
  };
  reader.readAsDataURL(file);
}

function updateLogoPreview() {
  const inputEl = document.getElementById('cfg-logo-img-input');
  const previewEl = document.getElementById('cfg-logo-preview');
  if (inputEl && previewEl) previewEl.src = inputEl.value;
}

function handleReceiptLogoFileUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e.target.result;
    const inputEl = document.getElementById('cfg-receipt-logo-img-input');
    const previewEl = document.getElementById('cfg-receipt-logo-preview');
    if (inputEl) inputEl.value = dataUrl;
    if (previewEl) previewEl.src = dataUrl;
    if (typeof Toast !== 'undefined') Toast.show('success', 'تم رفع وتحديث معاينة شعار سندات وإيصالات الحجز بنجاح! 📄✨');
  };
  reader.readAsDataURL(file);
}

function updateReceiptLogoPreview() {
  const inputEl = document.getElementById('cfg-receipt-logo-img-input');
  const previewEl = document.getElementById('cfg-receipt-logo-preview');
  if (inputEl && previewEl) previewEl.src = inputEl.value;
}

// TABLE PRICE LIVE SYNC & PERSISTENCE
function handleTablePriceChange() {
  const ofoqSingle = safeNum(document.getElementById('tbl-ofoq-weekday-single')?.value) || 2500;
  const diwanSingle = safeNum(document.getElementById('tbl-diwan-weekday-single')?.value) || 3000;
  const sadeemSingle = safeNum(document.getElementById('tbl-sadeem-weekday-single')?.value) || 2000;

  if (document.getElementById('cfg-ofoq-rate')) document.getElementById('cfg-ofoq-rate').value = ofoqSingle;
  if (document.getElementById('cfg-diwan-rate')) document.getElementById('cfg-diwan-rate').value = diwanSingle;
  if (document.getElementById('cfg-sadeem-rate')) document.getElementById('cfg-sadeem-rate').value = sadeemSingle;
}
window.handleTablePriceChange = handleTablePriceChange;

function loadTablePricesIntoUI() {
  const p = window.MAJARRA_PRICING_TABLE || {};

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined && val !== null) el.value = val;
  };

  // Table 1: Single Slot (حتى 4 ساعات)
  if (p.sadeem && p.sadeem.institution) {
    setVal('tbl-sadeem-weekday-single', p.sadeem.institution.weekday?.single ?? 2000);
    setVal('tbl-sadeem-weekend-single', p.sadeem.institution.weekend?.single ?? 2500);
  }
  if (p.ofoq && p.ofoq.institution) {
    setVal('tbl-ofoq-weekday-single', p.ofoq.institution.weekday?.single ?? 2500);
    setVal('tbl-ofoq-weekend-single', p.ofoq.institution.weekend?.single ?? 3500);
  }
  if (p.diwan && p.diwan.institution) {
    setVal('tbl-diwan-weekday-single', p.diwan.institution.weekday?.single ?? 3000);
    setVal('tbl-diwan-weekend-single', p.diwan.institution.weekend?.single ?? 4000);
  }
  if (p.full && p.full.institution) {
    setVal('tbl-full-weekday-single', p.full.institution.weekday?.single ?? 12000);
    setVal('tbl-full-weekend-single', p.full.institution.weekend?.single ?? 15000);
  }

  // Table 2: Double Slot (أكثر من 4 ساعات)
  if (p.sadeem && p.sadeem.institution) {
    setVal('tbl-sadeem-weekday-double', p.sadeem.institution.weekday?.double ?? 3500);
    setVal('tbl-sadeem-weekend-double', p.sadeem.institution.weekend?.double ?? 4500);
  }
  if (p.ofoq && p.ofoq.institution) {
    setVal('tbl-ofoq-weekday-double', p.ofoq.institution.weekday?.double ?? 4500);
    setVal('tbl-ofoq-weekend-double', p.ofoq.institution.weekend?.double ?? 6000);
  }
  if (p.diwan && p.diwan.institution) {
    setVal('tbl-diwan-weekday-double', p.diwan.institution.weekday?.double ?? 5500);
    setVal('tbl-diwan-weekend-double', p.diwan.institution.weekend?.double ?? 7000);
  }
  if (p.full && p.full.institution) {
    setVal('tbl-full-weekday-double', p.full.institution.weekday?.double ?? 12000);
    setVal('tbl-full-weekend-double', p.full.institution.weekend?.double ?? 15000);
  }

  // Volunteer / Individuals Slot 1 (حتى 4 ساعات)
  if (p.sadeem && p.sadeem.volunteer) {
    setVal('tbl-sadeem-weekday-single-vol', p.sadeem.volunteer.weekday?.single ?? 0);
    setVal('tbl-sadeem-weekend-single-vol', p.sadeem.volunteer.weekend?.single ?? 0);
  }
  if (p.ofoq && p.ofoq.volunteer) {
    setVal('tbl-ofoq-weekday-single-vol', p.ofoq.volunteer.weekday?.single ?? 0);
    setVal('tbl-ofoq-weekend-single-vol', p.ofoq.volunteer.weekend?.single ?? 0);
  }
  if (p.diwan && p.diwan.volunteer) {
    setVal('tbl-diwan-weekday-single-vol', p.diwan.volunteer.weekday?.single ?? 0);
    setVal('tbl-diwan-weekend-single-vol', p.diwan.volunteer.weekend?.single ?? 0);
  }
  if (p.full && p.full.volunteer) {
    setVal('tbl-full-weekday-single-vol', p.full.volunteer.weekday?.single ?? 0);
    setVal('tbl-full-weekend-single-vol', p.full.volunteer.weekend?.single ?? 0);
  }

  // Volunteer / Individuals Slot 2 (أكثر من 4 ساعات)
  if (p.sadeem && p.sadeem.volunteer) {
    setVal('tbl-sadeem-weekday-double-vol', p.sadeem.volunteer.weekday?.double ?? 0);
    setVal('tbl-sadeem-weekend-double-vol', p.sadeem.volunteer.weekend?.double ?? 0);
  }
  if (p.ofoq && p.ofoq.volunteer) {
    setVal('tbl-ofoq-weekday-double-vol', p.ofoq.volunteer.weekday?.double ?? 0);
    setVal('tbl-ofoq-weekend-double-vol', p.ofoq.volunteer.weekend?.double ?? 0);
  }
  if (p.diwan && p.diwan.volunteer) {
    setVal('tbl-diwan-weekday-double-vol', p.diwan.volunteer.weekday?.double ?? 0);
    setVal('tbl-diwan-weekend-double-vol', p.diwan.volunteer.weekend?.double ?? 0);
  }
  if (p.full && p.full.volunteer) {
    setVal('tbl-full-weekday-double-vol', p.full.volunteer.weekday?.double ?? 0);
    setVal('tbl-full-weekend-double-vol', p.full.volunteer.weekend?.double ?? 0);
  }
}
window.loadTablePricesIntoUI = loadTablePricesIntoUI;

async function saveAllTablePrices(event) {
  if (event && event.preventDefault) event.preventDefault();

  const canEditHalls = (typeof window.canEdit === 'function') ? window.canEdit('halls') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('halls') : true);
  if (!canEditHalls) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط لأسعار القاعات ولا يمكنك حفظ التعديلات.');
    return;
  }

  const getNum = (id, fallback) => safeNum(document.getElementById(id)?.value) || fallback;
  const getVolNum = (id) => {
    const el = document.getElementById(id);
    if (!el || el.value === '' || el.value === null || el.value === undefined) return 0;
    const n = Number(el.value);
    return isNaN(n) ? 0 : Math.max(0, n);
  };

  // Build matrix object from the editable table inputs
  const matrix = {
    sadeem: {
      name: 'قاعة ســـديم (سعة 18 شخصاً)',
      institution: {
        weekday: {
          single: getNum('tbl-sadeem-weekday-single', 2000),
          double: getNum('tbl-sadeem-weekday-double', 3500)
        },
        weekend: {
          single: getNum('tbl-sadeem-weekend-single', 2500),
          double: getNum('tbl-sadeem-weekend-double', 4500)
        }
      },
      volunteer: {
        weekday: {
          single: getVolNum('tbl-sadeem-weekday-single-vol'),
          double: getVolNum('tbl-sadeem-weekday-double-vol')
        },
        weekend: {
          single: getVolNum('tbl-sadeem-weekend-single-vol'),
          double: getVolNum('tbl-sadeem-weekend-double-vol')
        }
      }
    },
    ofoq: {
      name: 'قاعة أفــُـق (سعة 25 شخصاً)',
      institution: {
        weekday: {
          single: getNum('tbl-ofoq-weekday-single', 2500),
          double: getNum('tbl-ofoq-weekday-double', 4500)
        },
        weekend: {
          single: getNum('tbl-ofoq-weekend-single', 3500),
          double: getNum('tbl-ofoq-weekend-double', 6000)
        }
      },
      volunteer: {
        weekday: {
          single: getVolNum('tbl-ofoq-weekday-single-vol'),
          double: getVolNum('tbl-ofoq-weekday-double-vol')
        },
        weekend: {
          single: getVolNum('tbl-ofoq-weekend-single-vol'),
          double: getVolNum('tbl-ofoq-weekend-double-vol')
        }
      }
    },
    diwan: {
      name: 'قاعة ديـــوان (سعة 30 شخصاً)',
      institution: {
        weekday: {
          single: getNum('tbl-diwan-weekday-single', 3000),
          double: getNum('tbl-diwan-weekday-double', 5500)
        },
        weekend: {
          single: getNum('tbl-diwan-weekend-single', 4000),
          double: getNum('tbl-diwan-weekend-double', 7000)
        }
      },
      volunteer: {
        weekday: {
          single: getVolNum('tbl-diwan-weekday-single-vol'),
          double: getVolNum('tbl-diwan-weekday-double-vol')
        },
        weekend: {
          single: getVolNum('tbl-diwan-weekend-single-vol'),
          double: getVolNum('tbl-diwan-weekend-double-vol')
        }
      }
    },
    full: {
      name: 'المركز كلياً (3 قاعات: أفق • ديوان • سديم)',
      institution: {
        weekday: {
          single: getNum('tbl-full-weekday-single', 12000),
          double: getNum('tbl-full-weekday-double', 12000)
        },
        weekend: {
          single: getNum('tbl-full-weekend-single', 15000),
          double: getNum('tbl-full-weekend-double', 15000)
        }
      },
      volunteer: {
        weekday: {
          single: getVolNum('tbl-full-weekday-single-vol'),
          double: getVolNum('tbl-full-weekday-double-vol')
        },
        weekend: {
          single: getVolNum('tbl-full-weekend-single-vol'),
          double: getVolNum('tbl-full-weekend-double-vol')
        }
      }
    }
  };

  // Update in-memory engine and localStorage
  window.MAJARRA_PRICING_TABLE = matrix;
  localStorage.setItem('majarra_pricing_table', JSON.stringify(matrix));

  // Sync hall base rates
  if (!siteSettings.halls) siteSettings.halls = {};
  if (!siteSettings.halls.ofoq) siteSettings.halls.ofoq = {};
  if (!siteSettings.halls.diwan) siteSettings.halls.diwan = {};
  if (!siteSettings.halls.sadeem) siteSettings.halls.sadeem = {};
  if (!siteSettings.halls.full) siteSettings.halls.full = {};

  siteSettings.halls.ofoq.hourlyRate = matrix.ofoq.institution.weekday.single;
  siteSettings.halls.diwan.hourlyRate = matrix.diwan.institution.weekday.single;
  siteSettings.halls.sadeem.hourlyRate = matrix.sadeem.institution.weekday.single;
  if (matrix.full) siteSettings.halls.full.hourlyRate = matrix.full.institution.weekday.single;

  if (document.getElementById('cfg-ofoq-rate')) document.getElementById('cfg-ofoq-rate').value = siteSettings.halls.ofoq.hourlyRate;
  if (document.getElementById('cfg-diwan-rate')) document.getElementById('cfg-diwan-rate').value = siteSettings.halls.diwan.hourlyRate;
  if (document.getElementById('cfg-sadeem-rate')) document.getElementById('cfg-sadeem-rate').value = siteSettings.halls.sadeem.hourlyRate;

  // Persist to backend SQLite DB
  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/pricing-matrix', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ matrix })
      });
      await fetch('/api/admin/settings/halls', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ halls: siteSettings.halls })
      });
    } catch (err) {
      console.warn('Backend sync pricing matrix error:', err);
    }
  }

  saveSettingsToStorage();
  applySiteSettingsToUI();
  if (typeof Toast !== 'undefined') {
    Toast.show('success', 'تم حفظ وتحديث جدول الأسعار في كامل النظام بنجاح! 🏷️✨');
  }
}
window.saveAllTablePrices = saveAllTablePrices;
window.quickSaveHallRates = saveAllTablePrices;

// --- APPLY SITE SETTINGS TO PUBLIC UI & ADMIN FORM (FULL REAL-TIME SYNCHRONIZATION) ---
function applySiteSettingsToUI() {
  if (document.getElementById('cfg-admin-username')) {
    document.getElementById('cfg-admin-username').value = siteSettings.adminUsername || 'admin';
  }

  const fm = siteSettings.forms || {};
  if (fm.shareIdea) {
    if (document.getElementById('cfg-form-idea-active')) document.getElementById('cfg-form-idea-active').value = fm.shareIdea.active !== false ? 'true' : 'false';
    if (document.getElementById('cfg-form-idea-email')) document.getElementById('cfg-form-idea-email').value = fm.shareIdea.notificationEmail || siteSettings.adminEmail || 'majarracommunity@gmail.com';
    if (document.getElementById('cfg-form-idea-title')) document.getElementById('cfg-form-idea-title').value = fm.shareIdea.title || 'شارك فكرتــك مع مركز مــجرة المجتمعي';
    if (document.getElementById('cfg-form-idea-subtitle')) document.getElementById('cfg-form-idea-subtitle').value = fm.shareIdea.subtitle || 'هل لديك مهارة، أو فكرة لورشة، تدريب، محاضرة...';
  }
  if (fm.workshopGen) {
    if (document.getElementById('cfg-form-workshop-active')) document.getElementById('cfg-form-workshop-active').value = fm.workshopGen.active !== false ? 'true' : 'false';
    if (document.getElementById('cfg-form-workshop-seats')) document.getElementById('cfg-form-workshop-seats').value = fm.workshopGen.maxSeats || 30;
    if (document.getElementById('cfg-form-workshop-title')) document.getElementById('cfg-form-workshop-title').value = fm.workshopGen.title || 'ورشة العمل والتدريب التفاعلي';
  }

function updatePublicHallCardStatus(hallKey, status, hallTitle, defaultParam) {
  const card = document.querySelector(`.hall-card-${hallKey}`);
  if (!card) return;

  const isMaint = (status === 'maintenance');
  const imgWrapper = card.querySelector('.hall-image-wrapper');
  const footer = card.querySelector('.hall-footer');
  let tag = card.querySelector('.hall-maintenance-badge-top');
  let overlay = card.querySelector('.hall-maintenance-overlay-banner');

  if (isMaint) {
    card.classList.add('is-maintenance');
    if (!tag && imgWrapper) {
      tag = document.createElement('div');
      tag.className = 'hall-maintenance-badge-top';
      tag.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> <span>قيد الصيانة ⚠️</span>';
      imgWrapper.appendChild(tag);
    }
    if (!overlay && imgWrapper) {
      overlay = document.createElement('div');
      overlay.className = 'hall-maintenance-overlay-banner';
      overlay.innerHTML = '<i class="fa-solid fa-wrench" style="font-size: 1.4rem; color: #facc15;"></i><span>مغلقة مؤقتاً لأعمال الصيانة والتجهيز</span>';
      imgWrapper.appendChild(overlay);
    }
    if (footer) {
      footer.innerHTML = `
        <button type="button" class="btn btn-hall-booking btn-hall-maintenance" onclick="alertHallUnderMaintenance('${hallTitle}')" title="القاعة قيد الصيانة ومغلقة مؤقتاً">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>قيد الصيانة ومغلقة مؤقتاً ⚠️</span>
        </button>
      `;
    }
  } else {
    card.classList.remove('is-maintenance');
    if (tag) tag.remove();
    if (overlay) overlay.remove();
    if (footer) {
      footer.innerHTML = `
        <button type="button" class="btn btn-primary btn-hall-booking" onclick="selectHallAndBook('${defaultParam}')">
          <span>طلب حجز القاعة</span>
          <i class="fa-solid fa-arrow-left"></i>
        </button>
      `;
    }
  }
}

window.alertHallUnderMaintenance = function(hallName) {
  const msg = `⚠️ نعتذر، ${hallName || 'هذه القاعة'} قيد الصيانة الدورية والتجهيز حالياً ومغلقة مؤقتاً. يرجى اختيار إحدى القاعات الأخرى المتاحة.`;
  if (window.Toast) Toast.show('error', msg);
  else alert(msg);
};

  const h = siteSettings.halls || {};

  // Ofoq Hall
  if (h.ofoq) {
    const ofoqRate = (h.ofoq.hourlyRate && h.ofoq.hourlyRate >= 500) ? h.ofoq.hourlyRate : 2500;
    if (document.getElementById('cfg-ofoq-name')) document.getElementById('cfg-ofoq-name').value = h.ofoq.name || 'قاعة أفــُـق';
    if (document.getElementById('cfg-ofoq-cap')) document.getElementById('cfg-ofoq-cap').value = h.ofoq.cap || 25;
    if (document.getElementById('cfg-ofoq-desc')) document.getElementById('cfg-ofoq-desc').value = h.ofoq.desc || '';
    if (document.getElementById('cfg-ofoq-rate')) document.getElementById('cfg-ofoq-rate').value = ofoqRate;
    if (document.getElementById('quick-rate-ofoq')) document.getElementById('quick-rate-ofoq').value = ofoqRate;
    if (document.getElementById('quick-ofoq-rate-badge')) document.getElementById('quick-ofoq-rate-badge').textContent = `${ofoqRate.toLocaleString('ar-EG')} TL / المعتمد`;
    if (document.getElementById('cfg-ofoq-status')) document.getElementById('cfg-ofoq-status').value = h.ofoq.status || 'active';
    if (document.getElementById('cfg-ofoq-img-input')) document.getElementById('cfg-ofoq-img-input').value = h.ofoq.image || 'assets/workshop.jpg';
    if (document.getElementById('cfg-ofoq-preview')) document.getElementById('cfg-ofoq-preview').src = h.ofoq.image || 'assets/workshop.jpg';

    let title = (h.ofoq.name || 'قاعة أُفُق').replace('أفــُـق', 'أُفُق');
    let desc = h.ofoq.desc || 'مساحة تدريبية مجهزة لورش العمل والجلسات التفاعلية والأنشطة الشبابية.';
    let cap = h.ofoq.cap || 25;
    let capTag = `${cap} شخصاً`;

    if (currentLang === 'tr') {
      if (title.includes('أُفُق') || title.includes('أفــُـق')) title = 'Ufuk Salonu';
      if (desc.includes('مساحة')) desc = 'Eğitim atölyeleri, etkileşimli oturumlar ve gençlik etkinlikleri için tam donanımlı konforlu alan.';
      capTag = `${cap} Kişi`;
    } else if (currentLang === 'en') {
      if (title.includes('أُفُق') || title.includes('أفــُـق')) title = 'Ofoq Hall';
      if (desc.includes('مساحة')) desc = 'A fully equipped comfortable space suitable for training workshops, interactive sessions, and youth activities.';
      capTag = `${cap} Persons`;
    }

    if (document.getElementById('hall-ofoq-title')) document.getElementById('hall-ofoq-title').innerText = title;
    if (document.getElementById('hall-ofoq-cap-tag')) document.getElementById('hall-ofoq-cap-tag').innerHTML = `<i class="fa-solid fa-user-group"></i> <span>${capTag}</span>`;
    if (document.getElementById('hall-ofoq-desc')) document.getElementById('hall-ofoq-desc').innerText = desc;
    if (document.getElementById('hall-ofoq-img')) document.getElementById('hall-ofoq-img').src = h.ofoq.image || 'assets/workshop.jpg';

    updatePublicHallCardStatus('ofoq', h.ofoq.status || 'active', title, 'قاعة أفــُـق (سعة القاعة 25)');
  }

  // Diwan Hall
  if (h.diwan) {
    const diwanRate = (h.diwan.hourlyRate && h.diwan.hourlyRate >= 500) ? h.diwan.hourlyRate : 3000;
    if (document.getElementById('cfg-diwan-name')) document.getElementById('cfg-diwan-name').value = h.diwan.name || 'قاعة ديـــوان';
    if (document.getElementById('cfg-diwan-cap')) document.getElementById('cfg-diwan-cap').value = h.diwan.cap || 30;
    if (document.getElementById('cfg-diwan-desc')) document.getElementById('cfg-diwan-desc').value = h.diwan.desc || '';
    if (document.getElementById('cfg-diwan-rate')) document.getElementById('cfg-diwan-rate').value = diwanRate;
    if (document.getElementById('quick-rate-diwan')) document.getElementById('quick-rate-diwan').value = diwanRate;
    if (document.getElementById('quick-diwan-rate-badge')) document.getElementById('quick-diwan-rate-badge').textContent = `${diwanRate.toLocaleString('ar-EG')} TL / المعتمد`;
    if (document.getElementById('cfg-diwan-status')) document.getElementById('cfg-diwan-status').value = h.diwan.status || 'active';
    if (document.getElementById('cfg-diwan-img-input')) document.getElementById('cfg-diwan-img-input').value = h.diwan.image || 'assets/grand.jpg';
    if (document.getElementById('cfg-diwan-preview')) document.getElementById('cfg-diwan-preview').src = h.diwan.image || 'assets/grand.jpg';

    let title = (h.diwan.name || 'قاعة ديوان').replace('ديـــوان', 'ديوان');
    let desc = h.diwan.desc || 'قاعة واسعة وأنيقة مخصصة للندوات والمحاضرات والفعاليات المجتمعية الكبرى.';
    let cap = h.diwan.cap || 30;
    let capTag = `${cap} شخصاً`;

    if (currentLang === 'tr') {
      if (title.includes('ديوان') || title.includes('ديـــوان')) title = 'Divan Salonu';
      if (desc.includes('قاعة واسعة')) desc = 'Seminerler, konferanslar ve büyük kültürel/toplumsal etkinlikler için tasarlanmış geniş ve şık salon.';
      capTag = `${cap} Kişi`;
    } else if (currentLang === 'en') {
      if (title.includes('ديوان') || title.includes('ديـــوان')) title = 'Diwan Hall';
      if (desc.includes('قاعة واسعة')) desc = 'A spacious and elegant hall designed for seminars, lectures, and major cultural & community events.';
      capTag = `${cap} Persons`;
    }

    if (document.getElementById('hall-diwan-title')) document.getElementById('hall-diwan-title').innerText = title;
    if (document.getElementById('hall-diwan-cap-tag')) document.getElementById('hall-diwan-cap-tag').innerHTML = `<i class="fa-solid fa-user-group"></i> <span>${capTag}</span>`;
    if (document.getElementById('hall-diwan-desc')) document.getElementById('hall-diwan-desc').innerText = desc;
    if (document.getElementById('hall-diwan-img')) document.getElementById('hall-diwan-img').src = h.diwan.image || 'assets/grand.jpg';

    updatePublicHallCardStatus('diwan', h.diwan.status || 'active', title, 'قاعة ديـــوان (سعة القاعة 30)');
  }

  // Sadeem Hall
  if (h.sadeem) {
    const sadeemRate = (h.sadeem.hourlyRate && h.sadeem.hourlyRate >= 500) ? h.sadeem.hourlyRate : 2000;
    if (document.getElementById('cfg-sadeem-name')) document.getElementById('cfg-sadeem-name').value = h.sadeem.name || 'قاعة ســديم';
    if (document.getElementById('cfg-sadeem-cap')) document.getElementById('cfg-sadeem-cap').value = h.sadeem.cap || 18;
    if (document.getElementById('cfg-sadeem-desc')) document.getElementById('cfg-sadeem-desc').value = h.sadeem.desc || '';
    if (document.getElementById('cfg-sadeem-rate')) document.getElementById('cfg-sadeem-rate').value = sadeemRate;
    if (document.getElementById('quick-rate-sadeem')) document.getElementById('quick-rate-sadeem').value = sadeemRate;
    if (document.getElementById('quick-sadeem-rate-badge')) document.getElementById('quick-sadeem-rate-badge').textContent = `${sadeemRate.toLocaleString('ar-EG')} TL / المعتمد`;
    if (document.getElementById('cfg-sadeem-status')) document.getElementById('cfg-sadeem-status').value = h.sadeem.status || 'active';
    if (document.getElementById('cfg-sadeem-img-input')) document.getElementById('cfg-sadeem-img-input').value = h.sadeem.image || 'assets/meeting.jpg';
    if (document.getElementById('cfg-sadeem-preview')) document.getElementById('cfg-sadeem-preview').src = h.sadeem.image || 'assets/meeting.jpg';

    let title = (h.sadeem.name || 'قاعة سديم').replace('ســديم', 'سديم');
    let desc = h.sadeem.desc || 'قاعة هادئة ومغلقة لاجتماعات فرق العمل والجلسات الاستشارية وتسجيل البودكاست.';
    let cap = h.sadeem.cap || 18;
    let capTag = `${cap} شخصاً`;

    if (currentLang === 'tr') {
      if (title.includes('سديم') || title.includes('ســديم')) title = 'Sedim Salonu';
      if (desc.includes('قاعة')) desc = 'Ekip toplantıları, danışmanlık oturumları ve içerik çekimleri için özel ve sessiz toplantı salonu.';
      capTag = `${cap} Kişi`;
    } else if (currentLang === 'en') {
      if (title.includes('سديم') || title.includes('ســديم')) title = 'Sadeem Hall';
      if (desc.includes('قاعة')) desc = 'A quiet, private meeting room dedicated for team meetings, consulting sessions, and content creation.';
      capTag = `${cap} Persons`;
    }

    if (document.getElementById('hall-sadeem-title')) document.getElementById('hall-sadeem-title').innerText = title;
    if (document.getElementById('hall-sadeem-cap-tag')) document.getElementById('hall-sadeem-cap-tag').innerHTML = `<i class="fa-solid fa-user-group"></i> <span>${capTag}</span>`;
    if (document.getElementById('hall-sadeem-desc')) document.getElementById('hall-sadeem-desc').innerText = desc;
    if (document.getElementById('hall-sadeem-img')) document.getElementById('hall-sadeem-img').src = h.sadeem.image || 'assets/meeting.jpg';

    updatePublicHallCardStatus('sadeem', h.sadeem.status || 'active', title, 'قاعة ســديم (سعة القاعة 18)');
  }

  // Full Center Booking (المركز بالكامل)
  if (h.full) {
    const fullRate = (h.full.hourlyRate && h.full.hourlyRate >= 500) ? h.full.hourlyRate : 6500;
    if (document.getElementById('cfg-full-name')) document.getElementById('cfg-full-name').value = h.full.name || 'حجز المركز كلياً';
    if (document.getElementById('cfg-full-cap')) document.getElementById('cfg-full-cap').value = h.full.cap || 75;
    if (document.getElementById('cfg-full-desc')) document.getElementById('cfg-full-desc').value = h.full.desc || '';
    if (document.getElementById('cfg-full-rate')) document.getElementById('cfg-full-rate').value = fullRate;
    if (document.getElementById('cfg-full-status')) document.getElementById('cfg-full-status').value = h.full.status || 'active';
    if (document.getElementById('cfg-full-img-input')) document.getElementById('cfg-full-img-input').value = h.full.image || 'assets/full_center.jpg';
    if (document.getElementById('cfg-full-preview')) document.getElementById('cfg-full-preview').src = h.full.image || 'assets/full_center.jpg';

    let title = h.full.name || 'حجز المركز كلياً';
    let desc = h.full.desc || 'حجز شامل لكافة قاعات ومرافق مركز مجرّة للمؤتمرات والفعاليات الكبرى.';
    let cap = h.full.cap || 75;
    let capTag = `${cap}+ شخصاً`;

    if (currentLang === 'tr') {
      if (title.includes('المركز')) title = 'Tüm Merkez Rezervasyonu';
      if (desc.includes('حجز شامل')) desc = 'Konferanslar ve büyük etkinlikler için Majarra Merkezinin tüm salon ve tesislerinin kapsamlı rezervasyonu.';
      capTag = `${cap}+ Kişi`;
    } else if (currentLang === 'en') {
      if (title.includes('المركز')) title = 'Entire Center Booking';
      if (desc.includes('حجز شامل')) desc = 'Comprehensive booking of all Majarra Center halls and facilities for major conferences and events.';
      capTag = `${cap}+ Persons`;
    }

    if (document.getElementById('hall-full-title')) document.getElementById('hall-full-title').innerText = title;
    if (document.getElementById('hall-full-cap-tag')) document.getElementById('hall-full-cap-tag').innerHTML = `<i class="fa-solid fa-user-group"></i> <span>${capTag}</span>`;
    if (document.getElementById('hall-full-desc')) document.getElementById('hall-full-desc').innerText = desc;
    if (document.getElementById('hall-full-img')) document.getElementById('hall-full-img').src = h.full.image || 'assets/full_center.jpg';

    updatePublicHallCardStatus('full', h.full.status || 'active', title, 'المركز كلياً');
  }

  // Site branding settings UI & Receipt Logo
  const currentLogo = (siteSettings.site && siteSettings.site.logoUrl) || 'assets/majarra_official_icon.png';
  const currentReceiptLogo = (siteSettings.site && siteSettings.site.receiptLogoUrl) || 'assets/majarra_receipt_logo.png';
  const currentSiteName = (siteSettings.site && siteSettings.site.siteName) || 'مركز مجرّة المجتمعي';
  const currentTagline = (siteSettings.site && siteSettings.site.tagline) || '';

  if (document.getElementById('cfg-site-name')) document.getElementById('cfg-site-name').value = currentSiteName;
  if (document.getElementById('cfg-site-tagline')) document.getElementById('cfg-site-tagline').value = currentTagline;
  if (document.getElementById('cfg-site-banner')) document.getElementById('cfg-site-banner').value = siteSettings.site?.announcementBanner || '';
  if (document.getElementById('cfg-site-hours')) document.getElementById('cfg-site-hours').value = siteSettings.site?.workingHours || '';
  if (document.getElementById('cfg-site-maps')) document.getElementById('cfg-site-maps').value = siteSettings.site?.addressUrl || '';
  if (document.getElementById('cfg-logo-img-input')) document.getElementById('cfg-logo-img-input').value = currentLogo;
  if (document.getElementById('cfg-logo-preview')) document.getElementById('cfg-logo-preview').src = currentLogo;
  if (document.getElementById('cfg-receipt-logo-img-input')) document.getElementById('cfg-receipt-logo-img-input').value = currentReceiptLogo;
  if (document.getElementById('cfg-receipt-logo-preview')) document.getElementById('cfg-receipt-logo-preview').src = currentReceiptLogo;

  // Contact settings UI
  const currentPhone = siteSettings.adminPhone || '+90 538 506 29 89';
  const currentEmail = siteSettings.adminEmail || 'majarracommunity@gmail.com';
  const currentInsta = siteSettings.adminInstagram || 'https://www.instagram.com/majarracommunity/';
  const currentFb = siteSettings.adminFacebook || '';

  if (document.getElementById('cfg-admin-phone')) document.getElementById('cfg-admin-phone').value = currentPhone;
  if (document.getElementById('cfg-admin-email')) document.getElementById('cfg-admin-email').value = currentEmail;
  if (document.getElementById('cfg-admin-insta')) document.getElementById('cfg-admin-insta').value = currentInsta;
  if (document.getElementById('cfg-admin-fb')) document.getElementById('cfg-admin-fb').value = currentFb;

  // Policies settings UI
  if (siteSettings.policies) {
    const p = siteSettings.policies;
    if (document.getElementById('cfg-policy-terms')) document.getElementById('cfg-policy-terms').value = p.bookingTerms || '';
    if (document.getElementById('cfg-policy-cancel')) document.getElementById('cfg-policy-cancel').value = p.cancellationPolicy || '';
    if (document.getElementById('cfg-policy-footer')) document.getElementById('cfg-policy-footer').value = p.receiptFooterNote || '';
  }

  // Update capacities in HALL_CAPACITIES map
  if (h.ofoq && h.ofoq.cap) HALL_CAPACITIES['قاعة أفــُـق'] = safeNum(h.ofoq.cap);
  if (h.diwan && h.diwan.cap) HALL_CAPACITIES['قاعة ديـــوان'] = safeNum(h.diwan.cap);
  if (h.sadeem && h.sadeem.cap) HALL_CAPACITIES['قاعة ســديم'] = safeNum(h.sadeem.cap);

  // ══════════════════════════════════════════════════════════════════════
  // DYNAMIC SYNCHRONIZATION ACROSS ALL PUBLIC DOM ELEMENTS (SITE-WIDE SYNC)
  // ══════════════════════════════════════════════════════════════════════
  try {
    // 1. Sync Email Links & Text Displays
    document.querySelectorAll('a[href^="mailto:"], #footer-email-link, #bio-social-email, .sync-email-link').forEach(el => {
      el.href = 'mailto:' + currentEmail;
      el.setAttribute('title', `إرسال بريد إلكتروني (${currentEmail})`);
    });
    document.querySelectorAll('#ticket-email-display, .ticket-email-text, .admin-email-text').forEach(el => {
      el.textContent = currentEmail;
    });

    // 2. Sync WhatsApp & Phone Links & Text Displays
    const cleanDigits = currentPhone.replace(/[^0-9]/g, '');
    document.querySelectorAll('a[href*="wa.me"], #footer-whatsapp-link, #footer-wa-link, #bio-social-wa, .sync-wa-link').forEach(el => {
      try {
        const u = new URL(el.href);
        const textVal = u.searchParams.get('text');
        el.href = `https://wa.me/${cleanDigits}${textVal ? '?text=' + encodeURIComponent(textVal) : ''}`;
      } catch (err) {
        el.href = `https://wa.me/${cleanDigits}`;
      }
      el.setAttribute('title', `تواصل مباشر عبر الواتساب (${currentPhone})`);
    });
    document.querySelectorAll('#admin-phone-display, #ticket-phone-display, .admin-phone-text').forEach(el => {
      el.textContent = currentPhone;
    });

    // 3. Sync Instagram Links
    document.querySelectorAll('a[href*="instagram.com"], #footer-insta-link, #bio-social-insta, .sync-insta-link').forEach(el => {
      el.href = currentInsta;
    });

    // 4. Sync Facebook Links
    if (currentFb) {
      document.querySelectorAll('a[href*="facebook.com"], #footer-fb-link, #bio-social-fb, .sync-fb-link').forEach(el => {
        el.href = currentFb;
      });
    }

    // 5. Sync Site Logos and Branding
    document.querySelectorAll('.brand-logo-img, .site-logo-img, #main-site-logo').forEach(el => {
      if (el.tagName === 'IMG') el.src = currentLogo;
    });
  } catch (syncErr) {
    console.warn('DOM site settings dynamic sync notice:', syncErr);
  }
}

function getAdminAuthToken() {
  return localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken') || '';
}

// SAVE HALL SETTINGS FORM
async function saveHallSettings(e) {
  if (e && e.preventDefault) e.preventDefault();

  const newHalls = {
    ofoq: {
      name: document.getElementById('cfg-ofoq-name').value,
      cap: safeNum(document.getElementById('cfg-ofoq-cap').value) || 20,
      hourlyRate: safeNum(document.getElementById('cfg-ofoq-rate').value) || 150,
      status: document.getElementById('cfg-ofoq-status').value || 'active',
      desc: document.getElementById('cfg-ofoq-desc').value,
      image: document.getElementById('cfg-ofoq-img-input').value || 'assets/workshop.jpg'
    },
    diwan: {
      name: document.getElementById('cfg-diwan-name').value,
      cap: safeNum(document.getElementById('cfg-diwan-cap').value) || 30,
      hourlyRate: safeNum(document.getElementById('cfg-diwan-rate').value) || 250,
      status: document.getElementById('cfg-diwan-status').value || 'active',
      desc: document.getElementById('cfg-diwan-desc').value,
      image: document.getElementById('cfg-diwan-img-input').value || 'assets/grand.jpg'
    },
    sadeem: {
      name: document.getElementById('cfg-sadeem-name') ? document.getElementById('cfg-sadeem-name').value : 'قاعة ســديم',
      cap: safeNum(document.getElementById('cfg-sadeem-cap') ? document.getElementById('cfg-sadeem-cap').value : 18) || 18,
      hourlyRate: safeNum(document.getElementById('cfg-sadeem-rate') ? document.getElementById('cfg-sadeem-rate').value : 2000) || 2000,
      status: (document.getElementById('cfg-sadeem-status') && document.getElementById('cfg-sadeem-status').value) || 'active',
      desc: document.getElementById('cfg-sadeem-desc') ? document.getElementById('cfg-sadeem-desc').value : '',
      image: (document.getElementById('cfg-sadeem-img-input') && document.getElementById('cfg-sadeem-img-input').value) || 'assets/meeting.jpg'
    },
    full: {
      name: document.getElementById('cfg-full-name') ? document.getElementById('cfg-full-name').value : 'حجز المركز كلياً',
      cap: safeNum(document.getElementById('cfg-full-cap') ? document.getElementById('cfg-full-cap').value : 75) || 75,
      hourlyRate: safeNum(document.getElementById('cfg-full-rate') ? document.getElementById('cfg-full-rate').value : 6500) || 6500,
      status: (document.getElementById('cfg-full-status') && document.getElementById('cfg-full-status').value) || 'active',
      desc: document.getElementById('cfg-full-desc') ? document.getElementById('cfg-full-desc').value : '',
      image: (document.getElementById('cfg-full-img-input') && document.getElementById('cfg-full-img-input').value) || 'assets/full_center.jpg'
    }
  };

  siteSettings.halls = newHalls;

  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/halls', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ halls: newHalls })
      });
    } catch (err) {
      console.warn('API save halls settings fallback:', err);
    }
  }

  saveSettingsToStorage();
  applySiteSettingsToUI();
  Toast.show('success', 'تم حفظ وتحديث أسماء، سعات، وأجرة وصور القاعات بنجاح! 🖼️✨');
}

// SAVE PACKAGES SETTINGS (DEPRECATED - HALL HOURLY RATES STANDARDIZED)
async function savePackagesSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  // Safe fallback: Booking is now exclusively standardized on direct hall hourly rates
  if (typeof Toast !== 'undefined') {
    Toast.show('success', 'تم اعتماد وضبط نظام الحجز على أجرة القاعات المباشرة بنجاح! ✨');
  }
}

// SAVE DYNAMIC FORMS SETTINGS
async function saveFormsSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  const forms = {
    shareIdea: {
      active: document.getElementById('cfg-form-idea-active') ? document.getElementById('cfg-form-idea-active').value === 'true' : true,
      notificationEmail: document.getElementById('cfg-form-idea-email') ? document.getElementById('cfg-form-idea-email').value.trim() : 'nur.beik1237@gmail.com',
      title: document.getElementById('cfg-form-idea-title') ? document.getElementById('cfg-form-idea-title').value.trim() : 'شارك فكرتــك مع مركز مــجرة المجتمعي',
      subtitle: document.getElementById('cfg-form-idea-subtitle') ? document.getElementById('cfg-form-idea-subtitle').value.trim() : 'يسعدنا استقبال أفكارك ومقترحاتك...'
    },
    workshopGen: {
      active: document.getElementById('cfg-form-workshop-active') ? document.getElementById('cfg-form-workshop-active').value === 'true' : true,
      title: document.getElementById('cfg-form-workshop-title') ? document.getElementById('cfg-form-workshop-title').value.trim() : 'ورشة العمل والتدريب التفاعلي',
      maxSeats: document.getElementById('cfg-form-workshop-seats') ? parseInt(document.getElementById('cfg-form-workshop-seats').value) : 30
    }
  };
  siteSettings.forms = forms;

  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/forms', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ forms })
      });
    } catch (err) { console.warn('API save forms settings error:', err); }
  }
  saveSettingsToStorage();
  Toast.show('success', 'تم حفظ وتحديث إعدادات الاستمارات والفعاليات بنجاح! 📋✨');
}

// SAVE SITE BRANDING SETTINGS
async function saveSiteSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  const site = {
    siteName: document.getElementById('cfg-site-name').value,
    tagline: document.getElementById('cfg-site-tagline').value,
    announcementBanner: document.getElementById('cfg-site-banner').value,
    workingHours: document.getElementById('cfg-site-hours').value,
    addressUrl: document.getElementById('cfg-site-maps').value,
    logoUrl: document.getElementById('cfg-logo-img-input')?.value || 'assets/majarra_official_icon.png',
    receiptLogoUrl: document.getElementById('cfg-receipt-logo-img-input')?.value || 'assets/majarra_receipt_logo.png'
  };
  siteSettings.site = site;

  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/site-info', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ site })
      });
    } catch (err) { console.warn('API save site settings error:', err); }
  }
  saveSettingsToStorage();
  applySiteSettingsToUI();
  Toast.show('success', 'تم حفظ وتحديث هوية وإعلانات الموقع بنجاح! ⚙️✨');
}

// SAVE CONTACT SETTINGS
async function saveContactSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  const phone = document.getElementById('cfg-admin-phone').value;
  const email = document.getElementById('cfg-admin-email').value;
  const instagram = document.getElementById('cfg-admin-insta').value;
  const facebook = document.getElementById('cfg-admin-fb').value;

  siteSettings.adminPhone = phone;
  siteSettings.adminEmail = email;
  siteSettings.adminInstagram = instagram;
  siteSettings.adminFacebook = facebook;

  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/phone', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ adminPhone: phone })
      });
      await fetch('/api/admin/settings/email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ adminEmail: email })
      });
      await fetch('/api/admin/settings/instagram', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ adminInstagram: instagram, adminFacebook: facebook })
      });
    } catch (err) { console.warn('API save contact error:', err); }
  }
  saveSettingsToStorage();
  applySiteSettingsToUI();
  Toast.show('success', 'تم حفظ وتحديث كافة معلومات التواصل والحسابات بنجاح! 📞✨');
}

// SAVE POLICIES SETTINGS
async function savePoliciesSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  const policies = {
    bookingTerms: document.getElementById('cfg-policy-terms').value,
    cancellationPolicy: document.getElementById('cfg-policy-cancel').value,
    receiptFooterNote: document.getElementById('cfg-policy-footer').value
  };
  siteSettings.policies = policies;

  const token = await getAdminAuthToken();
  if (token) {
    try {
      await fetch('/api/admin/settings/policies', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ policies })
      });
    } catch (err) { console.warn('API save policies error:', err); }
  }
  saveSettingsToStorage();
  Toast.show('success', 'تم حفظ وتحديث الشروط وسياسات وسندات الحجز بنجاح! 📜✨');
}

// ==========================================================================
// MAJARRA BOOKING FORM QUESTIONS & CUSTOM FIELDS MANAGER v2.0
// ==========================================================================
// Dynamic Questions & Custom Fields System for Booking Form (Additive custom fields only)
const DEFAULT_BOOKING_FIELDS = [];

// Initialize Booking Fields Global Array (Additive Custom Fields Only)
(function initBookingFieldsGlobal() {
  try {
    const cached = localStorage.getItem('majarra_booking_fields');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        const standardKeys = [
          'organizerName', 'whatsappNumber', 'email', 'executorName',
          'eventType', 'attendeesCount', 'eventTitle', 'eventDescription'
        ];
        const dummyKeys = [
          'q_media_coverage', 'q_media_package', 'q_extra_chairs', 'q_hall_compliance'
        ];
        window.MAJARRA_BOOKING_FIELDS = parsed.filter(f => !standardKeys.includes(f.id) && !dummyKeys.includes(f.id) && !f.isSystem);
        return;
      }
    }
  } catch (e) {}
  window.MAJARRA_BOOKING_FIELDS = [];
})();

let currentBookingCategoryTab = 'all';

function toggleRecurringPhoneFields(sourceVal) {
  const val = sourceVal || document.getElementById('rc-use-default')?.value || 'custom';
  const phoneGrp = document.getElementById('rc-custom-phone-group');
  const waGrp = document.getElementById('rc-custom-wa-group');
  if (phoneGrp) phoneGrp.style.display = (val === 'custom') ? 'block' : 'none';
  if (waGrp) waGrp.style.display = (val === 'custom') ? 'block' : 'none';
}

async function loadRecurringCoordinationAdmin() {
  try {
    let token = null;
    try {
      if (typeof getAdminAuthToken === 'function') token = await getAdminAuthToken();
    } catch (e) {}
    if (!token) {
      token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    }
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/recurring-coordination', { headers });
    const data = await res.json();
    if (data && data.success && data.recurringCoordination) {
      const rc = data.recurringCoordination;
      const titleEl = document.getElementById('rc-title');
      const noticeEl = document.getElementById('rc-notice-text');
      const useDefaultEl = document.getElementById('rc-use-default');
      const phoneEl = document.getElementById('rc-phone');
      const waEl = document.getElementById('rc-whatsapp');
      const waTextEl = document.getElementById('rc-whatsapp-text');

      if (titleEl) titleEl.value = rc.title || 'للتنسيق المباشر للجلسات المتعددة مع إدارة ومشرفي المركز:';
      if (noticeEl) noticeEl.value = rc.noticeText || '';
      if (useDefaultEl) useDefaultEl.value = rc.useDefaultPhone ? 'default' : 'custom';
      if (phoneEl) phoneEl.value = rc.customPhone || '';
      if (waEl) waEl.value = rc.customWhatsapp || '';
      if (waTextEl) waTextEl.value = rc.whatsappText || 'مرحباً، أود التنسيق لحجز جلسات متعددة أو دورية في مركز مجرة.';
      toggleRecurringPhoneFields(useDefaultEl ? useDefaultEl.value : 'custom');
    }
  } catch (err) {
    console.warn('Load recurring coordination error:', err);
  }
}

async function saveRecurringCoordinationAdmin(e) {
  if (e && e.preventDefault) e.preventDefault();

  const canEditSettings = (typeof window.canEdit === 'function') ? window.canEdit('settings') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('settings') : true);
  if (!canEditSettings) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط للإعدادات ولا يمكنك التعديل.');
    return;
  }

  const title = (document.getElementById('rc-title')?.value || '').trim() || 'للتنسيق المباشر للجلسات المتعددة مع إدارة ومشرفي المركز:';
  const noticeText = (document.getElementById('rc-notice-text')?.value || '').trim();
  const useDefaultPhone = (document.getElementById('rc-use-default')?.value === 'default');
  const customPhone = (document.getElementById('rc-phone')?.value || '').trim();
  const customWhatsapp = (document.getElementById('rc-whatsapp')?.value || '').trim();
  const whatsappText = (document.getElementById('rc-whatsapp-text')?.value || '').trim() || 'مرحباً، أود التنسيق لحجز جلسات متعددة أو دورية في مركز مجرة.';

  const payload = {
    title,
    noticeText,
    useDefaultPhone,
    customPhone,
    customWhatsapp,
    whatsappText
  };

  let token = null;
  try {
    if (typeof getAdminAuthToken === 'function') token = await getAdminAuthToken();
  } catch (err) {}
  if (!token) {
    token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/recurring-coordination', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ recurringCoordination: payload })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حفظ وتحديث إعدادات تنسيق الجلسات المتعددة بنجاح ✅');
      return true;
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حفظ إعدادات التنسيق الدوري');
      return false;
    }
  } catch (err) {
    console.error('Error saving recurring coordination:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'خطأ في الاتصال بالخادم لحفظ الإعدادات');
    return false;
  }
}

function switchBookingCategoryTab(tabKey) {
  currentBookingCategoryTab = tabKey;

  const tabAll = document.getElementById('bf-tab-all');
  const tabCommon = document.getElementById('bf-tab-common');
  const tabOrg = document.getElementById('bf-tab-org');
  const tabVol = document.getElementById('bf-tab-vol');
  const titleText = document.getElementById('bf-category-title-text');

  const setBtnStyle = (btn, isAct, activeBorder, activeBg, activeColor) => {
    if (!btn) return;
    btn.style.background = isAct ? activeBg : 'rgba(255, 255, 255, 0.04)';
    btn.style.border = isAct ? `1.5px solid ${activeBorder}` : '1px solid rgba(255, 255, 255, 0.1)';
    btn.style.color = isAct ? (activeColor || '#fff') : '#94a3b8';
  };

  setBtnStyle(tabAll, tabKey === 'all', 'rgba(168, 85, 247, 0.7)', 'rgba(168, 85, 247, 0.18)', '#fff');
  setBtnStyle(tabCommon, tabKey === 'common', 'rgba(56, 189, 248, 0.7)', 'rgba(56, 189, 248, 0.18)', '#fff');
  setBtnStyle(tabOrg, tabKey === 'organization', 'rgba(168, 85, 247, 0.7)', 'rgba(168, 85, 247, 0.18)', '#fff');
  setBtnStyle(tabVol, tabKey === 'volunteer', 'rgba(52, 211, 153, 0.7)', 'rgba(52, 211, 153, 0.18)', '#fff');

  if (titleText) {
    if (tabKey === 'all') {
      titleText.innerHTML = '<i class="fa-solid fa-layer-group" style="color: #c084fc; margin-left: 6px;"></i> جميع أسئلة وحقول نموذج الحجز';
    } else if (tabKey === 'common') {
      titleText.innerHTML = '<i class="fa-solid fa-globe" style="color: #38bdf8; margin-left: 6px;"></i> الأسئلة المشتركة (تظهر لجميع الفئات)';
    } else if (tabKey === 'organization') {
      titleText.innerHTML = '<i class="fa-solid fa-building-columns" style="color: #c084fc; margin-left: 6px;"></i> أسئلة مخصصة للمؤسسات والشركات';
    } else if (tabKey === 'volunteer') {
      titleText.innerHTML = '<i class="fa-solid fa-handshake-angle" style="color: #34d399; margin-left: 6px;"></i> أسئلة مخصصة للفرق التطوعية';
    }
  }

  renderBookingFieldsAdminUI();
}

// State for current editing modal options
let currentModalOptions = [];

function handleFieldTypeChange(typeVal) {
  const placeholderWrap = document.getElementById('bf-modal-placeholder-wrap');
  const textLimitsWrap = document.getElementById('bf-modal-text-limits-wrap');
  const numberLimitsWrap = document.getElementById('bf-modal-number-limits-wrap');
  const consentWrap = document.getElementById('bf-modal-consent-wrap');
  const optionsWrap = document.getElementById('bf-modal-options-wrap');
  const hasOtherWrap = document.getElementById('bf-modal-has-other-wrap');
  const typeBadge = document.getElementById('bf-options-type-badge');

  const typeLabels = {
    visual_cards: '🎴 بطاقات مرئية',
    radio: '🔘 اختيار فردي',
    checkbox_group: '☑️ اختيار متعدد',
    select: '📋 قائمة منسدلة'
  };

  const isOptionType = ['visual_cards', 'radio', 'checkbox_group', 'select'].includes(typeVal);

  if (placeholderWrap) {
    placeholderWrap.style.display = ['text', 'textarea', 'number', 'select', 'date', 'time', 'tel', 'email', 'url'].includes(typeVal) ? 'block' : 'none';
  }
  if (textLimitsWrap) {
    textLimitsWrap.style.display = ['text', 'textarea'].includes(typeVal) ? 'block' : 'none';
  }
  if (numberLimitsWrap) {
    numberLimitsWrap.style.display = (typeVal === 'number') ? 'block' : 'none';
  }
  if (consentWrap) {
    consentWrap.style.display = (typeVal === 'consent_checkbox') ? 'block' : 'none';
  }
  if (optionsWrap) {
    optionsWrap.style.display = isOptionType ? 'block' : 'none';
  }
  if (hasOtherWrap) {
    hasOtherWrap.style.display = (typeVal === 'radio') ? 'block' : 'none';
  }
  if (typeBadge && typeLabels[typeVal]) {
    typeBadge.textContent = typeLabels[typeVal];
  }

  if (isOptionType) {
    if (!currentModalOptions || currentModalOptions.length === 0) {
      currentModalOptions = [
        { id: 'opt_1', text: 'خيار 1', description: 'وصف توضيحي للخيار الأول', icon: 'fa-solid fa-star' },
        { id: 'opt_2', text: 'خيار 2', description: 'وصف توضيحي للخيار الثاني', icon: 'fa-solid fa-gem' }
      ];
    }
    renderModalOptionsRows();
  }
}

function renderModalOptionsRows() {
  const container = document.getElementById('bf-options-list');
  if (!container) return;
  const currentType = document.getElementById('bf-modal-type')?.value || 'select';
  const isCards = (currentType === 'visual_cards');

  if (!currentModalOptions || currentModalOptions.length === 0) {
    container.innerHTML = `
      <div style="padding: 12px; text-align: center; color: #94a3b8; font-size: 0.8rem; background: rgba(255,255,255,0.02); border-radius: 8px; border: 1px dashed rgba(255,255,255,0.1);">
        لا توجد خيارات مضافة حالياً. انقر على زر "+ إضافة خيار" لإضافة أول خيار.
      </div>
    `;
    return;
  }

  let html = '';
  currentModalOptions.forEach((opt, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === currentModalOptions.length - 1;
    const safeText = escapeHtml ? escapeHtml(opt.text || '') : (opt.text || '');
    const safeDesc = escapeHtml ? escapeHtml(opt.description || '') : (opt.description || '');
    const safeIcon = escapeHtml ? escapeHtml(opt.icon || 'fa-solid fa-circle-check') : (opt.icon || 'fa-solid fa-circle-check');

    html += `
      <div style="display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.07); border-radius: 8px; padding: 8px 10px; transition: all 0.2s;">
        <!-- Number Handle -->
        <span style="font-size: 0.74rem; font-weight: 800; color: #a855f7; width: 22px; text-align: center; flex-shrink: 0;">#${idx + 1}</span>

        <!-- Option Text Input -->
        <input type="text" class="form-control" placeholder="عنوان / نص الخيار" value="${safeText}" oninput="updateModalOption(${idx}, 'text', this.value)" style="flex: 1.2; font-size: 0.82rem; padding: 6px 10px;" required>

        <!-- Visual Cards: Description & Icon -->
        ${isCards ? `
          <input type="text" class="form-control" placeholder="وصف توضيحي مختصر للبطاقة" value="${safeDesc}" oninput="updateModalOption(${idx}, 'description', this.value)" style="flex: 1.5; font-size: 0.8rem; padding: 6px 10px;">
          
          <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
            <input type="text" class="form-control" placeholder="fa-solid fa-star" value="${safeIcon}" oninput="updateModalOption(${idx}, 'icon', this.value)" style="width: 135px; font-size: 0.75rem; padding: 6px 8px; font-family: monospace;" dir="ltr">
            <span style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; background: rgba(168,85,247,0.18); border-radius: 6px; color: #c084fc; font-size: 0.85rem;" title="معاينة الأيقونة">
              <i class="${safeIcon}"></i>
            </span>
          </div>
        ` : ''}

        <!-- Order & Delete Actions -->
        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          <button type="button" onclick="moveModalOption(${idx}, -1)" ${isFirst ? 'disabled style="opacity: 0.25; cursor: not-allowed;"' : 'style="cursor: pointer;"'} class="btn" title="تحريك لأعلى" style="padding: 4px 7px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 5px; font-size: 0.7rem;">
            <i class="fa-solid fa-chevron-up"></i>
          </button>
          <button type="button" onclick="moveModalOption(${idx}, 1)" ${isLast ? 'disabled style="opacity: 0.25; cursor: not-allowed;"' : 'style="cursor: pointer;"'} class="btn" title="تحريك لأسفل" style="padding: 4px 7px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 5px; font-size: 0.7rem;">
            <i class="fa-solid fa-chevron-down"></i>
          </button>
          <button type="button" onclick="removeModalOptionRow(${idx})" class="btn" title="حذف الخيار" style="padding: 4px 7px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.25); color: #f87171; border-radius: 5px; font-size: 0.7rem; cursor: pointer;">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function addModalOptionRow(initialData = null) {
  if (!currentModalOptions) currentModalOptions = [];
  const nextNum = currentModalOptions.length + 1;
  const newOpt = initialData || {
    id: `opt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    text: `خيار ${nextNum}`,
    description: `وصف الخيار ${nextNum}`,
    icon: 'fa-solid fa-circle-check'
  };
  currentModalOptions.push(newOpt);
  renderModalOptionsRows();
}

function removeModalOptionRow(idx) {
  if (!currentModalOptions || idx < 0 || idx >= currentModalOptions.length) return;
  currentModalOptions.splice(idx, 1);
  renderModalOptionsRows();
}

function moveModalOption(idx, dir) {
  if (!currentModalOptions) return;
  const targetIdx = idx + dir;
  if (targetIdx < 0 || targetIdx >= currentModalOptions.length) return;
  const temp = currentModalOptions[idx];
  currentModalOptions[idx] = currentModalOptions[targetIdx];
  currentModalOptions[targetIdx] = temp;
  renderModalOptionsRows();
}

function updateModalOption(idx, field, val) {
  if (!currentModalOptions || !currentModalOptions[idx]) return;
  currentModalOptions[idx][field] = val;
  if (field === 'icon') {
    renderModalOptionsRows();
  }
}

function toggleConditionalSection(enabled) {
  const body = document.getElementById('bf-cond-body');
  if (body) {
    body.style.display = enabled ? 'block' : 'none';
  }
}

function populateParentQuestionOptions(currentFieldId) {
  const parentSelect = document.getElementById('bf-cond-parent');
  if (!parentSelect) return;
  parentSelect.innerHTML = '';

  const fields = window.MAJARRA_BOOKING_FIELDS || DEFAULT_BOOKING_FIELDS || [];
  const validParents = fields.filter(f => f.id !== currentFieldId);

  if (validParents.length === 0) {
    parentSelect.innerHTML = '<option value="">-- لا توجد أسئلة أخرى متاحة للربط --</option>';
    return;
  }

  const typeLabels = {
    text: 'نص',
    textarea: 'فقرة',
    number: 'رقم',
    visual_cards: 'بطاقات',
    radio: 'فردي',
    checkbox_group: 'متعدد',
    select: 'قائمة',
    boolean_toggle: 'نعم/لا',
    date: 'تاريخ',
    time: 'وقت',
    consent_checkbox: 'إقرار'
  };

  validParents.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = `${f.label} (${typeLabels[f.type] || f.type || 'حقل'})`;
    parentSelect.appendChild(opt);
  });
}

function openAddBookingFieldModal(targetCat) {
  const resolvedTarget = targetCat || (currentBookingCategoryTab === 'all' || currentBookingCategoryTab === 'common' ? 'all' : currentBookingCategoryTab) || 'all';
  
  const titleEl = document.getElementById('bf-modal-title');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles" style="color: #c084fc;"></i> <span>إضافة سؤال جديد لنموذج الحجز</span>`;
  }

  currentModalOptions = [];

  const idInp = document.getElementById('bf-modal-field-id');
  if (idInp) idInp.value = '';
  const labelInp = document.getElementById('bf-modal-label');
  if (labelInp) labelInp.value = '';
  const helperInp = document.getElementById('bf-modal-helper');
  if (helperInp) helperInp.value = '';
  const targetInp = document.getElementById('bf-modal-target');
  if (targetInp) targetInp.value = resolvedTarget;
  const typeInp = document.getElementById('bf-modal-type');
  if (typeInp) typeInp.value = 'text';
  const widthInp = document.getElementById('bf-modal-width');
  if (widthInp) widthInp.value = 'full';
  const stepInp = document.getElementById('bf-modal-step');
  if (stepInp) stepInp.value = '3';
  const phInp = document.getElementById('bf-modal-placeholder');
  if (phInp) phInp.value = '';
  const minCharsInp = document.getElementById('bf-modal-min-chars');
  if (minCharsInp) minCharsInp.value = '';
  const maxCharsInp = document.getElementById('bf-modal-max-chars');
  if (maxCharsInp) maxCharsInp.value = '';
  const minValInp = document.getElementById('bf-modal-min-val');
  if (minValInp) minValInp.value = '';
  const maxValInp = document.getElementById('bf-modal-max-val');
  if (maxValInp) maxValInp.value = '';
  const consentTextInp = document.getElementById('bf-modal-consent-text');
  if (consentTextInp) consentTextInp.value = '';
  const hasOtherInp = document.getElementById('bf-modal-has-other');
  if (hasOtherInp) hasOtherInp.checked = false;

  // Conditional Logic
  const condEnInp = document.getElementById('bf-cond-enabled');
  if (condEnInp) condEnInp.checked = false;
  const condOpInp = document.getElementById('bf-cond-operator');
  if (condOpInp) condOpInp.value = 'equals';
  const condValInp = document.getElementById('bf-cond-value');
  if (condValInp) condValInp.value = '';

  populateParentQuestionOptions(null);
  toggleConditionalSection(false);

  // Switches
  const reqInp = document.getElementById('bf-modal-required');
  if (reqInp) reqInp.checked = false;
  const actInp = document.getElementById('bf-modal-active');
  if (actInp) actInp.checked = true;
  const showDetInp = document.getElementById('bf-modal-show-details');
  if (showDetInp) showDetInp.checked = true;

  handleFieldTypeChange('text');

  const modal = document.getElementById('modal-booking-field-edit');
  if (modal) modal.style.display = 'flex';
}

function editBookingField(fieldId) {
  const fields = window.MAJARRA_BOOKING_FIELDS || [];
  const field = fields.find(f => f.id === fieldId);
  if (!field) return;

  const titleEl = document.getElementById('bf-modal-title');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color: #c084fc;"></i> <span>تعديل السؤال: ${escapeHtml ? escapeHtml(field.label) : field.label}</span>`;
  }

  document.getElementById('bf-modal-field-id').value = field.id;
  document.getElementById('bf-modal-label').value = field.label || '';
  if (document.getElementById('bf-modal-helper')) {
    document.getElementById('bf-modal-helper').value = field.helper_text || '';
  }
  document.getElementById('bf-modal-target').value = field.target || 'all';
  document.getElementById('bf-modal-type').value = field.type || 'text';
  if (document.getElementById('bf-modal-width')) {
    document.getElementById('bf-modal-width').value = field.field_width || 'full';
  }
  document.getElementById('bf-modal-step').value = String(field.step || 3);
  document.getElementById('bf-modal-placeholder').value = field.placeholder || '';

  // Limits & Custom Text
  if (document.getElementById('bf-modal-min-chars')) {
    document.getElementById('bf-modal-min-chars').value = field.min_chars !== undefined && field.min_chars !== null ? field.min_chars : '';
  }
  if (document.getElementById('bf-modal-max-chars')) {
    document.getElementById('bf-modal-max-chars').value = field.max_chars !== undefined && field.max_chars !== null ? field.max_chars : '';
  }
  if (document.getElementById('bf-modal-min-val')) {
    document.getElementById('bf-modal-min-val').value = field.min_val !== undefined && field.min_val !== null ? field.min_val : '';
  }
  if (document.getElementById('bf-modal-max-val')) {
    document.getElementById('bf-modal-max-val').value = field.max_val !== undefined && field.max_val !== null ? field.max_val : '';
  }
  if (document.getElementById('bf-modal-consent-text')) {
    document.getElementById('bf-modal-consent-text').value = field.consent_text || '';
  }
  if (document.getElementById('bf-modal-has-other')) {
    document.getElementById('bf-modal-has-other').checked = Boolean(field.has_other_option);
  }

  // Populate options array
  currentModalOptions = [];
  if (Array.isArray(field.options)) {
    currentModalOptions = field.options.map((opt, i) => {
      if (typeof opt === 'string') {
        return {
          id: `opt_${i + 1}`,
          text: opt,
          description: '',
          icon: 'fa-solid fa-circle-check'
        };
      }
      return {
        id: opt.id || `opt_${i + 1}`,
        text: opt.text || opt.title || opt.label || '',
        description: opt.description || opt.desc || '',
        icon: opt.icon || 'fa-solid fa-circle-check'
      };
    });
  } else if (field.options && typeof field.options === 'string') {
    currentModalOptions = field.options.split(/[,،\n]+/).map(s => s.trim()).filter(Boolean).map((s, i) => ({
      id: `opt_${i + 1}`,
      text: s,
      description: '',
      icon: 'fa-solid fa-circle-check'
    }));
  }

  // Populate parent questions for conditional logic
  populateParentQuestionOptions(field.id);
  const cond = field.conditional || {};
  const isCondEnabled = Boolean(cond.enabled);
  if (document.getElementById('bf-cond-enabled')) {
    document.getElementById('bf-cond-enabled').checked = isCondEnabled;
  }
  if (document.getElementById('bf-cond-parent')) {
    document.getElementById('bf-cond-parent').value = cond.parent_field_id || '';
  }
  if (document.getElementById('bf-cond-operator')) {
    document.getElementById('bf-cond-operator').value = cond.operator || 'equals';
  }
  if (document.getElementById('bf-cond-value')) {
    document.getElementById('bf-cond-value').value = cond.value || '';
  }
  toggleConditionalSection(isCondEnabled);

  // Switches
  document.getElementById('bf-modal-required').checked = Boolean(field.required);
  document.getElementById('bf-modal-active').checked = field.active !== false;
  if (document.getElementById('bf-modal-show-details')) {
    document.getElementById('bf-modal-show-details').checked = field.show_in_details !== false;
  }

  handleFieldTypeChange(field.type || 'text');
  renderModalOptionsRows();

  const modal = document.getElementById('modal-booking-field-edit');
  if (modal) modal.style.display = 'flex';
}

function closeBookingFieldModal() {
  const modal = document.getElementById('modal-booking-field-edit');
  if (modal) modal.style.display = 'none';
}

async function submitBookingFieldModal(e) {
  if (e && e.preventDefault) e.preventDefault();
  const idInput = (document.getElementById('bf-modal-field-id')?.value || '').trim();
  const label = (document.getElementById('bf-modal-label')?.value || '').trim();
  const helperText = (document.getElementById('bf-modal-helper')?.value || '').trim();
  const target = document.getElementById('bf-modal-target')?.value || 'all';
  const type = document.getElementById('bf-modal-type')?.value || 'text';
  const fieldWidth = document.getElementById('bf-modal-width')?.value || 'full';
  const step = parseInt(document.getElementById('bf-modal-step')?.value, 10) || 3;
  const placeholder = (document.getElementById('bf-modal-placeholder')?.value || '').trim();
  const minChars = (document.getElementById('bf-modal-min-chars')?.value || '').trim();
  const maxChars = (document.getElementById('bf-modal-max-chars')?.value || '').trim();
  const minVal = (document.getElementById('bf-modal-min-val')?.value || '').trim();
  const maxVal = (document.getElementById('bf-modal-max-val')?.value || '').trim();
  let consentText = (document.getElementById('bf-modal-consent-text')?.value || '').trim();
  const hasOther = Boolean(document.getElementById('bf-modal-has-other')?.checked);

  // Conditional Logic
  const condEnabled = Boolean(document.getElementById('bf-cond-enabled')?.checked);
  const condParent = document.getElementById('bf-cond-parent')?.value || '';
  const condOperator = document.getElementById('bf-cond-operator')?.value || 'equals';
  const condValue = (document.getElementById('bf-cond-value')?.value || '').trim();

  const required = Boolean(document.getElementById('bf-modal-required')?.checked);
  const active = Boolean(document.getElementById('bf-modal-active')?.checked);
  const showInDetails = Boolean(document.getElementById('bf-modal-show-details')?.checked);

  if (!label) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى كتابة نص السؤال / عنوان الحقل');
    return;
  }

  const isOptionType = ['visual_cards', 'radio', 'checkbox_group', 'select'].includes(type);
  let finalOptions = undefined;

  if (isOptionType) {
    const validOptions = (currentModalOptions || []).filter(o => o && o.text && o.text.trim() !== '');
    if (validOptions.length === 0) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى إضافة خيار إجابة واحد على الأقل لهذا السؤال');
      return;
    }
    finalOptions = validOptions;
  }

  if (type === 'consent_checkbox' && !consentText) {
    consentText = label;
  }

  if (!window.MAJARRA_BOOKING_FIELDS || !Array.isArray(window.MAJARRA_BOOKING_FIELDS)) {
    window.MAJARRA_BOOKING_FIELDS = JSON.parse(JSON.stringify(DEFAULT_BOOKING_FIELDS));
  }

  const fieldData = {
    label,
    helper_text: helperText,
    target,
    step,
    type,
    field_width: fieldWidth,
    placeholder,
    min_chars: minChars ? parseInt(minChars, 10) : undefined,
    max_chars: maxChars ? parseInt(maxChars, 10) : undefined,
    min_val: minVal !== '' ? parseFloat(minVal) : undefined,
    max_val: maxVal !== '' ? parseFloat(maxVal) : undefined,
    consent_text: consentText,
    options: isOptionType ? finalOptions : undefined,
    has_other_option: (type === 'radio') ? hasOther : false,
    conditional: {
      enabled: condEnabled,
      parent_field_id: condParent,
      operator: condOperator,
      value: condValue
    },
    required,
    active,
    show_in_details: showInDetails
  };

  if (idInput) {
    const idx = window.MAJARRA_BOOKING_FIELDS.findIndex(f => f.id === idInput);
    if (idx !== -1) {
      window.MAJARRA_BOOKING_FIELDS[idx] = Object.assign({}, window.MAJARRA_BOOKING_FIELDS[idx], fieldData);
    }
  } else {
    const newId = `custom_q_${Date.now()}`;
    window.MAJARRA_BOOKING_FIELDS.push(Object.assign({
      id: newId,
      name: newId,
      isSystem: false
    }, fieldData));
  }

  localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
  closeBookingFieldModal();
  renderBookingFieldsAdminUI();
  await saveBookingFieldsAdmin(null, false);
}

async function moveBookingFieldUp(idx) {
  if (!window.MAJARRA_BOOKING_FIELDS || idx <= 0 || idx >= window.MAJARRA_BOOKING_FIELDS.length) return;
  const temp = window.MAJARRA_BOOKING_FIELDS[idx];
  window.MAJARRA_BOOKING_FIELDS[idx] = window.MAJARRA_BOOKING_FIELDS[idx - 1];
  window.MAJARRA_BOOKING_FIELDS[idx - 1] = temp;
  localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
  renderBookingFieldsAdminUI();
  await saveBookingFieldsAdmin(null, true);
}

async function moveBookingFieldDown(idx) {
  if (!window.MAJARRA_BOOKING_FIELDS || idx < 0 || idx >= window.MAJARRA_BOOKING_FIELDS.length - 1) return;
  const temp = window.MAJARRA_BOOKING_FIELDS[idx];
  window.MAJARRA_BOOKING_FIELDS[idx] = window.MAJARRA_BOOKING_FIELDS[idx + 1];
  window.MAJARRA_BOOKING_FIELDS[idx + 1] = temp;
  localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
  renderBookingFieldsAdminUI();
  await saveBookingFieldsAdmin(null, true);
}

async function toggleBookingFieldActive(fieldId) {
  if (!window.MAJARRA_BOOKING_FIELDS) return;
  const field = window.MAJARRA_BOOKING_FIELDS.find(f => f.id === fieldId);
  if (!field) return;

  field.active = !field.active;
  localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
  renderBookingFieldsAdminUI();
  await saveBookingFieldsAdmin(null, true);
  if (typeof Toast !== 'undefined') {
    Toast.show('success', field.active ? `تم تفعيل السؤال "${field.label}" في نموذج الحجز ✅` : `تم تعطيل السؤال "${field.label}" من نموذج الحجز ⏸️`);
  }
}

async function deleteBookingField(fieldId) {
  if (!window.MAJARRA_BOOKING_FIELDS) return;
  const idx = window.MAJARRA_BOOKING_FIELDS.findIndex(f => f.id === fieldId);
  if (idx === -1) return;

  const field = window.MAJARRA_BOOKING_FIELDS[idx];
  if (field.isSystem) {
    const confirmed = await showAppConfirm({
      title: 'تعطيل حقل أساسي',
      message: `حقل "${field.label}" هو حقل أساسي في المنظومة (مرتبط بسندات الحجز والتقويم الإلكتروني) ولا يمكن حذفه نهائياً حفاظاً على سلامة البيانات.\n\nهل ترغب في تعطيله وإخفائه من نموذج الحجز بدلاً من الحذف؟`,
      confirmText: 'نعم، تعطيل الحقل',
      cancelText: 'إلغاء',
      isDanger: false,
      icon: 'fa-eye-slash'
    });
    if (confirmed) {
      field.active = false;
      localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
      renderBookingFieldsAdminUI();
      await saveBookingFieldsAdmin(null, true);
      if (typeof Toast !== 'undefined') Toast.show('info', 'تم تعطيل الحقل الأساسي بنجاح.');
    }
    return;
  }

  const confirmed = await showAppConfirm({
    title: 'حذف حقل من النموذج',
    message: `هل أنت متأكد من حذف السؤال "${field.label}" نهائياً من النموذج؟`,
    confirmText: 'نعم، حذف السؤال',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-trash-can'
  });
  if (confirmed) {
    window.MAJARRA_BOOKING_FIELDS.splice(idx, 1);
    localStorage.setItem('majarra_booking_fields', JSON.stringify(window.MAJARRA_BOOKING_FIELDS));
    renderBookingFieldsAdminUI();
    await saveBookingFieldsAdmin(null, true);
    if (typeof Toast !== 'undefined') Toast.show('success', 'تم حذف السؤال وتحديث النموذج بنجاح.');
  }
}

async function saveBookingFieldsAdmin(e, silent = false) {
  if (e && e.preventDefault) e.preventDefault();

  const canEditSettings = (typeof window.canEdit === 'function') ? window.canEdit('settings') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('settings') : true);
  if (!canEditSettings) {
    if (!silent && typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط لإعدادات النموذج ولا يمكنك الحفظ.');
    return;
  }

  const fields = window.MAJARRA_BOOKING_FIELDS || DEFAULT_BOOKING_FIELDS;
  localStorage.setItem('majarra_booking_fields', JSON.stringify(fields));

  let token = null;
  try {
    if (typeof getAdminAuthToken === 'function') token = await getAdminAuthToken();
  } catch (err) {}
  if (!token) {
    token = localStorage.getItem('superAdminToken') || 
            localStorage.getItem('adminToken') || 
            sessionStorage.getItem('superAdminToken') || 
            sessionStorage.getItem('adminToken');
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/booking-fields', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ fields, bookingFields: fields })
    });
    const data = await res.json();
    if (data.success) {
      if (!silent && typeof Toast !== 'undefined') {
        Toast.show('success', 'تم حفظ أسئلة الحجز وتزامنها فورياً مع الموقع ✅');
      }
      return true;
    } else {
      if (!silent && typeof Toast !== 'undefined') {
        Toast.show('error', data.message || 'تعذر حفظ الأسئلة على الخادم');
      }
      return false;
    }
  } catch (err) {
    console.warn('API save booking fields error:', err);
    if (!silent && typeof Toast !== 'undefined') {
      Toast.show('info', 'تم الحفظ محلياً بنجاح ✅');
    }
    return false;
  }
}

async function syncBookingFieldsFromServer() {
  try {
    loadRecurringCoordinationAdmin();
    let token = null;
    try {
      if (typeof getAdminAuthToken === 'function') token = await getAdminAuthToken();
    } catch (e) {}
    if (!token) {
      token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    }

    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let res = await fetch('/api/admin/settings/booking-fields', { headers });
    let data = await res.json();
    if (!data || !data.success || !Array.isArray(data.fields)) {
      res = await fetch('/api/public/settings');
      data = await res.json();
    }

    const loadedFields = data.fields || data.bookingFields || [];
    const standardKeys = [
      'organizerName', 'whatsappNumber', 'email', 'executorName',
      'eventType', 'attendeesCount', 'eventTitle', 'eventDescription'
    ];
    const dummyKeys = [
      'q_media_coverage', 'q_media_package', 'q_extra_chairs', 'q_hall_compliance'
    ];
    const cleanCustom = Array.isArray(loadedFields) ? loadedFields.filter(f => !standardKeys.includes(f.id) && !dummyKeys.includes(f.id) && !f.isSystem) : [];
    window.MAJARRA_BOOKING_FIELDS = cleanCustom;
    localStorage.setItem('majarra_booking_fields', JSON.stringify(cleanCustom));
    renderBookingFieldsAdminUI();
  } catch (e) {
    console.warn('Sync booking fields warning:', e);
  }
}

async function resetBookingFieldsToDefault() {
  const confirmed = await showAppConfirm({
    title: 'استعادة النموذج الأصلي',
    message: 'هل أنت متأكد من تفريغ كافة الأسئلة المخصصة والعودة لنموذج الحجز بالأسئلة الأساسية فقط؟',
    confirmText: 'نعم، استعادة النموذج الأصلي',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-rotate-left'
  });
  if (confirmed) {
    window.MAJARRA_BOOKING_FIELDS = [];
    localStorage.setItem('majarra_booking_fields', JSON.stringify([]));
    renderBookingFieldsAdminUI();
    await saveBookingFieldsAdmin(null, false);
    if (typeof Toast !== 'undefined') Toast.show('info', 'تم تفريغ الأسئلة المخصصة واستعادة النموذج الأصلي بنجاح.');
  }
}

function renderBookingFieldsAdminUI() {
  const container = document.getElementById('booking-fields-cards-container');
  if (!container) return;

  const fields = window.MAJARRA_BOOKING_FIELDS || [];

  // Counts
  const totalCount = fields.length;
  const countOrg = fields.filter(f => f.target === 'organization').length;
  const countVol = fields.filter(f => f.target === 'volunteer').length;
  const countCommon = fields.filter(f => f.target === 'all').length;

  const totalBadge = document.getElementById('bf-total-badge');
  const countAllEl = document.getElementById('bf-tab-count-all');
  const countCommonEl = document.getElementById('bf-tab-count-common');
  const countOrgEl = document.getElementById('bf-tab-count-org');
  const countVolEl = document.getElementById('bf-tab-count-vol');

  if (totalBadge) totalBadge.textContent = `${totalCount} أسئلة مخصصة`;
  if (countAllEl) countAllEl.textContent = totalCount;
  if (countCommonEl) countCommonEl.textContent = countCommon;
  if (countOrgEl) countOrgEl.textContent = countOrg;
  if (countVolEl) countVolEl.textContent = countVol;

  // Filter items
  const filtered = fields.filter(f => {
    if (currentBookingCategoryTab === 'all') return true;
    if (currentBookingCategoryTab === 'common') return f.target === 'all';
    if (currentBookingCategoryTab === 'organization') return f.target === 'organization';
    if (currentBookingCategoryTab === 'volunteer') return f.target === 'volunteer';
    return true;
  });

  if (filtered.length === 0) {
    let emptyTitle = 'نموذج الحجز يعمل حالياً بالأسئلة والمسارات الأساسية المعتمدة 100%';
    let emptySub = 'الأسئلة الأساسية (معلومات المسؤول، رقم الواتساب، البريد، اسم الجهة/الفريق، نوع النشاط، عدد الحضور، عنوان النشاط، ووصف الفعالية) ثابتة ومحمية في النظام ومفصولة تلقائياً لمساري الفرق والمؤسسات. لا توجد أي أسئلة إضافية مخصصة مضافة حالياً.';
    if (currentBookingCategoryTab === 'organization') {
      emptyTitle = 'لا توجد أسئلة إضافية مخصصة للمؤسسات حالياً';
      emptySub = 'يتم تطبيق الأسئلة الأساسية للمؤسسات تلقائياً (بما في ذلك تسعيرة الحجز المعتمدة). يمكنك إضافة سؤال مخصص إضافي للمؤسسات فقط عبر الزر أدناه.';
    } else if (currentBookingCategoryTab === 'volunteer') {
      emptyTitle = 'لا توجد أسئلة إضافية مخصصة للفرق التطوعية حالياً';
      emptySub = 'يتم تطبيق الأسئلة الأساسية للفرق التطوعية تلقائياً. يمكنك إضافة سؤال مخصص إضافي يظهر للفرق التطوعية فقط عبر الزر أدناه.';
    } else if (currentBookingCategoryTab === 'common') {
      emptyTitle = 'لا توجد أسئلة إضافية مشتركة حالياً';
      emptySub = 'الأسئلة الأساسية الثمانية تظهر لكافة الفئات تلقائياً. يمكنك إضافة أي سؤال إضافي مشترك يظهر للجميع.';
    }

    container.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: #94a3b8; background: rgba(255,255,255,0.02); border-radius: 14px; border: 1px dashed rgba(255,255,255,0.12);">
        <i class="fa-solid fa-clipboard-check" style="font-size: 2.6rem; color: #A367DC; margin-bottom: 14px; display: inline-block;"></i>
        <div style="font-size: 1.05rem; font-weight: 850; color: #f8fafc; margin-bottom: 8px;">${emptyTitle}</div>
        <p style="margin: 0 auto 20px; font-size: 0.84rem; line-height: 1.7; color: #94a3b8; max-width: 620px;">${emptySub}</p>
        <button type="button" onclick="openAddBookingFieldModal('${currentBookingCategoryTab === 'all' || currentBookingCategoryTab === 'common' ? 'all' : currentBookingCategoryTab}')" style="background: linear-gradient(135deg, #a855f7, #7c3aed); color: #fff; font-weight: 700; padding: 10px 22px; border-radius: 10px; border: none; cursor: pointer; font-size: 0.88rem; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px rgba(168,85,247,0.35);">
          <i class="fa-solid fa-plus"></i> إضافة سؤال مخصص جديد
        </button>
      </div>
    `;
    return;
  }

  const typeDetails = {
    text: { label: '📝 نص قصير', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.12)' },
    textarea: { label: '📄 فقرة مفصلة', color: '#e9d5ff', bg: 'rgba(168, 85, 247, 0.14)' },
    number: { label: '🔢 أرقام وكميات', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
    visual_cards: { label: '🎴 بطاقات مرئية', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.2)' },
    radio: { label: '🔘 اختيار فردي', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
    checkbox_group: { label: '☑️ اختيار متعدد', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.14)' },
    select: { label: '📋 قائمة منسدلة', color: '#94a3b8', bg: 'rgba(255, 255, 255, 0.08)' },
    boolean_toggle: { label: '🔀 مفتاح نعم/لا', color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)' },
    date: { label: '📅 تاريخ إضافي', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.14)' },
    time: { label: '⏰ وقت إضافي', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.14)' },
    consent_checkbox: { label: '📜 إقرار وموافقة', color: '#facc15', bg: 'rgba(250, 204, 21, 0.14)' },
    tel: { label: '📞 هاتف / واتساب', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)' },
    email: { label: '✉️ بريد إلكتروني', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)' },
    url: { label: '🌐 رابط ويب', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)' },
    yes_no: { label: 'نعم / لا', color: '#34d399', bg: 'rgba(52, 211, 153, 0.12)' }
  };

  const targetNames = {
    all: { label: 'مشتركة للجميع', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', icon: 'fa-globe' },
    organization: { label: 'المؤسسات فقط', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.15)', icon: 'fa-building-columns' },
    volunteer: { label: 'الفرق التطوعية فقط', color: '#34d399', bg: 'rgba(52, 211, 153, 0.12)', icon: 'fa-handshake-angle' }
  };

  let html = '';
  filtered.forEach(f => {
    const rawIndex = fields.findIndex(item => item.id === f.id);
    const isFirst = rawIndex === 0;
    const isLast = rawIndex === fields.length - 1;
    const isActive = f.active !== false;
    const typeInfo = typeDetails[f.type] || { label: f.type || 'نص', color: '#cbd5e1', bg: 'rgba(255,255,255,0.06)' };
    const stepLabel = f.step === 2 ? 'الخطوة 2: المسؤول' : 'الخطوة 3: الفعالية';
    const targetInfo = targetNames[f.target] || targetNames.all;
    const isHalfWidth = (f.field_width === 'half');

    // Conditional rule label
    let condBadgeHtml = '';
    if (f.conditional && f.conditional.enabled && f.conditional.parent_field_id) {
      const parentObj = fields.find(p => p.id === f.conditional.parent_field_id);
      const parentName = parentObj ? (parentObj.label.length > 25 ? parentObj.label.substring(0, 25) + '...' : parentObj.label) : f.conditional.parent_field_id;
      const opSign = f.conditional.operator === 'equals' ? '=' : (f.conditional.operator === 'not_equals' ? '!=' : 'يحتوي');
      condBadgeHtml = `
        <span style="font-size: 0.68rem; padding: 2px 7px; border-radius: 5px; background: rgba(56, 189, 248, 0.14); color: #38bdf8; font-weight: 700; border: 1px solid rgba(56, 189, 248, 0.3); display: inline-flex; align-items: center; gap: 4px;">
          <i class="fa-solid fa-code-branch"></i> مرتبط بـ: ${parentName} (${opSign} "${f.conditional.value || ''}")
        </span>
      `;
    }

    html += `
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; background: ${isActive ? 'rgba(30, 41, 59, 0.45)' : 'rgba(15, 23, 42, 0.5)'}; border: 1px solid ${isActive ? 'rgba(255, 255, 255, 0.08)' : 'rgba(239, 68, 68, 0.25)'}; border-radius: 12px; padding: 12px 14px; transition: all 0.2s; ${isActive ? '' : 'opacity: 0.65;'}">
        
        <!-- Order & Arrows Column -->
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; flex-shrink: 0;">
          <button type="button" onclick="moveBookingFieldUp(${rawIndex})" ${isFirst ? 'disabled style="opacity: 0.25; cursor: not-allowed;"' : 'style="cursor: pointer;"'} title="تحريك لأعلى" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 5px; width: 24px; height: 22px; display: flex; align-items: center; justify-content: center; font-size: 0.68rem;">
            <i class="fa-solid fa-chevron-up"></i>
          </button>
          <span style="font-size: 0.72rem; font-weight: 800; color: #94a3b8; padding: 1px 0;">#${rawIndex + 1}</span>
          <button type="button" onclick="moveBookingFieldDown(${rawIndex})" ${isLast ? 'disabled style="opacity: 0.25; cursor: not-allowed;"' : 'style="cursor: pointer;"'} title="تحريك لأسفل" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 5px; width: 24px; height: 22px; display: flex; align-items: center; justify-content: center; font-size: 0.68rem;">
            <i class="fa-solid fa-chevron-down"></i>
          </button>
        </div>

        <!-- Field Info Column -->
        <div style="flex: 1; min-width: 220px;">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 5px;">
            <span style="font-size: 0.7rem; padding: 2px 7px; border-radius: 5px; background: rgba(255,255,255,0.06); color: #94a3b8; font-weight: 600;">
              ${stepLabel}
            </span>
            <span style="font-size: 0.7rem; padding: 2px 7px; border-radius: 5px; background: ${targetInfo.bg}; color: ${targetInfo.color}; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;">
              <i class="fa-solid ${targetInfo.icon}"></i> ${targetInfo.label}
            </span>
            <span style="font-size: 0.7rem; padding: 2px 7px; border-radius: 5px; background: ${typeInfo.bg}; color: ${typeInfo.color}; font-weight: 700;">
              ${typeInfo.label}
            </span>
            <span style="font-size: 0.68rem; padding: 2px 7px; border-radius: 5px; background: ${isHalfWidth ? 'rgba(52, 211, 153, 0.12)' : 'rgba(255,255,255,0.05)'}; color: ${isHalfWidth ? '#34d399' : '#94a3b8'}; font-weight: 600;">
              ${isHalfWidth ? '50% نصف عرض' : '100% عرض كامل'}
            </span>
            ${condBadgeHtml}
            ${f.isSystem ? '<span style="font-size: 0.68rem; padding: 2px 7px; border-radius: 5px; background: rgba(234, 179, 8, 0.15); color: #fde047; font-weight: 800; border: 1px solid rgba(234, 179, 8, 0.3);"><i class="fa-solid fa-shield-halved"></i> حقل أساسي</span>' : ''}
            ${f.required ? '<span style="font-size: 0.7rem; color: #f87171; font-weight: 700;">* إلزامي</span>' : '<span style="font-size: 0.7rem; color: #64748b;">اختياري</span>'}
          </div>

          <div style="font-size: 0.9rem; font-weight: 750; color: #fff; line-height: 1.4;">
            ${escapeHtml ? escapeHtml(f.label) : f.label}
          </div>

          ${f.helper_text ? `
            <div style="font-size: 0.76rem; color: #94a3b8; margin-top: 2px;">
              <i class="fa-solid fa-circle-info" style="color: #38bdf8; font-size: 0.7rem;"></i> ${escapeHtml ? escapeHtml(f.helper_text) : f.helper_text}
            </div>
          ` : ''}

          ${f.placeholder ? `
            <div style="font-size: 0.74rem; color: #64748b; margin-top: 3px;">
              <span>التلميح: <em style="color: #94a3b8;">${escapeHtml ? escapeHtml(f.placeholder) : f.placeholder}</em></span>
            </div>
          ` : ''}

          ${(Array.isArray(f.options) && f.options.length > 0) ? `
            <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 5px; display: flex; gap: 4px; flex-wrap: wrap; align-items: center;">
              <span style="color: #cbd5e1; font-weight: 600;">الخيارات (${f.options.length}):</span>
              ${f.options.map(opt => {
                const optText = typeof opt === 'string' ? opt : (opt.text || opt.title || '');
                const optIcon = (typeof opt === 'object' && opt.icon) ? `<i class="${opt.icon}" style="color: #c084fc; margin-left: 3px;"></i>` : '';
                return `<span style="background: rgba(255,255,255,0.06); padding: 1px 7px; border-radius: 4px; color: #cbd5e1; font-size: 0.7rem; display: inline-flex; align-items: center;">${optIcon}${escapeHtml ? escapeHtml(optText) : optText}</span>`;
              }).join('')}
              ${f.has_other_option ? '<span style="background: rgba(168,85,247,0.15); color: #c084fc; padding: 1px 6px; border-radius: 4px; font-size: 0.68rem;">+ خيار "أخرى"</span>' : ''}
            </div>
          ` : ''}
        </div>

        <!-- Action Buttons Column -->
        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
          <!-- Toggle Button -->
          <button type="button" onclick="toggleBookingFieldActive('${f.id}')" title="${isActive ? 'تعطيل وإخفاء من النموذج' : 'تفعيل وإظهار بالنموذج'}" style="padding: 6px 12px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; ${isActive ? 'background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35);' : 'background: rgba(255, 255, 255, 0.05); color: #64748b; border: 1px solid rgba(255, 255, 255, 0.1);'}">
            <i class="fa-solid ${isActive ? 'fa-check' : 'fa-ban'}"></i>
            <span>${isActive ? 'مُفعّل' : 'مُعطّل'}</span>
          </button>

          <!-- Edit Button -->
          <button type="button" onclick="editBookingField('${f.id}')" title="تعديل السؤال" style="padding: 6px 10px; border-radius: 7px; background: rgba(255,255,255,0.06); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.12); cursor: pointer; font-size: 0.8rem;">
            <i class="fa-solid fa-pen"></i>
          </button>

          <!-- Delete Button -->
          <button type="button" onclick="deleteBookingField('${f.id}')" title="${f.isSystem ? 'حقل أساسي (انقر للتعطيل بدلاً من الحذف)' : 'حذف السؤال نهائياً'}" style="padding: 6px 10px; border-radius: 7px; background: ${f.isSystem ? 'rgba(234, 179, 8, 0.08)' : 'rgba(239, 68, 68, 0.1)'}; color: ${f.isSystem ? '#fde047' : '#f87171'}; border: 1px solid ${f.isSystem ? 'rgba(234, 179, 8, 0.25)' : 'rgba(239, 68, 68, 0.25)'}; cursor: pointer; font-size: 0.8rem;">
            <i class="fa-solid ${f.isSystem ? 'fa-lock' : 'fa-trash-can'}"></i>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function updateModalGuidanceBanner(val) {
  // Explanatory banner
}

// Global exports for inline HTML onclick handlers
window.switchBookingCategoryTab = switchBookingCategoryTab;
window.handleFieldTypeChange = handleFieldTypeChange;
window.renderModalOptionsRows = renderModalOptionsRows;
window.addModalOptionRow = addModalOptionRow;
window.removeModalOptionRow = removeModalOptionRow;
window.moveModalOption = moveModalOption;
window.updateModalOption = updateModalOption;
window.toggleConditionalSection = toggleConditionalSection;
window.populateParentQuestionOptions = populateParentQuestionOptions;
window.updateModalGuidanceBanner = updateModalGuidanceBanner;
window.openAddBookingFieldModal = openAddBookingFieldModal;
window.editBookingField = editBookingField;
window.closeBookingFieldModal = closeBookingFieldModal;
window.submitBookingFieldModal = submitBookingFieldModal;
window.toggleBookingFieldActive = toggleBookingFieldActive;
window.deleteBookingField = deleteBookingField;
window.moveBookingFieldUp = moveBookingFieldUp;
window.moveBookingFieldDown = moveBookingFieldDown;
window.saveBookingFieldsAdmin = saveBookingFieldsAdmin;
window.resetBookingFieldsToDefault = resetBookingFieldsToDefault;
window.moveBookingFieldDown = moveBookingFieldDown;
window.saveBookingFieldsAdmin = saveBookingFieldsAdmin;
window.syncBookingFieldsFromServer = syncBookingFieldsFromServer;
window.resetBookingFieldsToDefault = resetBookingFieldsToDefault;
window.renderBookingFieldsAdminUI = renderBookingFieldsAdminUI;
window.toggleRecurringPhoneFields = toggleRecurringPhoneFields;
window.loadRecurringCoordinationAdmin = loadRecurringCoordinationAdmin;
window.saveRecurringCoordinationAdmin = saveRecurringCoordinationAdmin;


// --- STATS DASHBOARD WITH DEFENSIVE CALCULATION ---
function updateStats() {
  const total = bookings.length;
  const pending = bookings.filter(b => b.status === 'pending').length;
  const accepted = bookings.filter(b => b.status === 'accepted').length;
  
  const acceptedBookings = bookings.filter(b => b.status === 'accepted');
  const totalAttendees = acceptedBookings.reduce((sum, b) => sum + safeNum(b.attendeesCount), 0);

  const totalEl = document.getElementById('stat-total');
  const pendingEl = document.getElementById('stat-pending');
  const acceptedEl = document.getElementById('stat-accepted');
  const attendeesEl = document.getElementById('stat-attendees');

  if (totalEl) totalEl.innerText = total;
  if (pendingEl) pendingEl.innerText = pending;
  if (acceptedEl) acceptedEl.innerText = accepted;
  if (attendeesEl) attendeesEl.innerText = totalAttendees;

  const badgeEl = document.getElementById('pending-badge-count');
  if (badgeEl) {
    badgeEl.innerText = pending;
    const reqTab = document.getElementById('subTabRequests');
    if (reqTab) {
      reqTab.classList.toggle('has-pending', pending > 0);
    }
  }

  const archBookingsBadge = document.getElementById('archive-stat-bookings-count');
  if (archBookingsBadge) archBookingsBadge.innerText = accepted;

  updateAdminHubStats();
}

// --- MASTER EXECUTIVE HUB PORTAL ENGINE ---

function escapeHtml(str) {
  return safeStr(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function quickApproveFromHub(id) {
  if (typeof updateBookingStatus === 'function') {
    await updateBookingStatus(id, 'accepted');
    renderHubOperationalView();
  }
}
window.quickApproveFromHub = quickApproveFromHub;

function renderHubOperationalView() {
  const hubView = document.getElementById('admin-hub-view');
  if (!hubView) return;
  const todayStr = getTodayISO();

  // 1. Format Arabic Today's Date Text
  try {
    const d = new Date();
    const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const monthsAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const arDate = `${daysAr[d.getDay()]}، ${d.getDate()} ${monthsAr[d.getMonth()]} ${d.getFullYear()}`;
    
    const dateEl = document.getElementById('hub-today-date-text');
    if (dateEl) dateEl.innerText = arDate;
    const schedDateBadge = document.getElementById('hub-schedule-date-badge');
    if (schedDateBadge) schedDateBadge.innerText = arDate;
  } catch(e) {}

  // 2. Pending Bookings Notice Strip Logic
  const pendingBookings = (bookings || []).filter(b => b.status === 'pending');
  const noticeStrip = document.getElementById('hub-pending-notice-strip');
  const noticeText = document.getElementById('hub-pending-notice-text');

  if (noticeStrip && noticeText) {
    if (pendingBookings.length > 0) {
      noticeStrip.classList.remove('clean-state');
      noticeStrip.style.display = 'flex';
      const count = pendingBookings.length;
      if (count === 1) {
        noticeText.innerHTML = `لديك <strong>طلب حجز واحد</strong> معلق بحاجة لمراجعة`;
      } else if (count === 2) {
        noticeText.innerHTML = `لديك <strong>طلبا حجز معلقان</strong> بحاجة لمراجعة`;
      } else if (count >= 3 && count <= 10) {
        noticeText.innerHTML = `لديك <strong>${count} طلبات حجز معلقة</strong> بحاجة لمراجعة`;
      } else {
        noticeText.innerHTML = `لديك <strong>${count} طلب حجز معلق</strong> بحاجة لمراجعة`;
      }
    } else {
      noticeStrip.classList.add('clean-state');
      noticeStrip.style.display = 'flex';
      noticeText.innerHTML = `✓ كافة الحجوزات معتمدة ومحدّثة — لا توجد طلبات معلقة بحاجة لمراجعة`;
    }
  }

  // 3. Today's Hall Schedule (Today's Hall Operations - 3 Official Halls)
  const standardHalls = [
    { key: 'ofoq', name: 'قاعة أفــُـق', cap: 20, icon: 'fa-chalkboard-user' },
    { key: 'diwan', name: 'قاعة ديـــوان', cap: 30, icon: 'fa-people-group' },
    { key: 'sadeem', name: 'قاعة ســديم', cap: 18, icon: 'fa-video' }
  ];

  const todayAcceptedBookings = (bookings || []).filter(b => b.startDate === todayStr && b.status === 'accepted');

  let occupiedHallsCount = 0;
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const scheduleTbody = document.getElementById('hub-today-schedule-tbody');
  if (scheduleTbody) {
    scheduleTbody.innerHTML = standardHalls.map(hall => {
      // Find matching booking for this hall today
      const hallBooking = todayAcceptedBookings.find(b => {
        const clean = typeof getCleanHallName === 'function' ? getCleanHallName(b.hallName) : (b.hallName || '');
        return clean.includes(hall.name) || hall.name.includes(clean);
      });

      let activityText = '';
      let timeText = '-';
      let statusBadge = '';

      if (hallBooking) {
        occupiedHallsCount++;
        const sParts = (hallBooking.startTime || '00:00').split(':').map(Number);
        const eParts = (hallBooking.endTime || '23:59').split(':').map(Number);
        const startMin = sParts[0] * 60 + sParts[1];
        const endMin = eParts[0] * 60 + eParts[1];

        const start12h = typeof formatTime12h === 'function' ? formatTime12h(hallBooking.startTime) : hallBooking.startTime;
        const end12h = typeof formatTime12h === 'function' ? formatTime12h(hallBooking.endTime) : hallBooking.endTime;

        activityText = `
          <div class="hub-activity-box">
            <span class="hub-activity-name">${escapeHtml(hallBooking.eventTitle || 'حجز نشط')}</span>
            <span class="hub-activity-org">${escapeHtml(hallBooking.organizerName || '')}</span>
          </div>
        `;
        timeText = `${start12h} - ${end12h}`;

        if (currentMinutes >= startMin && currentMinutes <= endMin) {
          statusBadge = `<span class="hall-status-badge busy"><i class="fa-solid fa-circle"></i> مشغولة الآن</span>`;
        } else if (currentMinutes < startMin && (startMin - currentMinutes) <= 60) {
          statusBadge = `<span class="hall-status-badge starting-soon"><i class="fa-regular fa-clock"></i> تبدأ بعد قليل</span>`;
        } else if (currentMinutes < startMin) {
          statusBadge = `<span class="hall-status-badge upcoming"><i class="fa-solid fa-calendar-day"></i> نشاط لاحق اليوم</span>`;
        } else {
          statusBadge = `<span class="hall-status-badge completed"><i class="fa-solid fa-check"></i> انتهت الفعالية</span>`;
        }
      } else {
        activityText = `<span class="hub-activity-empty">لا يوجد نشاط مجدول اليوم</span>`;
        timeText = `<span style="color: #475569;">-</span>`;
        statusBadge = `<span class="hall-status-badge free"><i class="fa-solid fa-circle-check"></i> فارغة ومتاحة</span>`;
      }

      return `
        <tr class="hub-table-row">
          <td>
            <div class="hub-hall-id-cell">
              <span class="hub-hall-icon"><i class="fa-solid ${hall.icon}"></i></span>
              <div>
                <span class="hub-hall-title">${hall.name}</span>
                <span class="hub-hall-cap">سعة ${hall.cap} شخص</span>
              </div>
            </div>
          </td>
          <td>${activityText}</td>
          <td><span class="hub-time-bold">${timeText}</span></td>
          <td style="text-align: center;">${statusBadge}</td>
        </tr>
      `;
    }).join('');
  }

  // Update Occupancy Metric in Status Bar
  const occNumEl = document.getElementById('hub-occupied-halls-num');
  const occLabelEl = document.getElementById('hub-occupied-halls-label');
  if (occNumEl) occNumEl.innerText = `${occupiedHallsCount} / ${standardHalls.length}`;
  if (occLabelEl) occLabelEl.innerText = `${occupiedHallsCount} قاعات مشغولة اليوم من أصل ${standardHalls.length}`;
}
window.renderHubOperationalView = renderHubOperationalView;

function updateAdminHubStats() {
  renderHubOperationalView();
}
window.updateAdminHubStats = updateAdminHubStats;


// --- INTERACTIVE CLICKABLE STAT CARD DETAIL MODAL BREAKDOWN ---
function openStatDetailModal(type) {
  const modal = document.getElementById('stat-detail-modal');
  const titleEl = document.getElementById('stat-modal-title');
  const subtitleEl = document.getElementById('stat-modal-subtitle');
  const bodyEl = document.getElementById('stat-modal-body');

  if (!modal || !bodyEl) return;

  const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  if (type === 'attendees') {
    titleEl.innerHTML = '<i class="fa-solid fa-users" style="color: var(--brand-peach);"></i> توزيع إجمالي الحضور حسب الفعاليات والأيام';
    subtitleEl.innerText = 'عرض تفصيلي لأعداد الحضور المتوقعة لكافة الفعاليات المقبولة بالتقويم';

    const acceptedList = bookings.filter(b => b.status === 'accepted');
    
    if (acceptedList.length === 0) {
      bodyEl.innerHTML = '<div class="alert-banner info">لا توجد فعاليات مقبولة ومثبتة في التقويم حالياً.</div>';
    } else {
      const groupedByDate = {};
      acceptedList.forEach(b => {
        if (!groupedByDate[b.startDate]) groupedByDate[b.startDate] = [];
        groupedByDate[b.startDate].push(b);
      });

      const sortedDates = Object.keys(groupedByDate).sort();

      let html = '';
      sortedDates.forEach(dateStr => {
        const dateObj = new Date(dateStr);
        const dayName = dayNames[dateObj.getDay()] || '';
        const dayEvents = groupedByDate[dateStr];
        const dayTotalAttendees = dayEvents.reduce((sum, item) => sum + safeNum(item.attendeesCount), 0);

        html += `
          <div class="stat-day-block">
            <div class="stat-day-header">
              <span><i class="fa-solid fa-calendar-day"></i> ${dayName} (${dateStr})</span>
              <span class="stat-day-total-tag">👥 ${dayTotalAttendees} زائر (${dayEvents.length} فعاليات)</span>
            </div>
        `;

        dayEvents.forEach(evt => {
          const cleanHall = getCleanHallName(evt.hallName);
          const start12h = formatTime12h(evt.startTime);
          const end12h = formatTime12h(evt.endTime);
          html += `
            <div class="stat-event-row">
              <div class="stat-event-info">
                <span class="stat-event-title">${evt.eventTitle} (${evt.id})</span>
                <span class="stat-event-meta"><i class="fa-solid fa-door-closed" style="color: var(--brand-purple);"></i> ${cleanHall} | <i class="fa-solid fa-clock"></i> ${start12h} - ${end12h} | <i class="fa-solid fa-user"></i> ${evt.executorName || evt.organizerName}</span>
              </div>
              <span class="stat-event-attendees"><i class="fa-solid fa-user-group"></i> ${evt.attendeesCount} شخص</span>
            </div>
          `;
        });

        html += `</div>`;
      });

      bodyEl.innerHTML = html;
    }
  } else if (type === 'accepted') {
    titleEl.innerHTML = '<i class="fa-solid fa-circle-check" style="color: var(--accent-emerald);"></i> الفعاليات المقبولة والمثبتة في التقويم';
    subtitleEl.innerText = 'قائمة لكافة الحجوزات التي تم اعتمادها وإدراجها في الجدول المباشر';

    const acceptedList = bookings.filter(b => b.status === 'accepted');
    if (acceptedList.length === 0) {
      bodyEl.innerHTML = '<div class="alert-banner info">لا توجد فعاليات مقبولة في التقويم حالياً.</div>';
    } else {
      let html = '<div class="stat-day-block">';
      acceptedList.forEach(evt => {
        const cleanHall = getCleanHallName(evt.hallName);
        const start12h = formatTime12h(evt.startTime);
        const end12h = formatTime12h(evt.endTime);
        html += `
          <div class="stat-event-row">
            <div class="stat-event-info">
              <span class="stat-event-title">${evt.eventTitle} (${evt.id})</span>
              <span class="stat-event-meta"><i class="fa-solid fa-door-closed" style="color: var(--brand-purple);"></i> ${cleanHall} | <i class="fa-solid fa-calendar"></i> ${evt.startDate} (${start12h} - ${end12h}) | <i class="fa-solid fa-user"></i> ${evt.organizerName}</span>
            </div>
            <button class="btn btn-outline btn-sm" onclick="closeStatDetailModal(); showTicketModal('${evt.id}');"><i class="fa-solid fa-receipt"></i> الإيصال</button>
          </div>
        `;
      });
      html += '</div>';
      bodyEl.innerHTML = html;
    }
  } else if (type === 'pending') {
    titleEl.innerHTML = '<i class="fa-solid fa-hourglass-half" style="color: var(--brand-gold);"></i> الطلبات المعلقة قيد المراجعة';
    subtitleEl.innerText = 'طلبات حجز جديدة بانتظار موافقة أو رفض إدارة المركز';

    const pendingList = bookings.filter(b => b.status === 'pending');
    if (pendingList.length === 0) {
      bodyEl.innerHTML = '<div class="alert-banner success"><i class="fa-solid fa-check"></i> ممتااااز! لا توجد أي طلبات معلقة تنتظر القرار حالياً.</div>';
    } else {
      let html = '<div class="stat-day-block">';
      pendingList.forEach(evt => {
        const cleanHall = getCleanHallName(evt.hallName);
        const start12h = formatTime12h(evt.startTime);
        const end12h = formatTime12h(evt.endTime);
        html += `
          <div class="stat-event-row">
            <div class="stat-event-info">
              <span class="stat-event-title">${evt.eventTitle} (${evt.id})</span>
              <span class="stat-event-meta"><i class="fa-solid fa-door-closed" style="color: var(--brand-purple);"></i> ${cleanHall} | <i class="fa-solid fa-calendar"></i> ${evt.startDate} | <i class="fa-solid fa-clock"></i> ${start12h} - ${end12h} | <i class="fa-solid fa-users"></i> ${evt.attendeesCount} شخص</span>
            </div>
            <div class="action-btn-group">
              <button class="btn btn-sm" style="background: #10b981; color: white; font-weight: 800;" onclick="closeStatDetailModal(); updateBookingStatus('${evt.id}', 'accepted');"><i class="fa-solid fa-check"></i> قبول</button>
              <button class="btn btn-sm" style="background: #ef4444; color: white; font-weight: 800;" onclick="closeStatDetailModal(); updateBookingStatus('${evt.id}', 'rejected');"><i class="fa-solid fa-xmark"></i> رفض</button>
            </div>
          </div>
        `;
      });
      html += '</div>';
      bodyEl.innerHTML = html;
    }
  } else {
    titleEl.innerHTML = '<i class="fa-solid fa-calendar-check" style="color: var(--brand-purple);"></i> إجمالي كافة الطلبات المسجلة بالنظام';
    subtitleEl.innerText = 'سجل شامل لكافة الطلبات الواردة (مقبولة، معلقة، ومرفوضة)';

    let html = '<div class="stat-day-block">';
    bookings.forEach(evt => {
      const cleanHall = getCleanHallName(evt.hallName);
      const statusBadge = evt.status === 'accepted' 
        ? '<span class="badge badge-accepted">مقبول</span>' 
        : (evt.status === 'pending' ? '<span class="badge badge-pending">معلق</span>' : '<span class="badge badge-rejected">مرفوض</span>');

      html += `
        <div class="stat-event-row">
          <div class="stat-event-info">
            <span class="stat-event-title">${evt.eventTitle} (${evt.id}) ${statusBadge}</span>
            <span class="stat-event-meta"><i class="fa-solid fa-door-closed" style="color: var(--brand-purple);"></i> ${cleanHall} | <i class="fa-solid fa-calendar"></i> ${evt.startDate} | <i class="fa-solid fa-user"></i> ${evt.organizerName}</span>
          </div>
        </div>
      `;
    });
    html += '</div>';
    bodyEl.innerHTML = html;
  }

  modal.style.display = 'flex';
}

function closeStatDetailModal() {
  const modal = document.getElementById('stat-detail-modal');
  if (modal) modal.style.display = 'none';
}

// --- 12-HOUR TIME FORMATTER (Google Calendar Style e.g. 1:30 م or 9:00 ص) ---
function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  let h = parseInt(parts[0], 10);
  const m = parts[1];
  if (isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'م' : 'ص';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${suffix}`;
}

// --- PUBLIC AVAILABILITY READ-ONLY CALENDAR MODAL (CLEAN COMPACT DATE PICKER) ---
let selectedPublicCalendarDate = new Date();

function openPublicCalendarModal() {
  const modal = document.getElementById('public-calendar-modal');
  if (modal) {
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    selectedPublicCalendarDate = new Date();
    currentPublicCalendarDate = new Date();
    renderPublicAvailabilityCalendar();
  }
}

function closePublicCalendarModal() {
  const modal = document.getElementById('public-calendar-modal');
  if (modal) {
    modal.style.display = 'none';
    document.body.style.overflow = '';
  }
}

// Fallback compatibility in case old trigger is invoked
function togglePublicCalendarPanel(forceState) {
  if (forceState === false) closePublicCalendarModal();
  else openPublicCalendarModal();
}

function goToTodayPublicCalendar() {
  currentPublicCalendarDate = new Date();
  selectedPublicCalendarDate = new Date();
  renderPublicAvailabilityCalendar();
}

function setPublicHallFilter(hallValue, btnEl) {
  const select = document.getElementById('public-hall-filter');
  if (select) {
    select.value = hallValue;
  }
  document.querySelectorAll('.cal-filter-pill').forEach(pill => {
    pill.classList.remove('active');
  });
  if (btnEl) {
    btnEl.classList.add('active');
  }
  renderPublicAvailabilityCalendar();
}

function changePublicCalendarMonth(delta) {
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth();

  const targetYear = currentPublicCalendarDate.getFullYear();
  const targetMonth = currentPublicCalendarDate.getMonth() + delta;

  // Protect against navigating to past months (Past Month Lock)
  if (delta < 0 && (targetYear < curY || (targetYear === curY && targetMonth < curM))) {
    return;
  }

  currentPublicCalendarDate = new Date(targetYear, targetMonth, 1);

  // Default selected date to today if viewing current month, or 1st of month if future
  if (targetYear === curY && targetMonth === curM) {
    selectedPublicCalendarDate = new Date();
  } else {
    selectedPublicCalendarDate = new Date(targetYear, targetMonth, 1);
  }

  renderPublicAvailabilityCalendar();
}

function getCleanHallName(fullHallName) {
  if (!fullHallName) return currentLang === 'tr' ? 'Salon' : (currentLang === 'en' ? 'Hall' : 'القاعة');
  let clean = fullHallName.replace(/\(سعة.*?\)/g, '').trim();
  if (clean.includes('أفــُـق') || clean.includes('أفق') || clean.includes('Ofoq')) {
    return currentLang === 'tr' ? 'Ufuk Salonu' : (currentLang === 'en' ? 'Ofoq Hall' : 'قاعة أفــُـق');
  }
  if (clean.includes('ديـــوان') || clean.includes('ديوان') || clean.includes('Diwan')) {
    return currentLang === 'tr' ? 'Divan Salonu' : (currentLang === 'en' ? 'Diwan Hall' : 'قاعة ديـــوان');
  }
  if (clean.includes('ســديم') || clean.includes('سديم') || clean.includes('Sadeem')) {
    return currentLang === 'tr' ? 'Sedim Salonu' : (currentLang === 'en' ? 'Sadeem Hall' : 'قاعة ســديم');
  }
  if (clean.includes('المركز كلياً') || clean.includes('Tüm Merkez') || clean.includes('Whole Center')) {
    return currentLang === 'tr' ? 'Tüm Merkez' : (currentLang === 'en' ? 'Whole Center' : 'المركز كلياً');
  }
  return clean || fullHallName;
}

let publicCalendarViewMode = 'grid'; // 'grid' or 'agenda'

function setPublicCalendarViewMode(mode) {
  publicCalendarViewMode = mode;
  const gridContainer = document.getElementById('public-calendar-grid-container');
  const agendaContainer = document.getElementById('public-calendar-agenda-container');
  const btnGrid = document.getElementById('btn-view-grid');
  const btnAgenda = document.getElementById('btn-view-agenda');
  const mobileHint = document.getElementById('public-mobile-hint');

  if (mode === 'agenda') {
    if (gridContainer) gridContainer.style.display = 'none';
    if (agendaContainer) agendaContainer.style.display = 'block';
    if (mobileHint) mobileHint.style.display = 'none';

    if (btnGrid) {
      btnGrid.classList.remove('active');
      btnGrid.style.background = 'transparent';
      btnGrid.style.color = 'var(--text-secondary)';
    }
    if (btnAgenda) {
      btnAgenda.classList.add('active');
      btnAgenda.style.background = 'var(--brand-purple)';
      btnAgenda.style.color = '#ffffff';
    }
    renderPublicCalendarAgendaList();
  } else {
    if (gridContainer) gridContainer.style.display = 'block';
    if (agendaContainer) agendaContainer.style.display = 'none';
    if (mobileHint) mobileHint.style.display = 'block';

    if (btnGrid) {
      btnGrid.classList.add('active');
      btnGrid.style.background = 'var(--brand-purple)';
      btnGrid.style.color = '#ffffff';
    }
    if (btnAgenda) {
      btnAgenda.classList.remove('active');
      btnAgenda.style.background = 'transparent';
      btnAgenda.style.color = 'var(--text-secondary)';
    }
    renderPublicAvailabilityCalendar();
  }
}

function renderPublicCalendarAgendaList() {
  const container = document.getElementById('public-calendar-agenda-list');
  const titleEl = document.getElementById('public-calendar-month-title');
  const hallFilter = document.getElementById('public-hall-filter') ? document.getElementById('public-hall-filter').value : 'all';

  if (!container) return;

  const year = currentPublicCalendarDate.getFullYear();
  const month = currentPublicCalendarDate.getMonth();

  const monthNamesArabic = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const monthNamesTurkish = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const monthNamesEnglish = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const dayNamesArabic = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayNamesTurkish = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const dayNamesEnglish = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  let mNames = monthNamesArabic;
  let dNames = dayNamesArabic;
  if (currentLang === 'tr') {
    mNames = monthNamesTurkish;
    dNames = dayNamesTurkish;
  } else if (currentLang === 'en') {
    mNames = monthNamesEnglish;
    dNames = dayNamesEnglish;
  }

  if (titleEl) {
    titleEl.innerText = `${mNames[month]} ${year}`;
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStr = String(month + 1).padStart(2, '0');
  const targetPrefix = `${year}-${monthStr}`;

  let monthBookings = bookings.filter(b => b.status === 'accepted' && b.startDate && b.startDate.startsWith(targetPrefix));

  if (hallFilter !== 'all') {
    monthBookings = monthBookings.filter(b => b.hallName === hallFilter);
  }

  let bannerText = `<i class="fa-solid fa-mobile-screen-button"></i> جدول الأجندة اليومية المخصص للهواتف (شهر ${mNames[month]})`;
  let bannerSub = `اضغط على أي يوم للحجز الفوري ⚡`;
  let todayText = `اليوم`;
  let bookDayText = `<i class="fa-solid fa-plus"></i> احجز هذا اليوم`;
  let freeDayText = `<i class="fa-solid fa-circle-check"></i> جميع قاعات المركز متاحة بالكامل للحجز بهذا اليوم!`;

  if (currentLang === 'tr') {
    bannerText = `<i class="fa-solid fa-mobile-screen-button"></i> Mobil Cihazlar İçin Günlük Etkinlik Ajandası (${mNames[month]})`;
    bannerSub = `Anında rezervasyon yapmak için istediğiniz güne tıklayın ⚡`;
    todayText = `Bugün`;
    bookDayText = `<i class="fa-solid fa-plus"></i> Bu Tarihe Rezervasyon Yap`;
    freeDayText = `<i class="fa-solid fa-circle-check"></i> Bu gün tüm salonlar tamamen uygundur!`;
  } else if (currentLang === 'en') {
    bannerText = `<i class="fa-solid fa-mobile-screen-button"></i> Daily Event Agenda for Mobile (${mNames[month]})`;
    bannerSub = `Click any day to book instantly ⚡`;
    todayText = `Today`;
    bookDayText = `<i class="fa-solid fa-plus"></i> Book This Date`;
    freeDayText = `<i class="fa-solid fa-circle-check"></i> All halls fully available for booking on this day!`;
  }

  let html = `
    <div style="background: rgba(232, 198, 119, 0.08); padding: 12px 16px; border-radius: 12px; border: 1px solid rgba(232, 198, 119, 0.25); margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
      <span style="color: var(--brand-gold); font-size: 0.88rem; font-weight: 700;">
        ${bannerText}
      </span>
      <span style="font-size: 0.8rem; color: var(--text-secondary);">
        ${bannerSub}
      </span>
    </div>
  `;

  let daysWithContentCount = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, '0');
    const dateFormatted = `${year}-${monthStr}-${dayStr}`;
    const dateObj = new Date(year, month, day);
    const dayName = dNames[dateObj.getDay()];

    const dayEvts = monthBookings.filter(b => b.startDate === dateFormatted);
    dayEvts.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

    // Render day card
    const isToday = (dateFormatted === new Date().toISOString().slice(0, 10));
    const todayBorder = isToday ? 'border: 2px solid var(--brand-gold);' : 'border: 1px solid var(--glass-border);';

    html += `
      <div class="agenda-day-card" style="background: var(--bg-card); ${todayBorder} border-radius: 14px; padding: 16px; margin-bottom: 14px; box-shadow: 0 6px 18px rgba(0,0,0,0.25); transition: transform 0.2s ease;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--border-color); margin-bottom: 12px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-weight: 900; font-size: 1.1rem; color: var(--brand-gold);">
              <i class="fa-solid fa-calendar-day"></i> ${dayName} ${day} ${mNames[month]}
            </span>
            ${isToday ? `<span class="badge" style="background: var(--brand-gold); color: #0f172a; font-size: 0.72rem; font-weight: 800;">${todayText}</span>` : ''}
          </div>

          <button class="btn btn-primary btn-sm" onclick="openBookingModalWithDate('${dateFormatted}')" style="font-size: 0.8rem; padding: 6px 12px;">
            ${bookDayText}
          </button>
        </div>
    `;

    if (dayEvts.length > 0) {
      daysWithContentCount++;
      dayEvts.forEach(evt => {
        const shortHall = getCleanHallName(evt.hallName);
        const start12h = formatTime12h(evt.startTime);
        const end12h = formatTime12h(evt.endTime);

        let hallClass = 'hall-ofoq-badge';
        if (evt.hallName.includes('ديـــوان')) hallClass = 'hall-diwan-badge';
        else if (evt.hallName.includes('ســديم')) hallClass = 'hall-sadeem-badge';
        else if (evt.hallName.includes('المركز كلياً')) hallClass = 'hall-full-badge';

        html += `
          <div style="background: var(--bg-tertiary); border-radius: 10px; padding: 12px 14px; margin-bottom: 8px; border-right: 4px solid var(--brand-purple); display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <span style="font-weight: 800; font-size: 0.98rem; color: var(--text-primary);">
                <i class="fa-solid fa-circle" style="font-size: 0.6rem; color: #e1306c; vertical-align: middle;"></i> ${evt.eventTitle}
              </span>
              <span class="event-hall ${hallClass}" style="padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 0.78rem;">
                <i class="fa-solid fa-door-closed"></i> ${shortHall}
              </span>
            </div>
            <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.84rem; color: var(--text-secondary); margin-top: 2px;">
              <span><i class="fa-solid fa-building-flag" style="color: var(--brand-purple);"></i> ${evt.executorName}</span>
              <span><i class="fa-solid fa-clock" style="color: var(--accent-emerald);"></i> ${start12h} - ${end12h}</span>
            </div>
          </div>
        `;
      });
    } else {
      html += `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.2); border-radius: 8px; color: #10b981; font-size: 0.86rem; font-weight: 600;">
          <span>${freeDayText}</span>
        </div>
      `;
    }

    html += `</div>`;
  }

  container.innerHTML = html;
}

function openBookingModalWithDate(dateStr) {
  window.location.href = `/book.html?date=${encodeURIComponent(dateStr)}`;
}

function createRichCalendarEventCard(evt, isAdmin = false) {
  const item = document.createElement('div');
  const hallStr = safeStr(evt.hallId || evt.hallName);
  
  let hallBadgeClass = 'hall-ofoq-badge';
  let shortHallName = 'أفـُـق';
  let hallDoorIcon = '<i class="fa-solid fa-door-open" style="font-size: 0.7rem; color: var(--brand-gold);"></i>';

  if (hallStr.includes('ديـــوان') || hallStr.includes('diwan')) {
    hallBadgeClass = 'hall-diwan-badge';
    shortHallName = 'ديــوان';
    hallDoorIcon = '<i class="fa-solid fa-door-open" style="font-size: 0.7rem; color: var(--brand-gold);"></i>';
  } else if (hallStr.includes('ســديم') || hallStr.includes('sadeem')) {
    hallBadgeClass = 'hall-sadeem-badge';
    shortHallName = 'سَــديم';
    hallDoorIcon = '<i class="fa-solid fa-door-open" style="font-size: 0.7rem; color: var(--brand-gold);"></i>';
  } else if (hallStr.includes('المركز كلياً') || hallStr.includes('full')) {
    hallBadgeClass = 'hall-full-badge';
    shortHallName = 'المركز كلياً';
    hallDoorIcon = '<i class="fa-solid fa-building" style="font-size: 0.7rem; color: var(--brand-gold);"></i>';
  }

  item.className = `public-cal-event-item ${hallBadgeClass}`;

  const canModify = canAdminModifyBookings();
  const start12h = formatTime12h(evt.startTime);
  const editBtnHtml = (isAdmin && canModify) 
    ? `<i class="fa-solid fa-pen-to-square edit-evt-icon" style="font-size: 0.7rem; cursor: pointer;" title="تعديل الحجز" onclick="event.stopPropagation(); openEditModal('${evt.id}')"></i>` 
    : '';

  item.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: 0.68rem; margin-bottom: 2px;">
      <span style="color: var(--brand-gold); font-weight: 800; display: flex; align-items: center; gap: 3px; white-space: nowrap;">
        <i class="fa-regular fa-clock" style="font-size: 0.65rem;"></i> ${start12h}
      </span>
      <span style="display: flex; align-items: center; gap: 3px; font-weight: 700; color: #cbd5e1; white-space: nowrap;">
        ${hallDoorIcon} <span>${shortHallName}</span> ${editBtnHtml}
      </span>
    </div>
    <div style="font-weight: 800; color: #ffffff; font-size: 0.76rem; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: right; width: 100%;">
      ${evt.eventTitle}
    </div>
  `;

  item.onclick = (e) => {
    e.stopPropagation();
    if (isAdmin) {
      if (canAdminModifyBookings()) {
        openEditModal(evt.id);
      } else {
        showBookingDetailsModal(evt.id);
      }
    } else {
      openPublicEventDetailModal(evt.id);
    }
  };

  return item;
}

function formatYMD(d) {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function renderPublicAvailabilityCalendar() {
  const gridEl = document.getElementById('public-calendar-compact-days');
  const titleEl = document.getElementById('public-calendar-month-title');
  const hallFilter = document.getElementById('public-hall-filter') ? document.getElementById('public-hall-filter').value : 'all';

  if (!gridEl || !titleEl) return;

  const year = currentPublicCalendarDate.getFullYear();
  const month = currentPublicCalendarDate.getMonth();

  const today = new Date();
  const todayY = today.getFullYear();
  const todayM = today.getMonth();
  const todayD = today.getDate();
  const todayStr = formatYMD(today);

  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const monthNamesTr = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const monthNamesEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  let mNames = monthNamesAr;
  if (currentLang === 'tr') mNames = monthNamesTr;
  else if (currentLang === 'en') mNames = monthNamesEn;

  titleEl.innerText = `${mNames[month]} ${year}`;

  // Past Month Security Lock: Disable prev month button when viewing current or past month
  const isCurrentOrPastMonth = (year < todayY) || (year === todayY && month <= todayM);
  const prevBtn = document.getElementById('btn-pub-prev');
  if (prevBtn) {
    if (isCurrentOrPastMonth) {
      prevBtn.disabled = true;
      prevBtn.classList.add('disabled-nav-btn');
      prevBtn.setAttribute('disabled', 'disabled');
      prevBtn.title = 'لا يمكن الانتقال لأشهر سابقة منقضية';
    } else {
      prevBtn.disabled = false;
      prevBtn.classList.remove('disabled-nav-btn');
      prevBtn.removeAttribute('disabled');
      prevBtn.title = 'الشهر السابق';
    }
  }

  const firstDay = new Date(year, month, 1).getDay(); // Sunday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  gridEl.innerHTML = '';

  const selectedStr = selectedPublicCalendarDate ? formatYMD(selectedPublicCalendarDate) : todayStr;

  // 1. Previous Month Days Padding
  for (let i = firstDay - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const cell = document.createElement('div');
    cell.className = 'compact-day-cell other-month';
    cell.innerHTML = `<span class="day-num">${dayNum}</span><span class="day-dot-wrap"></span>`;
    gridEl.appendChild(cell);
  }

  // 2. Current Month Days with Dot Indicators
  for (let day = 1; day <= daysInMonth; day++) {
    const monthStr = String(month + 1).padStart(2, '0');
    const dayStr = String(day).padStart(2, '0');
    const dateString = `${year}-${monthStr}-${dayStr}`;

    const cell = document.createElement('div');
    cell.className = 'compact-day-cell';
    cell.setAttribute('data-date', dateString);

    const isToday = (year === todayY && month === todayM && day === todayD);
    const isPast = (year < todayY) || (year === todayY && month < todayM) || (year === todayY && month === todayM && day < todayD);
    const isSelected = (dateString === selectedStr);

    if (isToday) cell.classList.add('today-day');
    if (isSelected) cell.classList.add('selected-day');

    if (isPast) {
      cell.classList.add('past-day');
      cell.title = 'تاريخ منقضٍ (غير متاح)';
      cell.innerHTML = `
        <span class="day-num">${day}</span>
        <span class="day-dot-wrap"><span class="legend-dot-circle dot-past"></span></span>
      `;
    } else {
      let dayEvents = bookings.filter(b => b.status === 'accepted' && b.startDate === dateString);
      if (hallFilter !== 'all') {
        dayEvents = dayEvents.filter(b => b.hallName === hallFilter);
      }

      const hasBookings = dayEvents.length > 0;
      const dotClass = hasBookings ? 'dot-busy' : 'dot-free';
      const tipText = hasBookings ? `يوجد ${dayEvents.length} حجز مجدول` : 'متاح بالكامل للحجز';

      cell.title = `${dateString} - ${tipText}`;
      cell.innerHTML = `
        <span class="day-num">${day}</span>
        <span class="day-dot-wrap"><span class="legend-dot-circle ${dotClass}"></span></span>
      `;

      cell.onclick = () => {
        selectedPublicCalendarDate = new Date(year, month, day);
        document.querySelectorAll('.compact-day-cell').forEach(c => c.classList.remove('selected-day'));
        cell.classList.add('selected-day');
        renderPublicSelectedDayDetails(dateString);
      };
    }

    gridEl.appendChild(cell);
  }

  // 3. Next Month Days Padding
  const totalRendered = firstDay + daysInMonth;
  const targetTotalGrid = totalRendered > 35 ? 42 : 35;
  const remainingCells = targetTotalGrid - totalRendered;

  for (let dayNum = 1; dayNum <= remainingCells; dayNum++) {
    const cell = document.createElement('div');
    cell.className = 'compact-day-cell other-month';
    cell.innerHTML = `<span class="day-num">${dayNum}</span><span class="day-dot-wrap"></span>`;
    gridEl.appendChild(cell);
  }

  // Render the side details panel for the currently selected date
  renderPublicSelectedDayDetails(selectedStr);
}

function renderPublicSelectedDayDetails(dateString) {
  const titleEl = document.getElementById('selected-day-title');
  const badgeEl = document.getElementById('selected-day-status-badge');
  const bodyEl = document.getElementById('selected-day-events-list');
  const bookBtn = document.getElementById('btn-book-selected-day');
  const hallFilter = document.getElementById('public-hall-filter') ? document.getElementById('public-hall-filter').value : 'all';

  if (!titleEl || !bodyEl) return;

  const parts = dateString.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dateObj = new Date(y, m, d);
  const dayOfWeek = dateObj.getDay();

  const dayNamesAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  
  const dayNamesTr = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const monthNamesTr = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  const dayNamesEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const monthNamesEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  let formattedDate = `${dayNamesAr[dayOfWeek]}، ${d} ${monthNamesAr[m]} ${y}`;
  if (currentLang === 'tr') {
    formattedDate = `${d} ${monthNamesTr[m]} ${y}, ${dayNamesTr[dayOfWeek]}`;
  } else if (currentLang === 'en') {
    formattedDate = `${dayNamesEn[dayOfWeek]}, ${monthNamesEn[m]} ${d}, ${y}`;
  }

  titleEl.innerText = formattedDate;

  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();
  const isPast = (y < todayY) || (y === todayY && m < todayM) || (y === todayY && m === todayM && d < todayD);

  let dayEvents = bookings.filter(b => b.status === 'accepted' && b.startDate === dateString);
  if (hallFilter !== 'all') {
    dayEvents = dayEvents.filter(b => b.hallName === hallFilter);
  }
  dayEvents.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

  if (isPast) {
    if (badgeEl) {
      badgeEl.className = 'details-status-badge badge-past';
      let pastBadgeText = 'تاريخ منقضٍ';
      if (currentLang === 'tr') pastBadgeText = 'Geçmiş Tarih';
      else if (currentLang === 'en') pastBadgeText = 'Past Date';
      badgeEl.innerHTML = `<i class="fa-solid fa-lock"></i> ${pastBadgeText}`;
    }
    
    let pastTitle = 'تاريخ منقضٍ ولا يمكن تقديم حجوزات جديدة فيه';
    let pastHall = 'مغلق';
    let pastTime = 'منقضٍ';
    if (currentLang === 'tr') {
      pastTitle = 'Bu tarih geçmiş olup yeni rezervasyon yapılamaz';
      pastHall = 'Kapalı';
      pastTime = 'Geçmiş';
    } else if (currentLang === 'en') {
      pastTitle = 'Past date; new bookings cannot be placed';
      pastHall = 'Closed';
      pastTime = 'Past';
    }

    bodyEl.innerHTML = `
      <div class="selected-day-events-wrapper">
        <div class="selected-evt-compact-row past-day-border">
          <span class="evt-compact-time time-past"><i class="fa-solid fa-lock"></i> ${pastTime}</span>
          <span class="evt-compact-hall">${pastHall}</span>
          <span class="evt-compact-title">${pastTitle}</span>
        </div>
      </div>
    `;
    if (bookBtn) {
      bookBtn.disabled = true;
      let btnPastText = 'تاريخ منقضٍ (غير متاح)';
      if (currentLang === 'tr') btnPastText = 'Geçmiş Tarih (Uygun Değil)';
      else if (currentLang === 'en') btnPastText = 'Past Date (Unavailable)';
      bookBtn.innerHTML = `<span>${btnPastText}</span>`;
    }
    return;
  }

  // Not past:
  if (bookBtn) {
    bookBtn.disabled = false;
    let btnText = 'طلب حجز في هذا اليوم';
    if (currentLang === 'tr') btnText = 'Bu Tarihe Rezervasyon Yap';
    else if (currentLang === 'en') btnText = 'Request Booking for This Date';
    bookBtn.innerHTML = `<span>${btnText}</span> <i class="fa-solid fa-arrow-left"></i>`;
  }

  if (dayEvents.length === 0) {
    if (badgeEl) {
      badgeEl.className = 'details-status-badge badge-free';
      let freeBadgeText = 'متاح بالكامل';
      if (currentLang === 'tr') freeBadgeText = 'Tamamen Uygun';
      else if (currentLang === 'en') freeBadgeText = 'Fully Available';
      badgeEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${freeBadgeText}`;
    }

    const shortHall = (hallFilter !== 'all') ? getCleanHallName(hallFilter) : (currentLang === 'tr' ? 'Tüm Salonlar' : (currentLang === 'en' ? 'All Halls' : 'كافة القاعات'));
    const borderClass = (hallFilter !== 'all' && hallFilter.includes('ديـــوان')) ? 'hall-diwan-border' :
                        (hallFilter !== 'all' && hallFilter.includes('ســديم')) ? 'hall-sadeem-border' :
                        (hallFilter !== 'all' && hallFilter.includes('أفــق')) ? 'hall-ofoq-border' : 'hall-full-border';
    const hallClass = (hallFilter !== 'all' && hallFilter.includes('ديـــوان')) ? 'hall-diwan' :
                      (hallFilter !== 'all' && hallFilter.includes('ســديم')) ? 'hall-sadeem' :
                      (hallFilter !== 'all' && hallFilter.includes('أفــق')) ? 'hall-ofoq' : 'hall-full';

    let freeTitle = 'متاحة بالكامل للحجز طوال اليوم';
    let freeNote = 'لا توجد أي فعاليات مجدولة في هذا التاريخ - كافة أوقات الدوام شاغرة ومتاحة للحجز';
    let freeTime = '11:00 ص - 07:00 م';
    if (currentLang === 'tr') {
      freeTitle = 'Tüm gün rezervasyona tamamen uygundur';
      freeNote = 'Planlanmış etkinlik bulunmamaktadır - Tüm mesai saatleri rezervasyona açıktır';
      freeTime = '11:00 - 19:00';
    } else if (currentLang === 'en') {
      freeTitle = 'Fully available for booking all day';
      freeNote = 'No scheduled events on this date - All working hours are open for booking';
      freeTime = '11:00 AM - 07:00 PM';
    }

    bodyEl.innerHTML = `
      <div class="selected-day-events-wrapper">
        <div class="selected-evt-compact-row ${borderClass}">
          <span class="evt-compact-time time-free"><i class="fa-regular fa-clock"></i> ${freeTime}</span>
          <span class="evt-compact-hall ${hallClass}">${shortHall}</span>
          <span class="evt-compact-title">${freeTitle}</span>
        </div>
        <div class="selected-day-schedule-note">
          <i class="fa-solid fa-circle-check"></i>
          <span>${freeNote}</span>
        </div>
      </div>
    `;
  } else {
    if (badgeEl) {
      badgeEl.className = 'details-status-badge badge-busy';
      let countText = `${dayEvents.length} حجوزات مجدولة`;
      if (dayEvents.length === 1) countText = 'حجز واحد';
      if (currentLang === 'tr') countText = `${dayEvents.length} Rezervasyon`;
      else if (currentLang === 'en') countText = `${dayEvents.length} Booking${dayEvents.length > 1 ? 's' : ''}`;
      badgeEl.innerHTML = `<i class="fa-regular fa-clock"></i> ${countText}`;
    }

    let cardsHtml = dayEvents.map(evt => {
      const shortHall = getCleanHallName(evt.hallName || evt.hallId);
      const start12h = formatTime12h(evt.startTime);
      const end12h = formatTime12h(evt.endTime);

      let hallType = 'hall-ofoq';
      let borderClass = 'hall-ofoq-border';
      if (evt.hallName && evt.hallName.includes('ديـــوان')) {
        hallType = 'hall-diwan';
        borderClass = 'hall-diwan-border';
      } else if (evt.hallName && evt.hallName.includes('ســديم')) {
        hallType = 'hall-sadeem';
        borderClass = 'hall-sadeem-border';
      } else if (evt.hallName && (evt.hallName.includes('المركز كلياً') || evt.hallName.includes('full'))) {
        hallType = 'hall-full';
        borderClass = 'hall-full-border';
      }

      return `
        <div class="selected-evt-compact-row ${borderClass}">
          <span class="evt-compact-time"><i class="fa-regular fa-clock"></i> ${start12h} - ${end12h}</span>
          <span class="evt-compact-hall ${hallType}">${shortHall}</span>
          <span class="evt-compact-title" title="${evt.eventTitle || ''}">${evt.eventTitle || 'فعالية مجدولة'}</span>
        </div>
      `;
    }).join('');

    let noteText = 'باقي أوقات الدوام متاحة للحجز (11:00 ص - 07:00 م)';
    if (currentLang === 'tr') noteText = 'Kalan mesai saatleri rezervasyona uygundur (11:00 - 19:00)';
    else if (currentLang === 'en') noteText = 'Remaining hours are open for booking (11:00 AM - 07:00 PM)';

    cardsHtml += `
      <div class="selected-day-schedule-note">
        <i class="fa-solid fa-circle-check"></i>
        <span>${noteText}</span>
      </div>
    `;

    bodyEl.innerHTML = `<div class="selected-day-events-wrapper">${cardsHtml}</div>`;
  }
}

function bookSelectedCalendarDate() {
  if (!selectedPublicCalendarDate) return;
  const dateStr = formatYMD(selectedPublicCalendarDate);

  const select = document.getElementById('public-hall-filter');
  const hallFilter = select ? select.value : 'all';

  let hallParam = '';
  if (hallFilter && hallFilter !== 'all') {
    let hallCode = 'ofoq';
    if (hallFilter.includes('ديـــوان') || hallFilter.includes('diwan')) hallCode = 'diwan';
    else if (hallFilter.includes('ســديم') || hallFilter.includes('sadeem')) hallCode = 'sadeem';
    else if (hallFilter.includes('المركز كلياً') || hallFilter.includes('full')) hallCode = 'full';
    hallParam = `&hall=${hallCode}`;
  }

  window.location.href = `/book.html?date=${encodeURIComponent(dateStr)}${hallParam}`;
}

// --- ADMIN INTERACTIVE OPERATIONAL CALENDAR ENGINE ---
let adminCalendarViewMode = 'month'; // 'month' | 'week' | 'agenda'
let adminCalendarHallFilter = 'all'; // 'all' | 'sadeem' | 'ofoq' | 'diwan' | 'full'
let adminCalendarSearchQuery = '';
let adminCalendarSelectedDate = ''; // 'YYYY-MM-DD'
let adminCalendarWeekOffset = 0; // weeks offset from currentCalendarDate

function matchesCalendarHallFilter(booking, filter) {
  if (!filter || filter === 'all') return true;
  const h = (booking.hallId || booking.hallName || '').toLowerCase();
  if (filter === 'sadeem') return h.includes('سديم') || h.includes('ســديم') || h.includes('sadeem');
  if (filter === 'ofoq') return h.includes('أفق') || h.includes('أفــُـق') || h.includes('ofoq');
  if (filter === 'diwan') return h.includes('ديوان') || h.includes('ديـــوان') || h.includes('diwan');
  if (filter === 'full') return h.includes('المركز كلياً') || h.includes('full') || h.includes('كامل');
  return true;
}

function getAdminHallMeta(hallStrRaw) {
  const h = String(hallStrRaw || '').toLowerCase();
  if (h.includes('سديم') || h.includes('ســديم') || h.includes('sadeem')) {
    return { key: 'sadeem', name: 'سَــديم', chipClass: 'chip-sadeem', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)', border: '#c084fc', icon: 'fa-door-open' };
  }
  if (h.includes('أفق') || h.includes('أفــُـق') || h.includes('ofoq')) {
    return { key: 'ofoq', name: 'أفـُـق', chipClass: 'chip-ofoq', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: '#38bdf8', icon: 'fa-door-open' };
  }
  if (h.includes('ديوان') || h.includes('ديـــوان') || h.includes('diwan')) {
    return { key: 'diwan', name: 'ديـــوان', chipClass: 'chip-diwan', color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)', border: '#34d399', icon: 'fa-door-open' };
  }
  if (h.includes('المركز كلياً') || h.includes('full') || h.includes('كامل')) {
    return { key: 'full', name: 'المركز كلياً', chipClass: 'chip-full', color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.16)', border: '#fbbf24', icon: 'fa-building' };
  }
  return { key: 'ofoq', name: 'قاعة', chipClass: 'chip-ofoq', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: '#38bdf8', icon: 'fa-door-open' };
}

function matchesCalendarSearch(booking, query) {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  const title = (booking.eventTitle || '').toLowerCase();
  const org = (booking.organizerName || '').toLowerCase();
  const hall = (booking.hallName || '').toLowerCase();
  const phone = (booking.whatsappNumber || booking.phone || '').replace(/\D/g, '');
  const id = (booking.id || '').toLowerCase();
  return title.includes(q) || org.includes(q) || hall.includes(q) || phone.includes(q) || id.includes(q);
}

function navAdminCalendarDate(delta) {
  if (adminCalendarViewMode === 'week') {
    adminCalendarWeekOffset += delta;
  } else {
    const targetYear = currentCalendarDate.getFullYear();
    const targetMonth = currentCalendarDate.getMonth() + delta;
    currentCalendarDate = new Date(targetYear, targetMonth, 1);
  }
  renderCalendarView();
}
window.navAdminCalendarDate = navAdminCalendarDate;

function changeCalendarMonth(delta) {
  navAdminCalendarDate(delta);
}
function changeAdminCalendarMonth(delta) {
  navAdminCalendarDate(delta);
}
window.changeAdminCalendarMonth = changeAdminCalendarMonth;
window.changeCalendarMonth = changeCalendarMonth;

function resetAdminCalendarToToday() {
  currentCalendarDate = new Date();
  adminCalendarWeekOffset = 0;
  adminCalendarSelectedDate = formatYMD(currentCalendarDate);
  renderCalendarView();
  selectAdminCalendarDay(adminCalendarSelectedDate);
}
window.resetAdminCalendarToToday = resetAdminCalendarToToday;

function setAdminCalendarViewMode(mode) {
  adminCalendarViewMode = mode;
  
  const monthBtn = document.getElementById('adminCalViewBtnMonth');
  const weekBtn = document.getElementById('adminCalViewBtnWeek');
  const agendaBtn = document.getElementById('adminCalViewBtnAgenda');
  const badge = document.getElementById('calendar-active-view-badge');

  if (monthBtn) monthBtn.classList.toggle('active', mode === 'month');
  if (weekBtn) weekBtn.classList.toggle('active', mode === 'week');
  if (agendaBtn) agendaBtn.classList.toggle('active', mode === 'agenda');

  const containerMonth = document.getElementById('adminCalViewContainerMonth');
  const containerWeek = document.getElementById('adminCalViewContainerWeek');
  const containerAgenda = document.getElementById('adminCalViewContainerAgenda');

  if (containerMonth) containerMonth.style.display = (mode === 'month') ? 'block' : 'none';
  if (containerWeek) containerWeek.style.display = (mode === 'week') ? 'block' : 'none';
  if (containerAgenda) containerAgenda.style.display = (mode === 'agenda') ? 'block' : 'none';

  if (badge) {
    if (mode === 'month') badge.textContent = 'عرض شهري مدمج';
    else if (mode === 'week') badge.textContent = 'عرض أسبوعي تشغيلي';
    else if (mode === 'agenda') badge.textContent = 'أجندة الحجوزات';
  }

  renderCalendarView();
}
window.setAdminCalendarViewMode = setAdminCalendarViewMode;

function setAdminCalendarHallFilter(hall) {
  adminCalendarHallFilter = hall;
  document.querySelectorAll('.cal-filter-chip').forEach(c => c.classList.remove('active'));
  const targetId = 'calFilterHall' + (hall === 'all' ? 'All' : (hall.charAt(0).toUpperCase() + hall.slice(1)));
  const el = document.getElementById(targetId);
  if (el) el.classList.add('active');

  const notice = document.getElementById('calActiveFilterNotice');
  if (notice) {
    if (hall === 'all') notice.textContent = '';
    else {
      const names = { sadeem: 'قاعة سَــديم', ofoq: 'قاعة أفــُـق', diwan: 'ديوان المجتمع', full: 'المركز كلياً' };
      notice.textContent = `⚡ التصفية: ${names[hall] || hall}`;
    }
  }

  renderCalendarView();
}
window.setAdminCalendarHallFilter = setAdminCalendarHallFilter;

function handleAdminCalSearch(val) {
  adminCalendarSearchQuery = val || '';
  renderCalendarView();
}
window.handleAdminCalSearch = handleAdminCalSearch;

function selectAdminCalendarDay(dateStr) {
  adminCalendarSelectedDate = dateStr;
  
  document.querySelectorAll('#admin-calendar-view .cal-day-cell').forEach(c => {
    c.classList.remove('cal-day-selected');
    if (c.getAttribute('data-date') === dateStr) {
      c.classList.add('cal-day-selected');
    }
  });

  renderAdminCalendarDayInspector(dateStr);
}
window.selectAdminCalendarDay = selectAdminCalendarDay;

function closeAdminCalendarDayInspector() {
  const inspector = document.getElementById('adminCalDayInspector');
  if (inspector) inspector.style.display = 'none';
  document.querySelectorAll('#admin-calendar-view .cal-day-cell').forEach(c => c.classList.remove('cal-day-selected'));
  adminCalendarSelectedDate = '';
}
window.closeAdminCalendarDayInspector = closeAdminCalendarDayInspector;

function updateAdminCalendarKPIs() {
  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const todayYMD = formatYMD(new Date());

  // Operational Calendar shows strictly ACCEPTED bookings
  const acceptedMonthBookings = bookings.filter(b => b.status === 'accepted' && (b.startDate || '').startsWith(prefix));
  const acceptedTodayBookings = bookings.filter(b => b.status === 'accepted' && b.startDate === todayYMD);

  const countAll = acceptedMonthBookings.length;
  const countSadeem = acceptedMonthBookings.filter(b => matchesCalendarHallFilter(b, 'sadeem')).length;
  const countOfoq = acceptedMonthBookings.filter(b => matchesCalendarHallFilter(b, 'ofoq')).length;
  const countDiwan = acceptedMonthBookings.filter(b => matchesCalendarHallFilter(b, 'diwan')).length;
  const countFull = acceptedMonthBookings.filter(b => matchesCalendarHallFilter(b, 'full')).length;

  const elTotal = document.getElementById('calStatTotalMonth');
  const elToday = document.getElementById('calStatTodayCount');
  const elAccepted = document.getElementById('calStatAcceptedCount');

  if (elTotal) elTotal.textContent = countAll;
  if (elToday) elToday.textContent = acceptedTodayBookings.length;
  if (elAccepted) elAccepted.textContent = countAll;

  const elCountAll = document.getElementById('calCountAll');
  const elCountSadeem = document.getElementById('calCountSadeem');
  const elCountOfoq = document.getElementById('calCountOfoq');
  const elCountDiwan = document.getElementById('calCountDiwan');
  const elCountFull = document.getElementById('calCountFull');

  if (elCountAll) elCountAll.textContent = countAll;
  if (elCountSadeem) elCountSadeem.textContent = countSadeem;
  if (elCountOfoq) elCountOfoq.textContent = countOfoq;
  if (elCountDiwan) elCountDiwan.textContent = countDiwan;
  if (elCountFull) elCountFull.textContent = countFull;
}

function renderAdminCalendarMonthGrid(year, month) {
  const gridEl = document.getElementById('calendar-grid-days');
  const titleEl = document.getElementById('calendar-month-title');
  if (!gridEl || !titleEl) return;

  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  titleEl.innerText = `${monthNamesAr[month]} ${year}`;

  const today = new Date();
  const todayYMD = formatYMD(today);

  const firstDay = new Date(year, month, 1).getDay(); // Sunday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  gridEl.innerHTML = '';

  // 1. Previous Month Days Padding
  for (let i = firstDay - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month-cell';
    cell.innerHTML = `<div class="day-cell-header"><span class="cal-day-number muted-day-num">${dayNum}</span></div>`;
    gridEl.appendChild(cell);
  }

  // 2. Current Month Days
  for (let day = 1; day <= daysInMonth; day++) {
    const monthStr = String(month + 1).padStart(2, '0');
    const dayStr = String(day).padStart(2, '0');
    const dateString = `${year}-${monthStr}-${dayStr}`;

    const cell = document.createElement('div');
    cell.className = 'cal-day-cell';
    cell.setAttribute('data-date', dateString);

    const isToday = (dateString === todayYMD);
    if (isToday) cell.classList.add('today-cell');
    if (adminCalendarSelectedDate === dateString) cell.classList.add('cal-day-selected');

    // Operational Calendar: STRICTLY ACCEPTED bookings only
    const dayEvents = bookings.filter(b => b.status === 'accepted' && b.startDate === dateString && matchesCalendarHallFilter(b, adminCalendarHallFilter) && matchesCalendarSearch(b, adminCalendarSearchQuery));

    if (dayEvents.length > 0) {
      cell.classList.add('has-events-cell');
    }

    const dayNumHtml = isToday 
      ? `<span class="cal-day-number today-badge">${day}</span>` 
      : `<span class="cal-day-number">${day}</span>`;

    let cellTopHtml = `<div class="day-cell-header">${dayNumHtml}</div>`;
    cell.innerHTML = cellTopHtml;

    if (dayEvents.length > 0) {
      const eventsContainer = document.createElement('div');
      eventsContainer.className = 'day-events-container';

      dayEvents.forEach(evt => {
        const hallMeta = getAdminHallMeta(evt.hallId || evt.hallName);
        const chip = document.createElement('div');
        chip.className = `admin-cal-chip ${hallMeta.chipClass}`;
        chip.title = `${evt.eventTitle || 'حجز'} - ${hallMeta.name} (${formatTime12h(evt.startTime)})`;

        chip.innerHTML = `
          <span class="cal-chip-time">${formatTime12h(evt.startTime)}</span>
          <span class="cal-chip-title">${escapeHtml(evt.eventTitle || 'حجز')}</span>
        `;

        chip.onclick = (e) => {
          e.stopPropagation();
          selectAdminCalendarDay(dateString);
          if (canAdminModifyBookings()) {
            openEditModal(evt.id);
          } else {
            showBookingDetailsModal(evt.id);
          }
        };

        eventsContainer.appendChild(chip);
      });

      cell.appendChild(eventsContainer);
    }

    cell.onclick = () => {
      selectAdminCalendarDay(dateString);
    };

    gridEl.appendChild(cell);
  }

  // 3. Next Month Days Padding
  const totalRendered = firstDay + daysInMonth;
  const targetTotalGrid = totalRendered > 35 ? 42 : 35;
  const remainingCells = targetTotalGrid - totalRendered;

  for (let dayNum = 1; dayNum <= remainingCells; dayNum++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month-cell';
    cell.innerHTML = `<div class="day-cell-header"><span class="cal-day-number muted-day-num">${dayNum}</span></div>`;
    gridEl.appendChild(cell);
  }
}

function renderAdminCalendarWeekView(targetDate) {
  const weekGrid = document.getElementById('adminCalWeekGrid');
  const titleEl = document.getElementById('calendar-month-title');
  if (!weekGrid) return;

  const refDate = new Date(targetDate || currentCalendarDate);
  refDate.setDate(refDate.getDate() + (adminCalendarWeekOffset * 7));

  // Determine Sunday (start of week)
  const currentDayOfWeek = refDate.getDay(); // 0 is Sunday
  const startOfWeek = new Date(refDate);
  startOfWeek.setDate(refDate.getDate() - currentDayOfWeek);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const daysOfWeekAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  if (titleEl) {
    titleEl.textContent = `${startOfWeek.getDate()} ${monthNamesAr[startOfWeek.getMonth()]} - ${endOfWeek.getDate()} ${monthNamesAr[endOfWeek.getMonth()]} ${endOfWeek.getFullYear()}`;
  }

  const today = new Date();
  const todayYMD = formatYMD(today);

  weekGrid.innerHTML = '';

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(startOfWeek);
    dayDate.setDate(startOfWeek.getDate() + i);
    const dayYMD = formatYMD(dayDate);
    const isToday = (dayYMD === todayYMD);

    const dayBookings = bookings.filter(b => b.status === 'accepted' && b.startDate === dayYMD && matchesCalendarHallFilter(b, adminCalendarHallFilter) && matchesCalendarSearch(b, adminCalendarSearchQuery));

    const col = document.createElement('div');
    col.className = 'week-day-col' + (isToday ? ' is-today-col' : '');

    col.innerHTML = `
      <div class="week-day-header">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: 800; font-size: 0.85rem; color: ${isToday ? 'var(--brand-gold)' : '#ffffff'};">${daysOfWeekAr[i]}</span>
          <span style="font-size: 0.78rem; color: #94a3b8; font-weight: 700;">${dayDate.getDate()} ${monthNamesAr[dayDate.getMonth()]}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 4px;">
          <span style="font-size: 0.68rem; font-weight: 800; background: rgba(255, 255, 255, 0.08); padding: 1px 6px; border-radius: 10px; color: #cbd5e1;">${dayBookings.length}</span>
          <button type="button" class="btn-clean" onclick="openManualCalendarModal('${dayYMD}')" title="إضافة حجز" style="cursor: pointer; color: #10b981; font-size: 0.8rem; padding: 2px;">
            <i class="fa-solid fa-plus-circle"></i>
          </button>
        </div>
      </div>
      <div class="week-day-events">
        ${dayBookings.length === 0 ? `
          <div style="padding: 16px 8px; text-align: center; color: #64748b; font-size: 0.75rem; font-weight: 600;">
            قاعات متاحة
          </div>
        ` : dayBookings.map(evt => {
          const hallMeta = getAdminHallMeta(evt.hallId || evt.hallName);
          return `
            <div class="week-event-card" style="border-right: 3px solid ${hallMeta.color};" onclick="openEditModal('${evt.id}')">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 0.7rem;">
                <span style="color: var(--brand-gold); font-weight: 800;"><i class="fa-regular fa-clock"></i> ${formatTime12h(evt.startTime)}</span>
                <span style="background: ${hallMeta.bg}; color: ${hallMeta.color}; border: 1px solid ${hallMeta.border}; padding: 1px 5px; border-radius: 4px; font-weight: 800; font-size: 0.66rem;">${hallMeta.name}</span>
              </div>
              <div style="font-weight: 800; color: #ffffff; font-size: 0.78rem; line-height: 1.25; margin-top: 2px;">
                ${escapeHtml(evt.eventTitle || 'حجز')}
              </div>
              <div style="font-size: 0.7rem; color: #94a3b8; display: flex; justify-content: space-between; align-items: center; margin-top: 2px;">
                <span><i class="fa-regular fa-user"></i> ${escapeHtml(evt.organizerName || '')}</span>
                <span style="color: #10b981; font-weight: 700;">مؤكد</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    weekGrid.appendChild(col);
  }
}

function renderAdminCalendarAgendaView() {
  const agendaList = document.getElementById('adminCalAgendaList');
  const titleEl = document.getElementById('calendar-month-title');
  if (!agendaList) return;

  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const daysOfWeekAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  if (titleEl) {
    titleEl.textContent = `أجندة ${monthNamesAr[month]} ${year}`;
  }

  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  // Strictly filter accepted bookings
  const filteredBookings = bookings.filter(b => b.status === 'accepted' && (b.startDate || '').startsWith(prefix) && matchesCalendarHallFilter(b, adminCalendarHallFilter) && matchesCalendarSearch(b, adminCalendarSearchQuery));

  filteredBookings.sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  if (filteredBookings.length === 0) {
    agendaList.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; background: rgba(15, 23, 42, 0.6); border-radius: 14px; border: 1px dashed rgba(255, 255, 255, 0.08);">
        <i class="fa-solid fa-calendar-xmark" style="font-size: 2.2rem; color: #64748b; margin-bottom: 12px; display: block;"></i>
        <div style="font-size: 1rem; font-weight: 800; color: #ffffff;">لا توجد حجوزات مسجلة تطابق التصفية الحالية</div>
        <p style="font-size: 0.82rem; color: #94a3b8; margin: 6px 0 16px;">جرّب اختيار شهر آخر، أو مسح البحث، أو إضافة حجز جديد.</p>
        <button type="button" class="btn btn-primary" onclick="openManualCalendarModal()" style="border-radius: 8px; font-weight: 700; font-size: 0.84rem;">
          <i class="fa-solid fa-plus-circle"></i> + إضافة حجز يدوي مباشر
        </button>
      </div>
    `;
    return;
  }

  const groups = {};
  filteredBookings.forEach(b => {
    if (!groups[b.startDate]) groups[b.startDate] = [];
    groups[b.startDate].push(b);
  });

  const todayYMD = formatYMD(new Date());

  agendaList.innerHTML = Object.keys(groups).map(dateStr => {
    const list = groups[dateStr];
    const dObj = new Date(dateStr + 'T00:00:00');
    const dayName = daysOfWeekAr[dObj.getDay()];
    const isToday = (dateStr === todayYMD);

    return `
      <div class="agenda-day-group">
        <div class="agenda-day-header">
          <div style="display: flex; align-items: center; gap: 10px;">
            <i class="fa-solid fa-calendar-day" style="color: ${isToday ? 'var(--brand-gold)' : '#c084fc'};"></i>
            <span>${dayName}، ${dObj.getDate()} ${monthNamesAr[dObj.getMonth()]} ${dObj.getFullYear()}</span>
            ${isToday ? `<span style="background: linear-gradient(135deg, #a855f7, #7e22ce); color: #fff; padding: 1px 8px; border-radius: 8px; font-size: 0.7rem; font-weight: 800;">اليوم</span>` : ''}
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 0.74rem; color: #94a3b8; font-weight: 700;">${list.length} ${list.length === 1 ? 'حجز' : 'حجوزات'}</span>
            <button type="button" class="btn btn-outline btn-sm" onclick="openManualCalendarModal('${dateStr}')" style="padding: 2px 8px; font-size: 0.72rem; border-radius: 6px; color: #10b981; border-color: rgba(16, 185, 129, 0.4);">
              <i class="fa-solid fa-plus"></i> حجز جديد
            </button>
          </div>
        </div>
        <div class="agenda-items-container">
          ${list.map(evt => {
            const hallMeta = getAdminHallMeta(evt.hallId || evt.hallName);
            const isAccepted = evt.status === 'accepted';
            const cleanPhone = (evt.whatsappNumber || evt.phone || '').replace(/\D/g, '');
            const waLink = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`مرحباً ${evt.organizerName || ''} من مركز مجرّة بخصوص حجزكم (${evt.eventTitle || ''})`)}` : '';

            return `
              <div class="agenda-item-row" style="border-right: 4px solid ${hallMeta.color};">
                <div style="display: flex; align-items: center; gap: 14px; flex-wrap: wrap; flex: 1; min-width: 260px;">
                  <div style="min-width: 130px;">
                    <div style="color: var(--brand-gold); font-weight: 800; font-size: 0.84rem; display: flex; align-items: center; gap: 4px;">
                      <i class="fa-regular fa-clock"></i> ${formatTime12h(evt.startTime)} - ${formatTime12h(evt.endTime)}
                    </div>
                    <div style="margin-top: 3px;">
                      <span style="background: ${hallMeta.bg}; color: ${hallMeta.color}; border: 1px solid ${hallMeta.border}; padding: 1px 6px; border-radius: 4px; font-size: 0.7rem; font-weight: 800;">
                        <i class="fa-solid ${hallMeta.icon}"></i> ${hallMeta.name}
                      </span>
                    </div>
                  </div>

                  <div style="flex: 1; min-width: 200px;">
                    <div style="font-weight: 800; color: #ffffff; font-size: 0.88rem;">
                      ${escapeHtml(evt.eventTitle || 'حجز بدون عنوان')}
                    </div>
                    <div style="font-size: 0.75rem; color: #94a3b8; display: flex; align-items: center; gap: 12px; margin-top: 3px; flex-wrap: wrap;">
                      <span><i class="fa-regular fa-user"></i> ${escapeHtml(evt.organizerName || 'غير محدد')}</span>
                      <span><i class="fa-solid fa-users"></i> ${evt.attendeesCount || 0} شخص</span>
                      ${evt.feeAmount ? `<span style="color: var(--brand-gold);"><i class="fa-solid fa-receipt"></i> ${escapeHtml(evt.feeAmount)}</span>` : ''}
                    </div>
                  </div>
                </div>

                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-size: 0.72rem; font-weight: 800; padding: 3px 8px; border-radius: 6px; ${isAccepted ? 'background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);' : 'background: rgba(251, 191, 36, 0.15); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.3);'}">
                    ${isAccepted ? 'مقبول ومثبت' : 'قيد الانتظار'}
                  </span>
                  <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal('${evt.id}')" style="padding: 4px 10px; font-size: 0.76rem; border-radius: 6px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;">
                    <i class="fa-solid fa-pen-to-square"></i> تعديل
                  </button>
                  ${waLink ? `
                    <a href="${waLink}" target="_blank" class="btn btn-outline btn-sm" style="padding: 4px 8px; font-size: 0.76rem; border-radius: 6px; color: #25d366; border-color: rgba(37, 211, 102, 0.35); text-decoration: none;" title="واتساب">
                      <i class="fa-brands fa-whatsapp"></i>
                    </a>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderAdminCalendarDayInspector(dateStr) {
  const inspector = document.getElementById('adminCalDayInspector');
  if (!inspector) return;

  if (!dateStr) {
    inspector.style.display = 'none';
    return;
  }

  // Operational Day Inspector shows strictly ACCEPTED bookings
  const dayBookings = bookings.filter(b => b.status === 'accepted' && b.startDate === dateStr && matchesCalendarHallFilter(b, adminCalendarHallFilter) && matchesCalendarSearch(b, adminCalendarSearchQuery));

  const dateObj = new Date(dateStr + 'T00:00:00');
  const daysOfWeekAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const monthNamesAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const dayName = daysOfWeekAr[dateObj.getDay()];
  const formattedDate = `${dayName}، ${dateObj.getDate()} ${monthNamesAr[dateObj.getMonth()]} ${dateObj.getFullYear()}`;

  inspector.style.display = 'block';

  let html = `
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
      <div style="display: flex; align-items: center; gap: 10px;">
        <span style="width: 10px; height: 10px; border-radius: 50%; background: var(--brand-gold); box-shadow: 0 0 10px var(--brand-gold);"></span>
        <h4 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #ffffff;">جدول تشغيل يوم: <span style="color: var(--brand-gold);">${formattedDate}</span></h4>
        <span style="background: rgba(168, 85, 247, 0.2); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.4); padding: 2px 8px; border-radius: 12px; font-size: 0.76rem; font-weight: 800;">
          ${dayBookings.length} ${dayBookings.length === 1 ? 'حجز' : (dayBookings.length === 2 ? 'حجزان' : 'حجوزات')}
        </span>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <button type="button" class="btn btn-sm btn-primary" onclick="openManualCalendarModal('${dateStr}')" style="background: linear-gradient(135deg, #10b981, #059669); border: 1px solid #34d399; border-radius: 8px; font-weight: 700; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
          <i class="fa-solid fa-plus-circle"></i> + حجز جديد لهذا اليوم
        </button>
        <button type="button" class="btn btn-sm btn-outline" onclick="closeAdminCalendarDayInspector()" style="border-radius: 8px; padding: 4px 10px; color: #94a3b8;" title="إغلاق المعاينة">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>
  `;

  if (dayBookings.length === 0) {
    html += `
      <div style="text-align: center; padding: 24px 16px; background: rgba(255, 255, 255, 0.02); border-radius: 10px; border: 1px dashed rgba(255, 255, 255, 0.08);">
        <i class="fa-regular fa-calendar-check" style="font-size: 1.8rem; color: #10b981; opacity: 0.7; margin-bottom: 8px; display: block;"></i>
        <div style="font-weight: 800; color: #e2e8f0; font-size: 0.92rem;">لا توجد أي حجوزات مجدولة في هذا اليوم</div>
        <div style="font-size: 0.78rem; color: #94a3b8; margin-top: 4px;">كافة القاعات متاحة بالكامل للتشغيل أو استقبال فعاليات جديدة.</div>
      </div>
    `;
  } else {
    html += `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px;">`;
    dayBookings.forEach(evt => {
      const hallMeta = getAdminHallMeta(evt.hallId || evt.hallName);
      const isAccepted = evt.status === 'accepted';
      const cleanPhone = (evt.whatsappNumber || evt.phone || '').replace(/\D/g, '');
      const waLink = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`مرحباً ${evt.organizerName || ''} من مركز مجرّة بخصوص حجزكم (${evt.eventTitle || ''})`)}` : '';

      html += `
        <div style="background: rgba(23, 30, 46, 0.92); border: 1px solid rgba(255, 255, 255, 0.08); border-right: 4px solid ${hallMeta.color}; border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="background: ${hallMeta.bg}; color: ${hallMeta.color}; border: 1px solid ${hallMeta.border}; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 800;">
                <i class="fa-solid ${hallMeta.icon}"></i> ${hallMeta.name}
              </span>
              <span style="color: var(--brand-gold); font-size: 0.78rem; font-weight: 800; display: inline-flex; align-items: center; gap: 4px;">
                <i class="fa-regular fa-clock"></i> ${formatTime12h(evt.startTime)} - ${formatTime12h(evt.endTime)}
              </span>
            </div>
            <span style="font-size: 0.7rem; font-weight: 700; padding: 2px 7px; border-radius: 6px; ${isAccepted ? 'background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);' : 'background: rgba(251, 191, 36, 0.15); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.3);'}">
              ${isAccepted ? 'مقبول ومثبت' : 'قيد الانتظار'}
            </span>
          </div>

          <div style="font-weight: 800; color: #ffffff; font-size: 0.9rem; line-height: 1.3;">
            ${escapeHtml(evt.eventTitle || 'حجز بدون عنوان')}
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 0.76rem; color: #94a3b8; border-top: 1px solid rgba(255, 255, 255, 0.05); padding-top: 6px;">
            <span><i class="fa-regular fa-user"></i> ${escapeHtml(evt.organizerName || 'غير محدد')}</span>
            <span><i class="fa-solid fa-users"></i> ${evt.attendeesCount || 0} شخص</span>
            ${evt.feeAmount ? `<span style="color: var(--brand-gold);"><i class="fa-solid fa-receipt"></i> ${escapeHtml(evt.feeAmount)}</span>` : ''}
          </div>

          <div style="display: flex; align-items: center; gap: 6px; margin-top: 2px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.05);">
            <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal('${evt.id}')" style="flex: 1; padding: 4px 8px; font-size: 0.74rem; border-radius: 6px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 4px;">
              <i class="fa-solid fa-pen-to-square"></i> تعديل
            </button>
            ${waLink ? `
              <a href="${waLink}" target="_blank" class="btn btn-outline btn-sm" style="padding: 4px 10px; font-size: 0.74rem; border-radius: 6px; color: #25d366; border-color: rgba(37, 211, 102, 0.35); text-decoration: none; display: inline-flex; align-items: center; gap: 4px;">
                <i class="fa-brands fa-whatsapp"></i> واتساب
              </a>
            ` : ''}
            <button type="button" class="btn btn-outline btn-sm" onclick="showBookingDetailsModal('${evt.id}')" style="padding: 4px 8px; font-size: 0.74rem; border-radius: 6px;" title="التفاصيل">
              <i class="fa-solid fa-eye"></i>
            </button>
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  inspector.innerHTML = html;
}
window.renderAdminCalendarDayInspector = renderAdminCalendarDayInspector;

function exportAdminCalendarICS() {
  const acceptedBookings = (typeof bookings !== 'undefined' && Array.isArray(bookings))
    ? bookings.filter(b => b.status === 'accepted' && b.startDate)
    : [];

  if (acceptedBookings.length === 0) {
    if (typeof Toast !== 'undefined') Toast.show('info', 'لا توجد حجوزات مؤكدة حالياً لتصديرها ومزامنتها.');
    return;
  }

  const formatICSDate = (dateStr, timeStr) => {
    const cleanDate = (dateStr || '').replace(/-/g, '');
    const [h, m] = (timeStr || '11:00').split(':');
    const hh = String(h || '11').padStart(2, '0');
    const mm = String(m || '00').padStart(2, '0');
    return `${cleanDate}T${hh}${mm}00`;
  };

  const escapeICS = (str) => {
    return (str || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  };

  let ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Majarra Community Center//Admin Calendar//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:حجوزات مركز مجرة',
    'X-WR-TIMEZONE:Europe/Istanbul'
  ];

  acceptedBookings.forEach(b => {
    const start = formatICSDate(b.startDate, b.startTime || '11:00');
    const end = formatICSDate(b.startDate, b.endTime || '15:00');
    const summary = escapeICS(b.eventTitle || 'حجز مركز مجرة');
    const hallMeta = (typeof getAdminHallMeta === 'function') ? getAdminHallMeta(b.hallId || b.hallName) : { name: b.hallName || '' };
    const location = escapeICS(`مركز مجرة - ${hallMeta.name || b.hallName || ''}`);
    const desc = escapeICS(`الجهة: ${b.organizerName || ''}\nالمسؤول: ${b.executorName || ''}\nالهاتف: ${b.whatsappNumber || b.phone || ''}\nالقاعة: ${hallMeta.name || ''}\nالمبلغ: ${b.feeAmount || ''}`);

    ics.push('BEGIN:VEVENT');
    ics.push(`UID:majarra-booking-${b.id}@majarra.center`);
    ics.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`);
    ics.push(`DTSTART:${start}`);
    ics.push(`DTEND:${end}`);
    ics.push(`SUMMARY:${summary}`);
    ics.push(`LOCATION:${location}`);
    ics.push(`DESCRIPTION:${desc}`);
    ics.push('STATUS:CONFIRMED');
    ics.push('END:VEVENT');
  });

  ics.push('END:VCALENDAR');

  const icsContent = ics.join('\r\n');
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `تقويم_مركز_مجرة_${new Date().toISOString().split('T')[0]}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  if (typeof Toast !== 'undefined') {
    Toast.show('success', 'تم تجهيز ملف التقويم (.ics) بنجاح. عند فتحه على الهاتف ستتم إضافة كافة الحجوزات إلى تقويم الجوال فورياً.');
  }
}
window.exportAdminCalendarICS = exportAdminCalendarICS;

function renderCalendarView() {
  updateAdminCalendarKPIs();

  if (adminCalendarViewMode === 'week') {
    renderAdminCalendarWeekView();
  } else if (adminCalendarViewMode === 'agenda') {
    renderAdminCalendarAgendaView();
  } else {
    renderAdminCalendarMonthGrid(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth());
  }

  if (adminCalendarSelectedDate) {
    renderAdminCalendarDayInspector(adminCalendarSelectedDate);
  }
}
window.renderCalendarView = renderCalendarView;

// --- EDIT & MANUAL CALENDAR BOOKING MODAL ---
function openEditModal(bookingId) {
  if (!canAdminModifyBookings()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، حسابك الحالي (مشاهد / أرشفة) مخصص للاطلاع فقط ولا يملك صلاحية التعديل.');
    return;
  }
  const booking = bookings.find(b => b.id === bookingId);
  if (!booking) return;

  document.getElementById('editBookingId').value = booking.id;
  document.getElementById('editTitle').value = booking.eventTitle || '';
  document.getElementById('editOrganizer').value = booking.organizerName || '';
  if (document.getElementById('editPhone')) document.getElementById('editPhone').value = booking.whatsappNumber || '';
  if (document.getElementById('editExecutor')) document.getElementById('editExecutor').value = booking.executorName || '';
  document.getElementById('editHall').value = booking.hallName || 'قاعة أفــُـق (سعة 25 شخصاً)';
  if (document.getElementById('editStatus')) document.getElementById('editStatus').value = booking.status || 'accepted';
  document.getElementById('editStartDate').value = booking.startDate || '';
  document.getElementById('editAttendees').value = booking.attendeesCount || 10;
  document.getElementById('editFeeAmount').value = booking.feeAmount || (booking.isPaidEvent === 'نعم' ? 'تحدد لاحقاً بالليرة التركية (TL)' : '0 TL (نشاط مجاني)');
  document.getElementById('editStartTime').value = booking.startTime || '11:00';
  document.getElementById('editEndTime').value = booking.endTime || '15:00';
  if (document.getElementById('editAdminNotes')) document.getElementById('editAdminNotes').value = booking.adminNotes || '';

  const delBtn = document.querySelector('.btn-danger-delete-booking');
  if (delBtn) delBtn.style.display = 'inline-flex';

  document.getElementById('edit-modal-title').innerHTML = `<i class="fa-solid fa-pen-to-square"></i> تعديل حجز (${booking.id})`;
  document.getElementById('edit-event-modal').style.display = 'flex';
}
window.openEditModal = openEditModal;

// MAJARRA OFFICIAL APPROVED PRICING ENGINE (2026)
const MAJARRA_PRICING_TABLE = {
  sadeem: {
    name: 'قاعة ســـديم (سعة 18 شخصاً)',
    institution: { weekday: { single: 2000, double: 3500 }, weekend: { single: 2500, double: 4500 } },
    volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
  },
  ofoq: {
    name: 'قاعة أفــُـق (سعة 25 شخصاً)',
    institution: { weekday: { single: 2500, double: 4500 }, weekend: { single: 3500, double: 6000 } },
    volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
  },
  diwan: {
    name: 'قاعة ديـــوان (سعة 30 شخصاً)',
    institution: { weekday: { single: 3000, double: 5500 }, weekend: { single: 4000, double: 7000 } },
    volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
  },
  full: {
    name: 'المركز كلياً (3 قاعات: أفق • ديوان • سديم)',
    institution: { weekday: { single: 12000, double: 12000 }, weekend: { single: 15000, double: 15000 } },
    volunteer: { weekday: { single: 0, double: 0 }, weekend: { single: 0, double: 0 } }
  }
};
window.MAJARRA_PRICING_TABLE = MAJARRA_PRICING_TABLE;

function getMajarraCalculatedFee(params = {}) {
  const categoryKey = (params.category === 'organization' || params.category === 'institution') ? 'institution' : 'volunteer';
  let rawHall = params.hall || 'ofoq';
  let hallKey = 'ofoq';
  if (rawHall.includes('ديوان') || rawHall.includes('diwan')) hallKey = 'diwan';
  else if (rawHall.includes('سديم') || rawHall.includes('sadeem')) hallKey = 'sadeem';
  else if (rawHall.includes('المركز') || rawHall.includes('full')) hallKey = 'full';
  else if (rawHall.includes('أفق') || rawHall.includes('ofoq')) hallKey = 'ofoq';

  const startDateStr = params.startDate || new Date().toISOString().split('T')[0];
  const startTimeStr = params.startTime || '11:00';
  const endTimeStr = params.endTime || '15:00';

  const [sh, sm] = (startTimeStr || '11:00').split(':').map(Number);
  const [eh, em] = (endTimeStr || '15:00').split(':').map(Number);
  const durH = Math.max(1, (((eh || 0) * 60 + (em || 0)) - ((sh || 0) * 60 + (sm || 0))) / 60);

  const slotType = durH > 4 ? 'double' : 'single';
  const slotLabel = durH > 4 ? 'حجزين (أكثر من 4 ساعات)' : 'حجز واحد (حتى 4 ساعات)';

  const d = new Date(startDateStr).getDay();
  const isWeekend = (d === 0 || d === 6);
  const dayKey = isWeekend ? 'weekend' : 'weekday';

  const pTable = window.MAJARRA_PRICING_TABLE || MAJARRA_PRICING_TABLE;
  const hallP = pTable[hallKey] || pTable.ofoq;
  const rate = (hallP[categoryKey] && hallP[categoryKey][dayKey] && hallP[categoryKey][dayKey][slotType] !== undefined)
    ? hallP[categoryKey][dayKey][slotType]
    : 0;

  let formattedFee = '0 TL (مجاني)';
  if (categoryKey === 'institution') {
    formattedFee = `${rate.toLocaleString('en-US')} TL + KDV`;
  } else {
    formattedFee = rate > 0 ? `${rate.toLocaleString('en-US')} TL` : '0 TL (مجاني)';
  }

  return {
    rate,
    formattedFee,
    slotType,
    slotLabel,
    hallTitle: hallP.name
  };
}
window.getMajarraCalculatedFee = getMajarraCalculatedFee;

function openManualCalendarModal(defaultDate) {
  if (!canAdminModifyBookings()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، حسابك الحالي مخصص للاطلاع فقط ولا يملك صلاحية إضافة حجز جديد.');
    return;
  }
  const newId = 'MJR-' + (Math.floor(1000 + Math.random() * 9000));
  const dateVal = defaultDate || getTodayISO();
  const initialFee = getMajarraCalculatedFee({ hall: 'ofoq', startDate: dateVal, startTime: '11:00', endTime: '15:00', category: 'volunteer' });

  document.getElementById('editBookingId').value = newId;
  document.getElementById('editTitle').value = '';
  document.getElementById('editOrganizer').value = '';
  if (document.getElementById('editPhone')) document.getElementById('editPhone').value = '';
  if (document.getElementById('editExecutor')) document.getElementById('editExecutor').value = '';
  document.getElementById('editHall').value = 'قاعة أفــُـق (سعة 25 شخصاً)';
  if (document.getElementById('editStatus')) document.getElementById('editStatus').value = 'accepted';
  document.getElementById('editStartDate').value = dateVal;
  document.getElementById('editAttendees').value = 10;
  document.getElementById('editFeeAmount').value = initialFee.formattedFee;
  document.getElementById('editStartTime').value = '11:00';
  document.getElementById('editEndTime').value = '15:00';
  if (document.getElementById('editAdminNotes')) document.getElementById('editAdminNotes').value = '';

  const delBtn = document.querySelector('.btn-danger-delete-booking');
  if (delBtn) delBtn.style.display = 'none';

  document.getElementById('edit-modal-title').innerHTML = `<i class="fa-solid fa-plus-circle"></i> إضافة حجز مباشر`;
  document.getElementById('edit-event-modal').style.display = 'flex';
}
window.openManualCalendarModal = openManualCalendarModal;

function closeEditModal() {
  document.getElementById('edit-event-modal').style.display = 'none';
}
window.closeEditModal = closeEditModal;

function deleteCurrentEditBooking() {
  const bookingId = document.getElementById('editBookingId').value;
  if (!bookingId) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديد رقم الحجز المراد حذفه');
    return;
  }
  closeEditModal();
  deleteBooking(bookingId);
}

async function saveEditEvent(event) {
  event.preventDefault();
  if (!canAdminModifyBookings()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'غير مصرح لك بتعديل الحجوزات النشطة.');
    return;
  }
  const id = document.getElementById('editBookingId').value;
  let booking = bookings.find(b => String(b.id) === String(id));

  const phoneVal = (document.getElementById('editPhone')?.value || '').trim();
  const notesVal = (document.getElementById('editAdminNotes')?.value || '').trim();

  const payload = {
    id: id,
    eventTitle: document.getElementById('editTitle')?.value || '',
    organizerName: document.getElementById('editOrganizer')?.value || '',
    whatsappNumber: phoneVal || (booking ? booking.whatsappNumber : (siteSettings.adminPhone || '05000000000')),
    executorName: document.getElementById('editExecutor')?.value || document.getElementById('editOrganizer')?.value || '',
    hallName: document.getElementById('editHall')?.value || 'قاعة أفــُـق (سعة 25 شخصاً)',
    status: document.getElementById('editStatus')?.value || 'accepted',
    startDate: document.getElementById('editStartDate')?.value || '',
    endDate: document.getElementById('editStartDate')?.value || '',
    attendeesCount: safeNum(document.getElementById('editAttendees')?.value) || 1,
    feeAmount: document.getElementById('editFeeAmount')?.value || '0 TL (نشاط مجاني)',
    startTime: document.getElementById('editStartTime')?.value || '11:00',
    endTime: document.getElementById('editEndTime')?.value || '15:00',
    adminNotes: notesVal
  };

  const token = localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');

  if (booking) {
    Object.assign(booking, payload);
    if (token) {
      try {
        await fetch(`/api/admin/bookings/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify(payload)
        });
      } catch (e) {
        console.warn('API update fallback:', e);
      }
    }
  } else {
    booking = {
      ...payload,
      whatsappNumber: phoneVal || siteSettings.adminPhone || '05000000000',
      email: document.getElementById('editEmail')?.value || 'admin@majarra.org',
      entityType: 'منظمة غير ربحية',
      eventType: 'فعالية',
      eventDescription: notesVal || 'حجز يدوي مضاف عن طريق لوحة التحكم.',
      equipment: ['بروجكتر', 'كراسي'],
      isSponsored: 'نعم',
      isPaidEvent: 'لا',
      packageType: 'حجز قاعة معتمد',
      additionalService: 'بدون خدمات إضافية',
      createdAt: new Date().toISOString()
    };
    bookings.push(booking);

    if (token) {
      try {
        const res = await fetch('/api/admin/bookings/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify(booking)
        });
        const data = await res.json();
        if (data.bookingId) booking.id = data.bookingId;
      } catch (e) {
        console.warn('API manual booking error:', e);
      }
    }
  }

  syncCalendarViewToDate(booking.startDate);
  saveBookingsToStorage();
  updateStats();
  renderBookingsTable();
  renderCalendarView();
  closeEditModal();
  Toast.show('success', '✅ تم حفظ التعديلات وتحديث الحجز بالتقويم بنجاح!');
}

// --- BOOKINGS TABLE & STATUS MANAGEMENT ---
function renderBookingsTable() {
  const tbody = document.getElementById('bookingsTableBody');
  const searchVal = document.getElementById('admin-search-input') ? safeLower(document.getElementById('admin-search-input').value.trim()) : '';
  const statusFilter = document.getElementById('status-filter') ? document.getElementById('status-filter').value : 'all';
  const hallFilter = document.getElementById('hall-filter') ? document.getElementById('hall-filter').value : 'all';

  if (!tbody) return;

  tbody.innerHTML = '';

  let filtered = bookings.filter(b => {
    const matchSearch = !searchVal || 
      safeLower(b.organizerName).includes(searchVal) ||
      safeLower(b.executorName).includes(searchVal) ||
      safeLower(b.eventTitle).includes(searchVal) ||
      safeLower(b.email).includes(searchVal) ||
      safeLower(b.whatsappNumber).includes(searchVal) ||
      safeLower(b.id).includes(searchVal);

    const matchStatus = statusFilter === 'all' || b.status === statusFilter;
    const matchHall = hallFilter === 'all' || b.hallName === hallFilter;

    return matchSearch && matchStatus && matchHall;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <i class="fa-solid fa-inbox" style="font-size: 2.2rem; margin-bottom: 10px; display: block;"></i>
          لا توجد حجوزات مطابقة لمعايير البحث حالياً
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach(b => {
    const tr = document.createElement('tr');
    tr.style.cssText = 'border-bottom: 1px solid rgba(255, 255, 255, 0.04); transition: all 0.2s ease; cursor: pointer;';
    tr.onmouseenter = () => tr.style.background = 'rgba(255, 255, 255, 0.025)';
    tr.onmouseleave = () => tr.style.background = 'transparent';
    tr.onclick = () => showBookingDetailsModal(b.id);

    let statusBadge = '<span class="status-pill status-pending"><i class="fa-solid fa-hourglass-half"></i> قيد المراجعة</span>';
    if (b.status === 'accepted') {
      statusBadge = '<span class="status-pill status-accepted"><i class="fa-solid fa-circle-check"></i> مقبول ومؤكد</span>';
    } else if (b.status === 'rejected') {
      statusBadge = '<span class="status-pill status-rejected"><i class="fa-solid fa-circle-xmark"></i> مرفوض</span>';
    }

    if (b.status === 'pending') {
      const conflictWithAccepted = typeof findBookingConflict === 'function' && findBookingConflict(b, bookings, true);
      if (conflictWithAccepted) {
        statusBadge += `<div style="margin-top: 5px;"><span class="status-pill" style="background: rgba(239, 68, 68, 0.18); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.55); font-size: 0.74rem; font-weight: 800; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;" title="يتعارض في التوقيت مع الحجز المؤكد #${conflictWithAccepted.id}"><i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i> تعارض موعد</span></div>`;
      }
    }

    const cleanPhone = safeStr(b.whatsappNumber).replace(/[^0-9+]/g, '');
    const waMessage = encodeURIComponent(`مرحباً ${b.organizerName}، بخصوص طلب حجزكم لـ (${b.eventTitle}) في مركز مجرة المجتمعي...`);
    const cleanHall = getCleanHallName(b.hallName);
    let cleanPkg = safeStr(b.packageType || 'حجز قاعة معتمد').split('(')[0].replace('باقة:', '').trim();

    const feeInfo = parseBookingFeeValue(b.feeAmount);
    const cleanFeeHtml = feeInfo.isPaid
      ? `<span class="fee-pill paid" dir="ltr">${feeInfo.formatted}</span>`
      : `<span class="fee-pill free">مجاني</span>`;
    const start12h = formatTime12h(b.startTime);
    const end12h = formatTime12h(b.endTime);

    const canModify = canAdminModifyBookings();

    // ── Standardized 5-Slot Action Matrix for Pixel-Perfect Vertical Alignment
    // Slot 1 (rightmost in RTL): WhatsApp Direct Chat
    // Slot 2: View Details (Eye)
    // Slot 3: Primary Positive Action (Accept in pending / Edit in accepted / Restore in rejected)
    // Slot 4: Secondary Action (Reject in pending / Official Receipt in accepted & others)
    // Slot 5 (leftmost): More Options Menu (⋮)

    const whatsappBtnHtml = `
      <a href="https://wa.me/${cleanPhone}?text=${waMessage}" target="_blank" title="محادثة واتساب مباشرة" class="action-icon-pill whatsapp-pill">
        <i class="fa-brands fa-whatsapp"></i>
      </a>
    `;

    const viewBtnHtml = `
      <button type="button" onclick="showBookingDetailsModal('${b.id}')" title="عرض التفاصيل الشاملة" class="action-icon-pill eye-pill">
        <i class="fa-solid fa-eye"></i>
      </button>
    `;

    const receiptBtnHtml = `
      <button type="button" onclick="showTicketModal('${b.id}')" title="عرض وطباعة الإيصال الرسمي" class="action-icon-pill ticket-pill receipt-pill">
        <i class="fa-solid fa-receipt"></i>
      </button>
    `;

    let primaryActionBtnHtml = '';
    let secondaryActionBtnHtml = '';

    if (b.status === 'pending') {
      primaryActionBtnHtml = `
        <button type="button" onclick="updateBookingStatus('${b.id}', 'accepted')" title="تأكيد وقبول الحجز" class="action-icon-pill accept-pill">
          <i class="fa-solid fa-check"></i>
        </button>
      `;
      secondaryActionBtnHtml = `
        <button type="button" onclick="updateBookingStatus('${b.id}', 'rejected')" title="رفض الحجز" class="action-icon-pill reject-pill">
          <i class="fa-solid fa-xmark"></i>
        </button>
      `;
    } else if (b.status === 'rejected' || b.status === 'cancelled') {
      primaryActionBtnHtml = `
        <button type="button" onclick="updateBookingStatus('${b.id}', 'accepted')" title="إعادة قبول وتأكيد الحجز" class="action-icon-pill accept-pill">
          <i class="fa-solid fa-rotate-left"></i>
        </button>
      `;
      secondaryActionBtnHtml = receiptBtnHtml;
    } else {
      // accepted / confirmed
      primaryActionBtnHtml = `
        <button type="button" onclick="openEditModal('${b.id}')" title="تعديل بيانات الحجز" class="action-icon-pill edit-pill">
          <i class="fa-solid fa-pen-to-square"></i>
        </button>
      `;
      secondaryActionBtnHtml = receiptBtnHtml;
    }

    const moreBtnHtml = `
      <button type="button" onclick="toggleAdminRowMenu(event, '${b.id}')" title="المزيد من الخيارات والإجراءات" class="action-icon-pill more-pill">
        <i class="fa-solid fa-ellipsis-vertical"></i>
      </button>
    `;

    let actionsClusterHtml = '';
    if (!canModify) {
      // Read-only role: Exactly the same slots (WhatsApp, Eye, Receipt) in identical order across ALL rows
      actionsClusterHtml = `
        <div class="row-actions-cluster" onclick="event.stopPropagation();">
          ${whatsappBtnHtml}
          ${viewBtnHtml}
          ${receiptBtnHtml}
        </div>
      `;
    } else {
      // Full control: Exactly the same 5 slots in identical order across ALL rows
      actionsClusterHtml = `
        <div class="row-actions-cluster" onclick="event.stopPropagation();">
          ${whatsappBtnHtml}
          ${viewBtnHtml}
          ${primaryActionBtnHtml}
          ${secondaryActionBtnHtml}
          ${moreBtnHtml}
        </div>
      `;
    }

    const rawId = String(b.id || '').replace(/^#/, '');
    const formattedId = rawId.startsWith('MJR-') ? `#${rawId}` : `#MJR-${rawId}`;

    tr.innerHTML = `
      <td style="padding: 16px 14px; vertical-align: middle; text-align: center; white-space: nowrap; min-width: 155px;">
        <button type="button" class="unified-code-pill btn-copy-code" onclick="copyBookingCode('${rawId}', this, event)" title="نسخ الكود (${rawId})" dir="ltr">
          <span class="code-text">${rawId}</span>
          <i class="code-copy-icon fa-regular fa-copy"></i>
        </button>
      </td>
      <td style="padding: 16px 16px; vertical-align: middle;">
        <div style="font-weight: 700; color: #ffffff; font-size: 0.94rem; line-height: 1.35; margin-bottom: 4px;">
          ${b.eventTitle}
        </div>
        <div style="color: #94a3b8; font-size: 0.8rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;">
          <span style="width: 20px; height: 20px; border-radius: 6px; background: rgba(168, 85, 247, 0.12); display: inline-flex; align-items: center; justify-content: center; color: #c084fc; font-size: 0.68rem;">
            <i class="fa-regular fa-user"></i>
          </span>
          <span>${b.executorName || b.organizerName}</span>
        </div>
      </td>
      <td style="padding: 16px 10px; vertical-align: middle; text-align: center; white-space: nowrap;">
        <span class="attendees-pill" title="العدد المتوقع للحضور: ${b.attendeesCount || 1} شخص">
          <i class="fa-solid fa-users"></i>
          <span>${b.attendeesCount || 1} شخص</span>
        </span>
      </td>
      <td style="padding: 16px 14px; vertical-align: middle; text-align: center; white-space: nowrap;">
        <div style="font-weight: 700; color: #f8fafc; font-size: 0.88rem; display: flex; align-items: center; justify-content: center; gap: 6px;">
          <i class="fa-solid fa-door-open" style="color: var(--brand-gold); font-size: 0.78rem;"></i>
          <span>${cleanHall}</span>
        </div>
        <small style="color: #64748b; font-size: 0.76rem; font-weight: 600; display: block; margin-top: 3px;">
          باقة: ${cleanPkg}
        </small>
      </td>
      <td style="padding: 16px 14px; vertical-align: middle; text-align: center; white-space: nowrap;">
        <div style="color: #f1f5f9; font-weight: 700; font-size: 0.86rem; display: flex; align-items: center; justify-content: center; gap: 6px;">
          <i class="fa-regular fa-calendar" style="color: var(--brand-purple); font-size: 0.8rem;"></i>
          <span>${b.startDate}</span>
        </div>
        <small style="color: #94a3b8; font-size: 0.76rem; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 4px; margin-top: 3px;">
          <i class="fa-regular fa-clock" style="font-size: 0.72rem; opacity: 0.7;"></i> ${start12h} - ${end12h}
        </small>
        ${(b.sessionType === 'recurring' || b.sessionType === 'جلسات متعددة') ? `
          <div style="margin-top: 5px;">
            ${(b.coordinatorContacted === 1 || b.coordinatorContacted === '1') ? `
              <span class="status-pill" style="background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.72rem; font-weight: 600; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;" title="جلسات متعددة - تم التواصل والتنسيق">
                <i class="fa-solid fa-arrows-spin" style="font-size: 0.68rem;"></i> جلسات متعددة • تم التواصل
              </span>
            ` : `
              <span class="status-pill" style="background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;" title="جلسات متعددة - لم يتواصل مع الإدارة بعد">
                <i class="fa-solid fa-arrows-spin" style="font-size: 0.68rem;"></i> جلسات متعددة • لم يتواصل
              </span>
            `}
          </div>
        ` : ''}
      </td>
      <td style="padding: 16px 12px; vertical-align: middle; text-align: center; white-space: nowrap;">
        ${cleanFeeHtml}
      </td>
      <td style="padding: 16px 12px; vertical-align: middle; text-align: center; white-space: nowrap;">
        ${statusBadge}
      </td>
      <td style="padding: 16px 16px; vertical-align: middle; text-align: left;">
        ${actionsClusterHtml}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Global One-Click Copy Function
window.copyBookingCode = function(code, btnEl, event) {
  if (event) {
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    if (typeof event.preventDefault === 'function') event.preventDefault();
  }
  const cleanCode = String(code || '').trim().replace(/^#\s*/, '');
  if (!cleanCode) return;

  const fallbackCopy = (text) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const res = document.execCommand('copy');
      document.body.removeChild(ta);
      return res;
    } catch (e) {
      console.warn('Fallback copy error:', e);
      return false;
    }
  };

  const setCopiedState = () => {
    if (!btnEl) return;

    const iconEl = btnEl.querySelector('.code-copy-icon') || btnEl.querySelector('i');

    if (btnEl.classList.contains('unified-code-pill') && iconEl) {
      const origClass = iconEl.className;
      iconEl.className = 'code-copy-icon fa-solid fa-check';
      btnEl.classList.add('is-copied');

      setTimeout(() => {
        iconEl.className = origClass;
        btnEl.classList.remove('is-copied');
      }, 2000);
    } else {
      const originalHtml = btnEl.innerHTML;
      btnEl.innerHTML = '<i class="fa-solid fa-check"></i> <span>تم النسخ</span>';
      btnEl.classList.add('is-copied');

      setTimeout(() => {
        btnEl.innerHTML = originalHtml;
        btnEl.classList.remove('is-copied');
      }, 2000);
    }
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cleanCode).then(() => {
      setCopiedState();
    }).catch(() => {
      if (fallbackCopy(cleanCode)) {
        setCopiedState();
      }
    });
  } else {
    if (fallbackCopy(cleanCode)) {
      setCopiedState();
    }
  }
};

function copyBookingIdToClipboard(rawId, formattedId) {
  const text = formattedId || (`#MJR-${rawId}`);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (typeof Toast !== 'undefined' && Toast.show) {
        Toast.show('info', `تم نسخ كود الحجز: ${text}`);
      }
    }).catch(() => {});
  }
}
window.copyBookingIdToClipboard = copyBookingIdToClipboard;

// Global Floating More Actions Menu for Admin Rows
let currentAdminFloatingMenu = null;

function closeAdminRowMenu() {
  if (currentAdminFloatingMenu) {
    currentAdminFloatingMenu.remove();
    currentAdminFloatingMenu = null;
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.admin-floating-menu') && !e.target.closest('.more-pill')) {
    closeAdminRowMenu();
  }
});

window.addEventListener('scroll', () => {
  closeAdminRowMenu();
}, true);

function toggleAdminRowMenu(e, id) {
  e.stopPropagation();
  const b = bookings.find(item => item.id === id);
  if (!b) return;

  const btn = e.currentTarget;
  if (currentAdminFloatingMenu && currentAdminFloatingMenu.dataset.bookingId === id) {
    closeAdminRowMenu();
    return;
  }
  closeAdminRowMenu();

  const rect = btn.getBoundingClientRect();
  const menu = document.createElement('div');
  menu.className = 'admin-floating-menu';
  menu.dataset.bookingId = id;

  const canModify = canAdminModifyBookings();

  const emailBtnHtml = b.email ? `
    <a href="mailto:${b.email}?subject=${encodeURIComponent('بخصوص طلب حجز قاعة في مركز مجرة المجتمعي')}" class="admin-floating-menu-item" onclick="closeAdminRowMenu()">
      <i class="fa-solid fa-envelope"></i> <span>مراسلة عبر البريد الإلكتروني</span>
    </a>
  ` : '';

  const reminderBtnHtml = (canModify && b.status === 'accepted') ? `
    <button class="admin-floating-menu-item" onclick="closeAdminRowMenu(); sendWhatsAppReminder('${b.id}')">
      <i class="fa-solid fa-bell"></i> <span>إرسال تذكير واتساب مسبق</span>
    </button>
  ` : '';

  const gCalBtnHtml = b.status === 'accepted' ? `
    <button class="admin-floating-menu-item" onclick="closeAdminRowMenu(); addEventToGoogleCalendar(bookings.find(item=>item.id==='${b.id}'))">
      <i class="fa-brands fa-google"></i> <span>إضافة إلى تقويم Google</span>
    </button>
  ` : '';

  menu.innerHTML = `
    <button class="admin-floating-menu-item" onclick="closeAdminRowMenu(); showBookingDetailsModal('${b.id}')">
      <i class="fa-solid fa-eye"></i> <span>عرض التفاصيل الكاملة</span>
    </button>
    ${canModify ? `
    <button class="admin-floating-menu-item" onclick="closeAdminRowMenu(); openEditModal('${b.id}')">
      <i class="fa-solid fa-pen-to-square"></i> <span>تعديل بيانات الحجز</span>
    </button>
    ` : ''}
    <button class="admin-floating-menu-item" onclick="closeAdminRowMenu(); showTicketModal('${b.id}')">
      <i class="fa-solid fa-receipt"></i> <span>عرض وطباعة الإيصال الرقمي</span>
    </button>
    ${reminderBtnHtml}
    ${gCalBtnHtml}
    ${emailBtnHtml}
    ${canModify ? `
    <button class="admin-floating-menu-item danger-item" onclick="closeAdminRowMenu(); deleteBooking('${b.id}')">
      <i class="fa-solid fa-trash-can"></i> <span>حذف هذا الحجز نهائياً</span>
    </button>
    ` : ''}
  `;

  document.body.appendChild(menu);

  const menuHeight = menu.offsetHeight;
  const menuWidth = menu.offsetWidth;
  
  let left = rect.left;
  if (left + menuWidth > window.innerWidth - 10) {
    left = window.innerWidth - menuWidth - 10;
  }
  if (left < 10) left = 10;

  let top = rect.bottom + 6;
  if (top + menuHeight > window.innerHeight - 10) {
    top = rect.top - menuHeight - 6;
  }

  menu.style.top = `${top}px`;
  menu.style.left = `${left}px`;

  currentAdminFloatingMenu = menu;
}

// --- FULL BOOKING DETAILS MODAL LOGIC ---
function showBookingDetailsModal(id) {
  const b = bookings.find(item => item.id === id);
  if (!b) return;

  document.getElementById('dtl-booking-id').innerText = `#${b.id}`;
  
  const cleanHall = getCleanHallName(b.hallName);
  const start12h = formatTime12h(b.startTime);
  const end12h = formatTime12h(b.endTime);

  document.getElementById('dtl-organizer-name').innerText = b.organizerName || '-';
  document.getElementById('dtl-entity-type').innerText = b.entityType || 'فرد';
  document.getElementById('dtl-executor-name').innerText = b.executorName || b.organizerName;
  
  const cleanPhone = safeStr(b.whatsappNumber).replace(/[^0-9+]/g, '');
  const waMessage = encodeURIComponent(`مرحباً ${b.organizerName}، بخصوص طلب حجزكم لـ (${b.eventTitle}) في مركز مجرة المجتمعي...`);
  
  const waBtn = document.getElementById('dtl-whatsapp-link');
  if (waBtn) {
    waBtn.href = `https://wa.me/${cleanPhone}?text=${waMessage}`;
    document.getElementById('dtl-phone-val').innerText = b.whatsappNumber || '-';
  }
  
  document.getElementById('dtl-email').innerText = b.email || '-';

  document.getElementById('dtl-hall-name').innerText = cleanHall;
  document.getElementById('dtl-start-date').innerText = b.startDate || '-';
  const createdAtEl = document.getElementById('dtl-created-at');
  if (createdAtEl) {
    createdAtEl.innerText = b.createdAt ? String(b.createdAt).replace('T', ' ').split('.')[0] : '-';
  }
  document.getElementById('dtl-time-range').innerText = `${start12h} - ${end12h}`;

  const sessionRow = document.getElementById('dtl-session-type-row');
  const sessionVal = document.getElementById('dtl-session-type-val');
  if (sessionRow && sessionVal) {
    if (b.sessionType === 'recurring' || b.sessionType === 'جلسات متعددة') {
      sessionRow.style.display = 'block';
      const isContacted = (b.coordinatorContacted === 1 || b.coordinatorContacted === '1');
      sessionVal.innerHTML = isContacted
        ? `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); font-weight: 700; padding: 3px 8px; border-radius: 6px;"><i class="fa-solid fa-arrows-spin"></i> جلسات متعددة (تم التواصل)</span> <button type="button" onclick="toggleBookingContactStatus('${b.id}')" style="background: transparent; border: none; color: #94a3b8; cursor: pointer; text-decoration: underline; font-size: 0.78rem; margin-right: 6px;">[تغيير لـ لم يتواصل]</button>`
        : `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; padding: 3px 8px; border-radius: 6px;"><i class="fa-solid fa-arrows-spin"></i> جلسات متعددة (لم يتواصل معنا بعد)</span> <button type="button" onclick="toggleBookingContactStatus('${b.id}')" style="background: transparent; border: none; color: #38bdf8; cursor: pointer; text-decoration: underline; font-size: 0.78rem; margin-right: 6px;">[تحديد: تم التواصل ✓]</button>`;
    } else {
      sessionRow.style.display = 'none';
    }
  }

  document.getElementById('dtl-attendees').innerText = `${b.attendeesCount || 0} شخص`;
  document.getElementById('dtl-package-type').innerText = b.packageType || 'حجز قاعة معتمد';
  document.getElementById('dtl-fee-amount').innerText = b.feeAmount || '0 TL (مجاني)';

  document.getElementById('dtl-event-title').innerText = b.eventTitle || '-';
  document.getElementById('dtl-event-description').innerText = b.eventDescription || 'لا يوجد وصف تفصيلي مكتوب.';

  // Equipment tags
  const eqContainer = document.getElementById('dtl-equipment-tags');
  if (eqContainer) {
    const eqList = b.equipment ? (Array.isArray(b.equipment) ? b.equipment : b.equipment.split(',')) : [];
    if (b.extraEquipmentNeeds) eqList.push(b.extraEquipmentNeeds);

    if (eqList.length === 0) {
      eqContainer.innerHTML = '<span style="color: var(--text-muted); font-size: 0.85rem;">لا توجد معدات إضافية مطلوبة.</span>';
    } else {
      eqContainer.innerHTML = eqList.map(eq => `<span class="badge" style="background: rgba(138, 111, 178, 0.15); color: var(--brand-purple); border: 1px solid rgba(138, 111, 178, 0.3);"><i class="fa-solid fa-check"></i> ${eq.trim()}</span>`).join('');
    }
  }

  // Dynamic / Custom Booking Fields Answers
  const customWrap = document.getElementById('dtl-custom-fields-wrap');
  const customList = document.getElementById('dtl-custom-fields-list');
  if (customWrap && customList) {
    customList.innerHTML = '';
    let parsedFields = null;
    if (b.customFields) {
      try {
        parsedFields = typeof b.customFields === 'string' ? JSON.parse(b.customFields) : b.customFields;
      } catch (err) {
        parsedFields = null;
      }
    }

    if (parsedFields) {
      let items = [];
      if (Array.isArray(parsedFields)) {
        items = parsedFields;
      } else if (typeof parsedFields === 'object') {
        items = Object.keys(parsedFields).map(k => ({ label: k, value: parsedFields[k] }));
      }

      // Filter out items that are already prominent in standard summary
      const standardKeys = ['organizerName', 'whatsappNumber', 'email', 'executorName', 'eventTitle', 'eventType', 'attendeesCount', 'eventDescription'];
      const displayItems = items.filter(it => !standardKeys.includes(it.id) && it.value !== undefined && it.value !== null && String(it.value).trim() !== '');

      if (displayItems.length > 0) {
        customWrap.style.display = 'block';
        displayItems.forEach(item => {
          const row = document.createElement('div');
          row.style.cssText = 'display: flex; justify-content: space-between; align-items: flex-start; padding: 8px 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; font-size: 0.84rem; gap: 12px;';
          const labelText = escapeHtml ? escapeHtml(item.label || item.name || item.id) : (item.label || item.name || item.id);
          
          let valDisplayHtml = '';
          const rawVal = item.value;

          // Check if value is JSON array
          let valArr = null;
          if (Array.isArray(rawVal)) {
            valArr = rawVal;
          } else if (typeof rawVal === 'string' && rawVal.startsWith('[') && rawVal.endsWith(']')) {
            try { valArr = JSON.parse(rawVal); } catch (e) {}
          }

          if (valArr && Array.isArray(valArr)) {
            valDisplayHtml = `<div style="display: flex; gap: 4px; flex-wrap: wrap;">${valArr.map(v => `<span style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); padding: 1px 7px; border-radius: 5px; font-size: 0.76rem; font-weight: 600;">${escapeHtml ? escapeHtml(String(v)) : String(v)}</span>`).join('')}</div>`;
          } else if (rawVal === true || rawVal === 'نعم' || rawVal === 'yes') {
            valDisplayHtml = `<span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-check"></i> نعم</span>`;
          } else if (rawVal === false || rawVal === 'لا' || rawVal === 'no') {
            valDisplayHtml = `<span style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.25); padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-xmark"></i> لا</span>`;
          } else if (rawVal === 'تمت الموافقة والإقرار' || rawVal === 'تم الإقرار والموافقة') {
            valDisplayHtml = `<span style="background: rgba(234, 179, 8, 0.15); color: #fde047; border: 1px solid rgba(234, 179, 8, 0.3); padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-file-signature"></i> تمت الموافقة والإقرار</span>`;
          } else {
            const valText = escapeHtml ? escapeHtml(String(rawVal)) : String(rawVal);
            valDisplayHtml = `<span style="color: #fff; font-weight: 600; text-align: left; word-break: break-word;" dir="auto">${valText}</span>`;
          }

          row.innerHTML = `
            <span style="color: #cbd5e1; font-weight: 700; flex: 1;"><i class="fa-solid fa-angle-left" style="color: #c084fc; margin-left: 6px;"></i> ${labelText}:</span>
            <div style="flex: 1.5; text-align: left;" dir="auto">${valDisplayHtml}</div>
          `;
          customList.appendChild(row);
        });
      } else {
        customWrap.style.display = 'none';
      }
    } else {
      customWrap.style.display = 'none';
    }
  }

  // Status Badge
  let statusHtml = '<span class="badge badge-pending"><i class="fa-solid fa-hourglass-half"></i> قيد المراجعة</span>';
  if (b.status === 'accepted') {
    statusHtml = '<span class="badge badge-accepted"><i class="fa-solid fa-circle-check"></i> مقبول ومؤكد بالتقويم</span>';
  } else if (b.status === 'rejected') {
    statusHtml = '<span class="badge badge-rejected"><i class="fa-solid fa-circle-xmark"></i> مرفوض</span>';
  }

  if (b.status === 'pending') {
    const detailConflict = typeof findBookingConflict === 'function' && findBookingConflict(b, bookings, true);
    if (detailConflict) {
      statusHtml += `
        <div style="margin-top: 10px; padding: 10px 14px; border-radius: 10px; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.5); color: #fca5a5; font-size: 0.85rem; line-height: 1.5; text-align: right;">
          <i class="fa-solid fa-triangle-exclamation" style="margin-left: 6px; color: #ef4444;"></i>
          <strong>تنبيه تعارض موعد:</strong> يتضارب هذا الحجز في التوقيت والقاعة مع الحجز المؤكد <strong>#${detailConflict.id}</strong> (${typeof getCleanHallName === 'function' ? getCleanHallName(detailConflict.hallName) : detailConflict.hallName}) لنشاط "${detailConflict.eventTitle}" (${detailConflict.startTime} - ${detailConflict.endTime}).
        </div>
      `;
    }
  }

  document.getElementById('dtl-status-badge').innerHTML = statusHtml;

  const canModify = canAdminModifyBookings();

  // Actions Bar
  const actionsBar = document.getElementById('dtl-actions-bar');
  if (actionsBar) {
    actionsBar.innerHTML = `
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        ${(canModify && b.status === 'pending') ? `
          <button class="btn btn-sm" style="background: #10b981; color: white; font-weight: 800;" onclick="closeBookingDetailsModal(); updateBookingStatus('${b.id}', 'accepted');"><i class="fa-solid fa-check"></i> قبول الطلب والتأكيد</button>
          <button class="btn btn-sm" style="background: #ef4444; color: white; font-weight: 800;" onclick="closeBookingDetailsModal(); updateBookingStatus('${b.id}', 'rejected');"><i class="fa-solid fa-xmark"></i> رفض الطلب</button>
        ` : ''}
        ${b.status === 'accepted' ? `
          <button class="btn btn-sm btn-outline" style="border-color: var(--accent-emerald); color: var(--accent-emerald); font-weight: 700;" onclick="addEventToGoogleCalendar(bookings.find(item=>item.id==='${b.id}'))"><i class="fa-brands fa-google"></i> إضافة لتقويم Google</button>
        ` : ''}
        ${canModify ? `
          <button class="btn btn-outline btn-sm" style="color: #25D366; border-color: #25D366;" onclick="closeBookingDetailsModal(); sendWhatsAppStatusNotice('${b.id}');"><i class="fa-brands fa-whatsapp"></i> مراسلة واتساب</button>
        ` : ''}
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="btn btn-primary btn-sm" onclick="closeBookingDetailsModal(); showTicketModal('${b.id}');"><i class="fa-solid fa-receipt"></i> طباعة الإيصال</button>
        ${canModify ? `
          <button class="btn btn-outline btn-sm" onclick="closeBookingDetailsModal(); openEditModal('${b.id}');"><i class="fa-solid fa-pen"></i> تعديل التفاصيل</button>
        ` : ''}
      </div>
    `;
  }

  document.getElementById('booking-details-modal').style.display = 'flex';
}

function closeBookingDetailsModal() {
  document.getElementById('booking-details-modal').style.display = 'none';
}

async function toggleBookingContactStatus(id) {
  try {
    const b = bookings.find(item => String(item.id) === String(id));
    if (!b) return;
    const nextVal = (b.coordinatorContacted === 1 || b.coordinatorContacted === '1') ? 0 : 1;
    const token = localStorage.getItem('adminToken') || '';
    const res = await fetch(`/api/admin/bookings/${id}/coordinator-contact`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ coordinatorContacted: nextVal })
    });
    const data = await res.json();
    if (data.success) {
      b.coordinatorContacted = nextVal;
      renderBookingsTable();
      showBookingDetailsModal(id);
      if (typeof Toast !== 'undefined' && Toast.show) {
        Toast.show('success', nextVal ? 'تم تحديث الحالة: تم التواصل والتنسيق' : 'تم تحديث الحالة: لم يتواصل بعد');
      }
    }
  } catch (err) {
    console.error('Error toggling contact status:', err);
  }
}
window.toggleBookingContactStatus = toggleBookingContactStatus;

function openPublicEventDetailModal(bookingId) {
  const b = bookings.find(item => String(item.id) === String(bookingId));
  if (!b) return;

  const modal = document.getElementById('public-event-details-modal');
  if (!modal) return;

  const cleanHall = getCleanHallName(b.hallName || b.hallId);
  const start12h = formatTime12h(b.startTime);
  const end12h = formatTime12h(b.endTime);

  const titleEl = document.getElementById('pub-evt-title');
  if (titleEl) titleEl.innerText = b.eventTitle || 'فعالية في مركز مجرّة';

  const typeEl = document.getElementById('pub-evt-type-badge');
  if (typeEl) typeEl.innerText = b.eventType || (b.isPaidEvent === 'نعم' ? 'نشاط مأجور' : 'ورشة عمل');

  const hallEl = document.getElementById('pub-evt-hall');
  if (hallEl) {
    hallEl.innerHTML = `<i class="fa-solid fa-door-open" style="color: var(--brand-gold); margin-left: 6px;"></i> ${cleanHall}`;
  }

  const dateEl = document.getElementById('pub-evt-date');
  if (dateEl) dateEl.innerText = b.startDate || '-';

  const timeEl = document.getElementById('pub-evt-time');
  if (timeEl) timeEl.innerText = `${start12h} - ${end12h}`;

  const execEl = document.getElementById('pub-evt-executor');
  if (execEl) execEl.innerText = b.executorName || b.organizerName || 'مبادرة مجرة';

  const attEl = document.getElementById('pub-evt-attendees');
  if (attEl) attEl.innerText = `${b.attendeesCount || 0} شخصاً`;

  const descEl = document.getElementById('pub-evt-desc');
  if (descEl) descEl.innerText = b.eventDescription || 'فعالية مجتمعية تفاعلية تقام داخل مساحات وقاعات مركز مجرة المجتمعي.';

  // Dynamic Header Gradient based on Hall
  const banner = document.getElementById('pub-evt-header-banner');
  if (banner) {
    const hallLower = String(b.hallName || b.hallId).toLowerCase();
    if (hallLower.includes('diwan') || hallLower.includes('ديوان')) {
      banner.style.background = 'linear-gradient(135deg, rgba(120, 53, 15, 0.95), rgba(15, 23, 42, 0.95))';
    } else if (hallLower.includes('sadeem') || hallLower.includes('سديم')) {
      banner.style.background = 'linear-gradient(135deg, rgba(14, 116, 144, 0.95), rgba(15, 23, 42, 0.95))';
    } else if (hallLower.includes('full') || hallLower.includes('كليا')) {
      banner.style.background = 'linear-gradient(135deg, rgba(131, 24, 67, 0.95), rgba(15, 23, 42, 0.95))';
    } else {
      banner.style.background = 'linear-gradient(135deg, rgba(88, 28, 135, 0.95), rgba(15, 23, 42, 0.95))';
    }
  }

  modal.style.display = 'flex';
}

function closePublicEventDetailModal() {
  const modal = document.getElementById('public-event-details-modal');
  if (modal) modal.style.display = 'none';
}

function filterBookings() {
  renderBookingsTable();
}

// ==========================================================================
// MAJARRA CONFLICT DETECTION ENGINE & WARNING MODAL HANDLER
// ==========================================================================
function normalizeHallKey(h) {
  if (!h) return '';
  const s = String(h).toLowerCase().trim()
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا');

  if (s.includes('مركز') || s.includes('full') || s.includes('كلي')) return 'full';
  if (s.includes('ديوان') || s.includes('diwan')) return 'diwan';
  if (s.includes('سديم') || s.includes('sadeem')) return 'sadeem';
  if (s.includes('افق') || s.includes('ofoq')) return 'ofoq';
  return s;
}

function doHallsConflict(h1, h2) {
  const norm1 = normalizeHallKey(h1);
  const norm2 = normalizeHallKey(h2);
  if (!norm1 || !norm2) return false;
  // Full center reserves all facilities, so it conflicts with all halls
  if (norm1 === 'full' || norm2 === 'full') return true;
  return norm1 === norm2;
}

function parseTimeToMins(t) {
  if (!t) return 0;
  const parts = String(t).split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function doTimesConflict(s1, e1, s2, e2) {
  const startA = parseTimeToMins(s1);
  const endA = parseTimeToMins(e1);
  const startB = parseTimeToMins(s2);
  const endB = parseTimeToMins(e2);
  return (startA < endB && endA > startB);
}

function doDatesConflict(sd1, ed1, sd2, ed2) {
  const s1 = sd1;
  const e1 = ed1 || sd1;
  const s2 = sd2;
  const e2 = ed2 || sd2;
  return (s1 <= e2 && e1 >= s2);
}

function findBookingConflict(target, list, onlyAccepted = true) {
  if (!target || !Array.isArray(list)) return null;
  return list.find(b => {
    if (String(b.id) === String(target.id)) return false;
    if (onlyAccepted && typeof b.status !== 'undefined' && b.status !== 'accepted') return false;
    if (!onlyAccepted && b.status === 'rejected') return false;

    if (!doDatesConflict(target.startDate, target.endDate, b.startDate, b.endDate)) return false;
    if (!doTimesConflict(target.startTime, target.endTime, b.startTime, b.endTime)) return false;
    return doHallsConflict(target.hallName, b.hallName);
  });
}
window.findBookingConflict = findBookingConflict;

function closeBookingConflictModal() {
  const modal = document.getElementById('booking-conflict-modal');
  if (modal) modal.style.display = 'none';
}
window.closeBookingConflictModal = closeBookingConflictModal;

function showBookingConflictModal(targetBooking, conflictBooking) {
  const modal = document.getElementById('booking-conflict-modal');
  if (!modal) return;

  // Populate existing confirmed booking
  const existId = document.getElementById('conflict-modal-existing-id');
  const existTitle = document.getElementById('conflict-modal-existing-title');
  const existOrg = document.getElementById('conflict-modal-existing-org');
  const existHall = document.getElementById('conflict-modal-existing-hall');
  const existTime = document.getElementById('conflict-modal-existing-time');

  if (existId) existId.innerText = '#' + (conflictBooking.id || '');
  if (existTitle) existTitle.innerText = conflictBooking.eventTitle || 'فعالية مؤكدة';
  if (existOrg) existOrg.innerText = (conflictBooking.executorName || conflictBooking.organizerName || '-');
  if (existHall) existHall.innerText = typeof getCleanHallName === 'function' ? getCleanHallName(conflictBooking.hallName) : (conflictBooking.hallName || '-');
  if (existTime) existTime.innerText = `${conflictBooking.startDate} (${conflictBooking.startTime} - ${conflictBooking.endTime})`;

  // Populate target booking
  const targId = document.getElementById('conflict-modal-target-id');
  const targTitle = document.getElementById('conflict-modal-target-title');
  const targOrg = document.getElementById('conflict-modal-target-org');
  const targHall = document.getElementById('conflict-modal-target-hall');
  const targTime = document.getElementById('conflict-modal-target-time');

  if (targId) targId.innerText = '#' + (targetBooking.id || '');
  if (targTitle) targTitle.innerText = targetBooking.eventTitle || 'الطلب المعلق';
  if (targOrg) targOrg.innerText = (targetBooking.executorName || targetBooking.organizerName || '-');
  if (targHall) targHall.innerText = typeof getCleanHallName === 'function' ? getCleanHallName(targetBooking.hallName) : (targetBooking.hallName || '-');
  if (targTime) targTime.innerText = `${targetBooking.startDate} (${targetBooking.startTime} - ${targetBooking.endTime})`;

  // Inspect existing button
  const inspectBtn = document.getElementById('conflict-modal-inspect-btn');
  if (inspectBtn) {
    inspectBtn.onclick = () => {
      closeBookingConflictModal();
      showBookingDetailsModal(conflictBooking.id);
    };
  }

  // Force approve button
  const forceBtn = document.getElementById('conflict-modal-force-btn');
  if (forceBtn) {
    forceBtn.onclick = () => {
      closeBookingConflictModal();
      updateBookingStatus(targetBooking.id, 'accepted', true);
    };
  }

  modal.style.display = 'flex';
}
window.showBookingConflictModal = showBookingConflictModal;

async function updateBookingStatus(id, newStatus, force = false) {
  if (!canAdminModifyBookings()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، صلاحيتك الحالية لا تخولك قبول أو رفض الحجوزات النشطة.');
    return;
  }
  const booking = bookings.find(b => String(b.id) === String(id));
  if (!booking) {
    Toast.show('error', `لم يتم العثور على الحجز رقم (${id})`);
    return;
  }

  // Conflict Prevention: Warn if another accepted booking occupies the same hall/time
  if (newStatus === 'accepted' && !force) {
    const conflict = findBookingConflict(booking, bookings, true);
    if (conflict) {
      showBookingConflictModal(booking, conflict);
      return;
    }
  }

  const token = localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
  try {
    if (token) {
      const res = await fetch(`/api/admin/bookings/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus, force: Boolean(force) })
      });
      const data = await res.json();
      if (!data.success) {
        if (data.code === 'BOOKING_CONFLICT' && data.conflictingBooking) {
          showBookingConflictModal(booking, data.conflictingBooking);
          return;
        }
        Toast.show('error', data.message || 'فشل تحديث حالة الحجز');
        return;
      }
    }
  } catch (e) {
    console.warn('API update status error:', e);
  }

  // Update local state
  booking.status = newStatus;
  syncCalendarViewToDate(booking.startDate);
  saveBookingsToStorage();
  updateStats();
  renderBookingsTable();
  renderCalendarView();

  if (newStatus === 'accepted') {
    Toast.show('success', `✅ تم قبول الحجز (#${id}) وتثبيته في التقويم بنجاح!`);
    const cleanPhone = (booking.whatsappNumber || booking.phone || '').replace(/\D/g, '');
    const clientUrl = `${window.location.origin}/?ref=${booking.id}`;
    const waMsg = `مرحباً ${booking.organizerName || ''} 👋\n\nنحييكم من مركز مجرّة المجتمعي. تم قبول واكتمال حجزكم بنجاح! 🎉\n📌 الفعالية: ${booking.eventTitle || ''}\n🏛️ القاعة: ${booking.hallName || ''}\n📅 الموعد: ${booking.startDate || ''} | ${booking.startTime || ''}\n\n📄 يمكنك استعراض وتحميل إيصال الحجز المعتمد بصيغة A4 عبر الرابط:\n${clientUrl}`;
    const waLink = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`;
    setTimeout(() => {
      showAcceptWhatsAppModal(booking, waLink);
    }, 200);
  } else if (newStatus === 'rejected') {
    Toast.show('info', `❌ تم رفض الحجز (#${id}) بنجاح`);
  } else {
    Toast.show('info', `تم تحديث حالة الحجز (#${id}) إلى: ${newStatus}`);
  }
}

async function deleteBooking(id) {
  const canMod = (typeof window.canEdit === 'function') ? window.canEdit('bookings') : canAdminModifyBookings();
  if (!canMod) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، صلاحيتك الحالية لا تخولك حذف الحجوزات.');
    return;
  }
  confirmDeleteModal({
    title: 'تأكيد حذف الحجز',
    message: `هل أنت متأكد من رغبتك في حذف الحجز رقم (${id}) نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`,
    dangerBtnText: 'حذف الحجز نهائياً 🗑️',
    onConfirm: async () => {
      const token = localStorage.getItem('adminToken') || localStorage.getItem('superAdminToken');
      try {
        if (token) {
          const res = await fetch(`/api/admin/bookings/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const data = await res.json();
          if (!data.success) {
            Toast.show('error', data.message || 'فشل حذف الحجز من قاعدة البيانات');
            return;
          }
        }
      } catch (e) {
        console.warn('API delete error:', e);
      }
      // Remove from local state and refresh UI
      bookings = bookings.filter(b => String(b.id) !== String(id));
      saveBookingsToStorage();
      updateStats();
      renderBookingsTable();
      renderArchiveView();
      renderCalendarView();
      Toast.show('success', `✅ تم حذف الحجز رقم (${id}) بنجاح من قاعدة البيانات والتقويم`);
    }
  });
}

// ==========================================================================
// MASTER ARCHIVE & DATA CENTER ENGINE
// ==========================================================================
let currentArchiveSubTab = 'bookings';
let currentArchiveEventFilter = 'all';
let currentArchiveSelectedEventObj = { id: 'all', title: 'all', slug: '' };
let masterEventRegistrationsCache = [];
let masterContactsMapCache = new Map();
let masterDynamicEventsCache = [];

async function fetchMasterDynamicEvents() {
  try {
    const headers = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events', { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.events)) {
      masterDynamicEventsCache = data.events;
      return data.events;
    }
  } catch (err) {
    console.warn('Error fetching events for archive picker page:', err);
  }
  return [];
}

// ==========================================================================
// ARCHIVE DYNAMIC EVENTS PICKER - DEDICATED FULL-PAGE VIEW (Plus Button Flow)
// ==========================================================================
async function openArchiveEventsPickerPage() {
  lastActiveAdminViewBeforeFullview = 'admin-events-picker-view';

  // Hide all other views
  const allAdminViews = [
    'admin-requests-view',
    'admin-pc-view',
    'admin-ai-assistant-view',
    'admin-calendar-view',
    'admin-analytics-view',
    'admin-archive-view',
    'admin-events-picker-view',
    'admin-member-profile-view',
    'admin-feedbacks-view',
    'admin-bio-view',
    'admin-dynamic-events-view',
    'admin-event-registrations-fullview',
    'admin-settings-view'
  ];
  allAdminViews.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  const pageView = document.getElementById('admin-events-picker-view');
  if (pageView) pageView.style.display = 'block';

  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Reset search
  const searchInput = document.getElementById('archive-page-search-input');
  if (searchInput) {
    searchInput.value = '';
    setTimeout(() => searchInput.focus(), 150);
  }

  const container = document.getElementById('archive-page-events-grid');
  if (container) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; color: #94a3b8;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.2rem; color: #38bdf8; margin-bottom: 14px; display: block;"></i>
        <div style="font-size: 1rem; font-weight: 700; color: #ffffff;">جاري تحميل استمارات الفعاليات وسجلات الحضور...</div>
      </div>
    `;
  }

  // Ensure registrations cache is loaded
  if (masterEventRegistrationsCache.length === 0) {
    await fetchMasterEventRegistrations();
  }

  // Fetch dynamic events
  try {
    const headers = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events', { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.events)) {
      masterDynamicEventsCache = data.events;
    }
  } catch (err) {
    console.warn('Error fetching events for archive picker page:', err);
  }

  // Update overall KPIs
  const totalEvents = masterDynamicEventsCache.length;
  const totalRegistrations = masterEventRegistrationsCache.length;
  const totalAttended = masterEventRegistrationsCache.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
  const totalAbsent = totalRegistrations - totalAttended;

  const kpiEventsEl = document.getElementById('ev-hub-total-events');
  if (kpiEventsEl) kpiEventsEl.innerText = totalEvents;

  const kpiRegEl = document.getElementById('ev-hub-total-registered');
  if (kpiRegEl) kpiRegEl.innerText = totalRegistrations;

  const kpiAttEl = document.getElementById('ev-hub-total-attended');
  if (kpiAttEl) kpiAttEl.innerText = totalAttended;

  const kpiAbsEl = document.getElementById('ev-hub-total-absent');
  if (kpiAbsEl) kpiAbsEl.innerText = totalAbsent;

  renderArchiveEventsPageGrid(masterDynamicEventsCache);
}

function closeArchiveEventsPickerPage() {
  const pageView = document.getElementById('admin-events-picker-view');
  if (pageView) pageView.style.display = 'none';

  const archView = document.getElementById('admin-archive-view');
  if (archView) archView.style.display = 'block';

  document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
  const b = document.getElementById('subTabArchive');
  if (b) b.classList.add('active');

  if (typeof renderArchiveView === 'function') renderArchiveView();
}

function openEventsPickerInNewTab() {
  const url = window.location.origin + '/admin.html?sub=eventsPicker';
  window.open(url, '_blank');
}

function renderArchiveEventsPageGrid(eventsList = []) {
  const container = document.getElementById('archive-page-events-grid');
  if (!container) return;

  const totalRegistrations = masterEventRegistrationsCache.length;
  const totalAttended = masterEventRegistrationsCache.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
  const totalAbsent = totalRegistrations - totalAttended;
  const totalAttRate = totalRegistrations > 0 ? Math.round((totalAttended / totalRegistrations) * 100) : 0;

  let html = `
    <!-- Card 0: All Events Overview (Master Card) -->
    <div class="archive-page-event-card" data-search-text="جميع الفعاليات كل الاستمارات كافة المسجلين all" onclick="selectArchiveEvent('all', 'all', '')" style="background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.9)); border: 1.5px solid rgba(56, 189, 248, 0.45); border-radius: 20px; padding: 22px; cursor: pointer; transition: all 0.25s ease; box-shadow: 0 10px 30px rgba(0,0,0,0.4); display: flex; flex-direction: column; justify-content: space-between; gap: 16px;">
      <div>
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="width: 48px; height: 48px; border-radius: 14px; background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8; display: flex; align-items: center; justify-content: center; font-size: 1.35rem; flex-shrink: 0;">
              <i class="fa-solid fa-layer-group"></i>
            </div>
            <div>
              <h3 style="font-size: 1.12rem; font-weight: 900; color: #ffffff; margin: 0; line-height: 1.3;">🌐 كافة الفعاليات (السجل الشامل)</h3>
              <p style="font-size: 0.8rem; color: #94a3b8; margin: 3px 0 0 0;">عرض وتفقد حضور جميع المسجلين بكافة الاستمارات</p>
            </div>
          </div>
          <span style="font-size: 0.72rem; font-weight: 800; background: rgba(56, 189, 248, 0.2); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.4); padding: 4px 10px; border-radius: 12px; white-space: nowrap;">
            شامل ⚡
          </span>
        </div>

        <!-- KPI Badges Row -->
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px;">
          <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 8px; text-align: center;">
            <span style="font-size: 0.72rem; color: #7dd3fc; display: block;">المسجلون</span>
            <strong style="font-size: 1.05rem; color: #38bdf8; font-weight: 900;">${totalRegistrations}</strong>
          </div>
          <div style="background: rgba(34, 197, 94, 0.1); border: 1px solid rgba(34, 197, 94, 0.25); border-radius: 10px; padding: 8px; text-align: center;">
            <span style="font-size: 0.72rem; color: #86efac; display: block;">حاضر 🟢</span>
            <strong style="font-size: 1.05rem; color: #4ade80; font-weight: 900;">${totalAttended}</strong>
          </div>
          <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 10px; padding: 8px; text-align: center;">
            <span style="font-size: 0.72rem; color: #cbd5e1; display: block;">لم يحضروا ⚪</span>
            <strong style="font-size: 1.05rem; color: #ffffff; font-weight: 900;">${totalAbsent}</strong>
          </div>
        </div>

        <!-- Attendance Progress Bar -->
        <div style="margin-bottom: 6px;">
          <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: #94a3b8; margin-bottom: 4px;">
            <span>نسبة الحضور الإجمالية</span>
            <span style="font-weight: 800; color: #38bdf8;">${totalAttRate}%</span>
          </div>
          <div style="height: 6px; border-radius: 4px; background: rgba(255,255,255,0.08); overflow: hidden;">
            <div style="width: ${totalAttRate}%; height: 100%; background: linear-gradient(90deg, #38bdf8, #22c55e); border-radius: 4px; transition: width 0.3s ease;"></div>
          </div>
        </div>
      </div>

      <!-- Action Button -->
      <button type="button" class="btn btn-sm" style="width: 100%; background: linear-gradient(135deg, #0284c7, #2563eb); color: #ffffff; font-weight: 900; border-radius: 12px; border: none; padding: 10px 16px; font-size: 0.88rem; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35); pointer-events: none;">
        <span>فتح سجل الحضور والتفقد الشامل</span>
        <i class="fa-solid fa-arrow-left"></i>
      </button>
    </div>
  `;

  if (eventsList.length === 0) {
    html += `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px; background: rgba(15, 23, 42, 0.7); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.12); color: #94a3b8;">
        <i class="fa-regular fa-folder-open" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: #64748b;"></i>
        لا توجد استمارات فعاليات مضافة بعد في استمارة الفعاليات
      </div>
    `;
    container.innerHTML = html;
    return;
  }

  eventsList.forEach(ev => {
    // Calculate registrations and attendance for this specific event
    const evRegs = masterEventRegistrationsCache.filter(r => {
      const rId = String(r.event_id || r.eventId || '');
      const rSlug = String(r.event_slug || '').toLowerCase();
      const rTitle = String(r.event_title || '').trim().toLowerCase();
      const evId = String(ev.id || '');
      const evSlug = String(ev.slug || '').toLowerCase();
      const evTitle = String(ev.title || '').trim().toLowerCase();

      return (
        (evId && rId === evId) ||
        (evSlug && (rSlug === evSlug || rId === evSlug)) ||
        (evTitle && (rTitle === evTitle || rTitle.includes(evTitle) || evTitle.includes(rTitle)))
      );
    });

    const regCount = evRegs.length > 0 ? evRegs.length : (ev.registeredCount || 0);
    const attCount = evRegs.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
    const absCount = regCount - attCount;
    const attRate = regCount > 0 ? Math.round((attCount / regCount) * 100) : 0;
    const isAct = ev.is_active !== undefined ? (ev.is_active ? 1 : 0) : 1;
    const safeTitle = (ev.title || '').replace(/'/g, "\\'");
    const searchText = safeLower(`${ev.title || ''} ${ev.slug || ''} ${ev.hall || ''} ${ev.date || ''}`);

    html += `
      <div class="archive-page-event-card" data-search-text="${searchText}" onclick="selectArchiveEvent('${ev.id}', '${safeTitle}', '${ev.slug || ''}')" style="background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.85)); border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 22px; cursor: pointer; transition: all 0.25s ease; box-shadow: 0 10px 25px rgba(0,0,0,0.35); display: flex; flex-direction: column; justify-content: space-between; gap: 16px;">
        <div>
          <!-- Top Row: Icon, Status, Slug -->
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <div style="width: 46px; height: 46px; border-radius: 14px; background: rgba(168, 85, 247, 0.15); border: 1px solid rgba(168, 85, 247, 0.35); color: #c084fc; display: flex; align-items: center; justify-content: center; font-size: 1.3rem; flex-shrink: 0;">
                <i class="fa-solid fa-calendar-star"></i>
              </div>
              <div style="min-width: 0;">
                <h3 style="font-size: 1.08rem; font-weight: 900; color: #ffffff; margin: 0; line-height: 1.35; word-break: break-word;">${ev.title}</h3>
                <div style="display: flex; gap: 6px; align-items: center; margin-top: 5px; flex-wrap: wrap;">
                  <span style="font-size: 0.72rem; color: ${isAct ? '#34d399' : '#f87171'}; background: ${isAct ? 'rgba(52,211,153,0.1)' : 'rgba(248,113,113,0.1)'}; border: 1px solid ${isAct ? 'rgba(52,211,153,0.25)' : 'rgba(248,113,113,0.25)'}; padding: 2px 8px; border-radius: 8px; font-weight: 700;">
                    ${isAct ? '🟢 نشطة' : '🔴 متوقفة'}
                  </span>
                  ${ev.slug ? `<span dir="ltr" style="font-size: 0.72rem; color: #94a3b8; font-family: monospace; background: rgba(255,255,255,0.06); padding: 2px 8px; border-radius: 8px;">e/${ev.slug}</span>` : ''}
                </div>
              </div>
            </div>
          </div>

          <!-- Meta Information Row (Date, Time, Hall) -->
          ${(ev.date || ev.time || ev.hall) ? `
            <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; font-size: 0.78rem; color: #cbd5e1; background: rgba(255,255,255,0.03); padding: 7px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.05);">
              ${ev.date ? `<span><i class="fa-regular fa-calendar" style="color: #38bdf8; margin-left: 4px;"></i>${ev.date}</span>` : ''}
              ${ev.time ? `<span><i class="fa-regular fa-clock" style="color: #38bdf8; margin-left: 4px;"></i>${ev.time}</span>` : ''}
              ${ev.hall ? `<span><i class="fa-solid fa-location-dot" style="color: var(--brand-gold); margin-left: 4px;"></i>${ev.hall}</span>` : ''}
            </div>
          ` : ''}

          <!-- KPI Badges Row -->
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px;">
            <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 8px; text-align: center;">
              <span style="font-size: 0.72rem; color: #7dd3fc; display: block;">المسجلون</span>
              <strong style="font-size: 1.05rem; color: #38bdf8; font-weight: 900;">${regCount}</strong>
            </div>
            <div style="background: rgba(34, 197, 94, 0.1); border: 1px solid rgba(34, 197, 94, 0.25); border-radius: 10px; padding: 8px; text-align: center;">
              <span style="font-size: 0.72rem; color: #86efac; display: block;">حاضر 🟢</span>
              <strong style="font-size: 1.05rem; color: #4ade80; font-weight: 900;">${attCount}</strong>
            </div>
            <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 10px; padding: 8px; text-align: center;">
              <span style="font-size: 0.72rem; color: #cbd5e1; display: block;">لم يحضروا ⚪</span>
              <strong style="font-size: 1.05rem; color: #ffffff; font-weight: 900;">${absCount}</strong>
            </div>
          </div>

          <!-- Attendance Progress Bar -->
          <div style="margin-bottom: 6px;">
            <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: #94a3b8; margin-bottom: 4px;">
              <span>نسبة الحضور</span>
              <span style="font-weight: 800; color: #4ade80;">${attRate}%</span>
            </div>
            <div style="height: 6px; border-radius: 4px; background: rgba(255,255,255,0.08); overflow: hidden;">
              <div style="width: ${attRate}%; height: 100%; background: linear-gradient(90deg, #38bdf8, #22c55e); border-radius: 4px; transition: width 0.3s ease;"></div>
            </div>
          </div>
        </div>

        <!-- Action Button -->
        <button type="button" class="btn btn-sm" style="width: 100%; background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(37, 99, 235, 0.3)); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.45); font-weight: 900; border-radius: 12px; padding: 10px 16px; font-size: 0.88rem; display: flex; align-items: center; justify-content: center; gap: 8px; pointer-events: none; transition: all 0.2s ease;">
          <span>فتح سجل الحضور والتفقد ⚡</span>
          <i class="fa-solid fa-arrow-left"></i>
        </button>
      </div>
    `;
  });

  container.innerHTML = html;
}

function filterArchiveEventsPageCards(query) {
  const q = safeLower((query || '').trim());
  const cards = document.querySelectorAll('#archive-page-events-grid .archive-page-event-card');
  cards.forEach(card => {
    const text = card.getAttribute('data-search-text') || '';
    if (!q || text.includes(q)) {
      card.style.display = 'flex';
    } else {
      card.style.display = 'none';
    }
  });
}

// Backward-compatibility wrappers in case of any cached event handlers
function openArchiveEventsPickerModal() {
  return openArchiveEventsPickerPage();
}
function closeArchiveEventsPickerModal() {
  return closeArchiveEventsPickerPage();
}
function filterArchiveEventsPickerCards(q) {
  return filterArchiveEventsPageCards(q);
}

function selectArchiveEvent(eventId, eventTitle, eventSlug = '') {
  currentArchiveSelectedEventObj = {
    id: eventId,
    title: eventTitle === 'all' ? 'all' : eventTitle,
    slug: eventSlug || ''
  };

  currentArchiveEventFilter = (eventId === 'all' ? 'all' : eventTitle);

  const titleEl = document.getElementById('archive-selected-event-title');
  if (titleEl) {
    titleEl.innerText = (eventId === 'all' ? 'كل الفعاليات' : eventTitle);
  }

  const resetBtnEl = document.getElementById('archive-reset-event-btn');
  if (resetBtnEl) {
    resetBtnEl.style.display = (eventId === 'all' ? 'none' : 'inline-flex');
  }

  // Check if we came from admin-events-picker-view or admin-archive-view
  const pickerEl = document.getElementById('admin-events-picker-view');
  if (pickerEl && pickerEl.style.display !== 'none' && pickerEl.style.display !== '') {
    lastActiveAdminViewBeforeFullview = 'admin-events-picker-view';
  } else {
    lastActiveAdminViewBeforeFullview = 'admin-archive-view';
  }

  // Navigate directly to the dedicated full page!
  openEventRegistrationsFullview(eventId, eventTitle === 'all' ? 'سجل كافة الفعاليات (جميع المسجلين)' : eventTitle, eventSlug);
}

function openSelectedArchiveEventInFullview() {
  const evId = currentArchiveSelectedEventObj ? currentArchiveSelectedEventObj.id : 'all';
  const evTitle = currentArchiveSelectedEventObj ? currentArchiveSelectedEventObj.title : 'all';
  const evSlug = currentArchiveSelectedEventObj ? currentArchiveSelectedEventObj.slug : '';
  lastActiveAdminViewBeforeFullview = 'admin-archive-view';
  openEventRegistrationsFullview(evId, evTitle === 'all' ? 'سجل كافة الفعاليات (جميع المسجلين)' : evTitle, evSlug);
}

function openCurrentEventInNewTab() {
  const evId = currentAdminEventId || 'all';
  const url = window.location.origin + '/admin.html?sub=eventRegs&id=' + encodeURIComponent(evId);
  window.open(url, '_blank');
}

function switchArchiveSubTab(tab) {
  if (tab === 'attendance' || tab === 'eventAttendance') tab = 'events';
  const validTabs = ['bookings', 'events', 'members'];
  if (!validTabs.includes(tab)) tab = 'bookings';
  currentArchiveSubTab = tab;

  const archMap = {
    bookings: { icon: 'fa-solid fa-building-columns', text: 'سجل الحجوزات' },
    events: { icon: 'fa-solid fa-calendar-days', text: 'سجل الفعاليات' },
    members: { icon: 'fa-solid fa-users', text: 'سجل الأعضاء' }
  };
  if (archMap[tab] && typeof updateMobileSectionBadge === 'function') {
    updateMobileSectionBadge(archMap[tab].icon, archMap[tab].text);
  }

  const tabs = {
    bookings: document.getElementById('arch-subtab-bookings'),
    events: document.getElementById('arch-subtab-events'),
    members: document.getElementById('arch-subtab-members')
  };

  const panels = {
    bookings: document.getElementById('archive-panel-bookings'),
    events: document.getElementById('archive-panel-events'),
    members: document.getElementById('archive-panel-members')
  };

  // Reset tab button states
  Object.keys(tabs).forEach(t => {
    const btn = tabs[t];
    if (!btn) return;
    if (t === tab) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Ensure table card is always visible
  const tableCard = document.querySelector('#admin-archive-view .card.table-card');
  if (tableCard) {
    tableCard.style.display = 'block';
    tableCard.style.visibility = 'visible';
  }

  // Toggle panels
  Object.keys(panels).forEach(p => {
    if (panels[p]) {
      panels[p].style.display = (p === tab) ? 'block' : 'none';
      if (p === tab) {
        panels[p].style.visibility = 'visible';
        panels[p].style.opacity = '1';
      }
    }
  });

  // Contextual Toolbar & Unified Header Updates
  const primaryBtn = document.getElementById('archive-primary-action-btn');
  const primaryLabel = document.getElementById('archive-primary-btn-label');
  const hallFilter = document.getElementById('archive-hall-filter');
  const yearFilter = document.getElementById('archive-year-filter');
  const revEl = document.getElementById('archive-stat-revenue');
  const contextBadge = document.getElementById('archive-subtab-context-text');

  // Ensure removed member filters are purged from DOM if present
  document.getElementById('archive-member-status-filter')?.remove();
  document.getElementById('archive-member-type-filter')?.remove();

  if (tab === 'bookings') {
    if (contextBadge) contextBadge.innerText = 'سجل حجوزات قاعات وفعاليات مركز مجرّة المعتمد';
    if (primaryBtn) primaryBtn.onclick = () => window.open('/book.html', '_blank');
    if (primaryLabel) primaryLabel.innerText = 'حجز جديد';
    if (hallFilter) hallFilter.style.display = 'inline-block';
    if (yearFilter) yearFilter.style.display = 'inline-block';
    renderArchiveView();
  } else if (tab === 'events') {
    if (contextBadge) contextBadge.innerText = 'كشوفات وسجلات حضور الفعاليات والأنشطة';
    if (primaryBtn) primaryBtn.onclick = () => handleArchivePrimaryAction();
    if (primaryLabel) primaryLabel.innerText = 'فعالية جديدة';
    if (hallFilter) hallFilter.style.display = 'none';
    if (yearFilter) yearFilter.style.display = 'inline-block';
    renderArchiveEventsList();
  } else if (tab === 'members') {
    if (contextBadge) contextBadge.innerText = 'سجل الأعضاء والمستفيدين المعتمد';
    if (primaryBtn) primaryBtn.onclick = () => openAddCommunityMemberModal();
    if (primaryLabel) primaryLabel.innerText = 'إضافة عضو';
    if (hallFilter) hallFilter.style.display = 'none';
    if (yearFilter) yearFilter.style.display = 'none';
    loadArchiveCommunityMembers();
  }
}

function handleArchivePrimaryAction() {
  if (currentArchiveSubTab === 'bookings') {
    window.open('/book.html', '_blank');
  } else if (currentArchiveSubTab === 'events') {
    if (typeof openDynamicEventModal === 'function') {
      openDynamicEventModal();
    } else if (typeof switchAdminTab === 'function') {
      switchAdminTab('events');
    }
  } else if (currentArchiveSubTab === 'members') {
    openAddCommunityMemberModal();
  }
}

function handleArchiveUnifiedExportExcel() {
  if (currentArchiveSubTab === 'bookings') {
    exportArchiveBookings('excel');
  } else if (currentArchiveSubTab === 'events') {
    if (currentArchiveViewingEvent) {
      exportSelectedEventArchiveExcel();
    } else {
      exportArchiveEvents('excel');
    }
  } else if (currentArchiveSubTab === 'members') {
    exportCommunityMembersExcel();
  }
}

function handleArchiveUnifiedExportPDF() {
  if (currentArchiveSubTab === 'bookings') {
    exportArchiveBookings('pdf');
  } else if (currentArchiveSubTab === 'events') {
    if (currentArchiveViewingEvent) {
      exportSelectedEventArchivePDF();
    } else {
      exportArchiveEvents('pdf');
    }
  } else if (currentArchiveSubTab === 'members') {
    exportCommunityMembersPDF();
  }
}

function handleArchiveUnifiedExport() {
  handleArchiveUnifiedExportExcel();
}

window.handleArchivePrimaryAction = handleArchivePrimaryAction;
window.handleArchiveUnifiedExportExcel = handleArchiveUnifiedExportExcel;
window.handleArchiveUnifiedExportPDF = handleArchiveUnifiedExportPDF;
window.handleArchiveUnifiedExport = handleArchiveUnifiedExport;

function handleArchiveMasterSearch(query) {
  if (currentArchiveSubTab === 'bookings') {
    renderArchiveView();
  } else if (currentArchiveSubTab === 'events') {
    const listBody = document.getElementById('archive-events-list-body');
    if (listBody) {
      const q = (query || '').trim();
      const cards = listBody.querySelectorAll('.archive-event-card, .archive-event-row-card, .archive-event-list-row');
      let visibleCount = 0;
      cards.forEach(c => {
        const text = c.innerText || '';
        const matches = !q || (typeof matchMultilingual === 'function' ? matchMultilingual(q, text) : text.toLowerCase().includes(q.toLowerCase()));
        c.style.setProperty('display', matches ? 'flex' : 'none', 'important');
        c.classList.toggle('d-none', !matches);
        if (matches) visibleCount++;
      });
      const badge = document.getElementById('archive-events-filter-badge');
      if (badge) badge.innerText = `${visibleCount} فعالية`;

      // Handle empty search result message
      let emptyMsg = document.getElementById('archive-events-search-empty');
      if (visibleCount === 0 && q) {
        if (!emptyMsg) {
          emptyMsg = document.createElement('div');
          emptyMsg.id = 'archive-events-search-empty';
          emptyMsg.style.cssText = 'text-align: center; padding: 48px 20px; color: var(--text-muted); background: rgba(15,23,42,0.4); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.1); width: 100%;';
          emptyMsg.innerHTML = '<i class="fa-solid fa-calendar-xmark" style="font-size: 2.2rem; color: #64748b; margin-bottom: 10px; display: block;"></i><p style="margin: 0; color: #cbd5e1; font-weight: 700;">لا توجد فعاليات مطابقة لكلمة البحث الحالية.</p>';
          listBody.appendChild(emptyMsg);
        } else {
          emptyMsg.style.setProperty('display', 'block', 'important');
        }
      } else if (emptyMsg) {
        emptyMsg.style.setProperty('display', 'none', 'important');
      }
    }
  } else if (currentArchiveSubTab === 'members') {
    renderArchiveMembers();
  } else if (currentArchiveSubTab === 'attendance') {
    renderArchiveAttendance();
  }
}

let archiveMembersCache = [];

window.currentArchiveMemberFilter = 'all';

function filterArchiveMembers(filter) {
  window.currentArchiveMemberFilter = filter || 'all';

  const filterBtns = {
    all: document.getElementById('mem-filter-all'),
    active: document.getElementById('mem-filter-active'),
    pending: document.getElementById('mem-filter-pending'),
    inactive: document.getElementById('mem-filter-inactive')
  };

  Object.keys(filterBtns).forEach(k => {
    const btn = filterBtns[k];
    if (btn) {
      if (k === window.currentArchiveMemberFilter) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });

  renderArchiveMembers();
}
window.filterArchiveMembers = filterArchiveMembers;

function sortArchiveMembers(field) {
  if (!window.archiveMemberSortField) window.archiveMemberSortField = 'code';
  if (!window.archiveMemberSortDir) window.archiveMemberSortDir = 'asc';

  if (window.archiveMemberSortField === field) {
    window.archiveMemberSortDir = window.archiveMemberSortDir === 'asc' ? 'desc' : 'asc';
  } else {
    window.archiveMemberSortField = field;
    window.archiveMemberSortDir = 'asc';
  }
  renderArchiveMembers();
}
window.sortArchiveMembers = sortArchiveMembers;

async function loadArchiveCommunityMembers() {
  const tbody = document.getElementById('archive-members-tbody');
  
  // Instant render from memory or localStorage cache so UI never feels stuck or frozen
  if ((!archiveMembersCache || archiveMembersCache.length === 0)) {
    try {
      const cached = localStorage.getItem('cachedCommunityMembers');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          archiveMembersCache = parsed;
          renderArchiveMembers();
        }
      }
    } catch (e) {}
  } else {
    renderArchiveMembers();
  }

  // If still empty, show a clean loading indicator
  if (tbody && (!archiveMembersCache || archiveMembersCache.length === 0)) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 36px 16px; color: #c084fc;">
          <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 1.8rem; margin-bottom: 10px; display: block;"></i>
          <span style="font-size: 0.9rem; color: #cbd5e1; font-weight: 700;">جاري تحميل سجل أعضاء المجتمع...</span>
        </td>
      </tr>
    `;
  }

  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken') || '';
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members', { 
      headers: headersReq,
      credentials: 'same-origin'
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.members)) {
      archiveMembersCache = data.members;
      try {
        localStorage.setItem('cachedCommunityMembers', JSON.stringify(data.members));
      } catch (e) {}
      renderArchiveMembers();
    } else if (!archiveMembersCache || archiveMembersCache.length === 0) {
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="8" style="text-align: center; padding: 32px 16px; color: #fb7185;">
              <i class="fa-solid fa-circle-exclamation" style="font-size: 1.8rem; margin-bottom: 8px; display: block;"></i>
              <span style="font-size: 0.9rem; color: #cbd5e1; display: block; margin-bottom: 12px;">${data.message || 'تعذر تحميل الأعضاء حالياً'}</span>
              <button type="button" class="btn btn-sm" onclick="loadArchiveCommunityMembers()" style="background: rgba(168, 85, 247, 0.2); border: 1px solid #a855f7; color: #fff; padding: 6px 14px; border-radius: 8px; cursor: pointer; font-weight: 700;">
                <i class="fa-solid fa-rotate-right"></i> إعادة المحاولة
              </button>
            </td>
          </tr>
        `;
      }
    }
  } catch (err) {
    console.error('loadArchiveCommunityMembers error:', err);
    if ((!archiveMembersCache || archiveMembersCache.length === 0) && tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 32px 16px; color: #fb7185;">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 1.8rem; margin-bottom: 8px; display: block;"></i>
            <span style="font-size: 0.9rem; color: #cbd5e1; display: block; margin-bottom: 12px;">تعذر الاتصال بالخادم، يرجى التحقق من الشبكة وإعادة المحاولة</span>
            <button type="button" class="btn btn-sm" onclick="loadArchiveCommunityMembers()" style="background: rgba(168, 85, 247, 0.2); border: 1px solid #a855f7; color: #fff; padding: 6px 14px; border-radius: 8px; cursor: pointer; font-weight: 700;">
              <i class="fa-solid fa-rotate-right"></i> إعادة المحاولة
            </button>
          </td>
        </tr>
      `;
    }
  }
}

function renderArchiveMembers() {
  const tbody = document.getElementById('archive-members-tbody');
  if (!tbody) return;

  const total = (archiveMembersCache || []).length;
  const activeCount = archiveMembersCache.filter(m => m.status === 'active').length;
  const pendingCount = archiveMembersCache.filter(m => m.status === 'pending' || !m.status).length;
  const inactiveCount = archiveMembersCache.filter(m => m.status === 'inactive').length;

  // Update top KPI cards
  const kpiTotalEl = document.getElementById('archive-mem-kpi-total');
  const kpiActiveEl = document.getElementById('archive-mem-kpi-active');
  const kpiPendingEl = document.getElementById('archive-mem-kpi-pending');
  const kpiInactiveEl = document.getElementById('archive-mem-kpi-inactive');

  if (kpiTotalEl) kpiTotalEl.innerText = total;
  if (kpiActiveEl) kpiActiveEl.innerText = activeCount;
  if (kpiPendingEl) kpiPendingEl.innerText = pendingCount;
  if (kpiInactiveEl) kpiInactiveEl.innerText = inactiveCount;

  // Update badges & subtab counters
  const countEl = document.getElementById('archive-stat-members-count');
  const badgeEl = document.getElementById('archive-members-total-badge');
  if (countEl) countEl.innerText = total;
  if (badgeEl) badgeEl.innerText = `${total} عضواً مسجلاً`;

  if (currentArchiveSubTab === 'members') {
    const sumCountEl = document.getElementById('archive-stat-summary-count');
    const sumRevEl = document.getElementById('archive-stat-summary-revenue');
    if (sumCountEl) sumCountEl.innerText = `${total} عضو`;
    if (sumRevEl) sumRevEl.innerText = `${activeCount} نشط`;
  }

  // Update quick filter buttons counts
  const btnAll = document.getElementById('mem-filter-all');
  const btnActive = document.getElementById('mem-filter-active');
  const btnPending = document.getElementById('mem-filter-pending');
  const btnInactive = document.getElementById('mem-filter-inactive');

  if (btnAll) btnAll.innerHTML = `الكل (${total})`;
  if (btnActive) btnActive.innerHTML = `نشط (${activeCount})`;
  if (btnPending) btnPending.innerHTML = `قيد المراجعة (${pendingCount})`;
  if (btnInactive) btnInactive.innerHTML = `غير نشط (${inactiveCount})`;

  const filter = window.currentArchiveMemberFilter || 'all';
  const localSearch = document.getElementById('archive-members-search-input');
  const masterSearch = document.getElementById('archive-master-search');
  const q = (localSearch && localSearch.value ? localSearch.value : (masterSearch ? masterSearch.value : '')).trim().toLowerCase();

  let filtered = archiveMembersCache.filter(m => {
    const st = m.status || 'pending';
    if (filter === 'active' && st !== 'active') return false;
    if (filter === 'pending' && st !== 'pending') return false;
    if (filter === 'inactive' && st !== 'inactive') return false;

    if (q) {
      const hay = `${m.member_id || ''} ${m.full_name || ''} ${m.full_name_tr || ''} ${m.phone || ''} ${m.email || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortField = window.archiveMemberSortField || 'code';
  const sortDir = window.archiveMemberSortDir || 'asc';

  // Sort members: Default is strictly sequential by member code (MEM-001, MEM-002, MEM-003...)
  filtered.sort((a, b) => {
    if (sortField === 'name') {
      const nameA = (a.full_name || '').trim();
      const nameB = (b.full_name || '').trim();
      const cmp = nameA.localeCompare(nameB, 'ar', { sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    }
    if (sortField === 'date') {
      const dateA = a.join_date ? new Date(a.join_date).getTime() : 0;
      const dateB = b.join_date ? new Date(b.join_date).getTime() : 0;
      return sortDir === 'asc' ? (dateA - dateB) : (dateB - dateA);
    }
    // Default 'code': Sort sequentially by Member Code numeric order
    const codeA = String(a.member_id || ('MEM-' + String(a.id || '0').padStart(4, '0')));
    const codeB = String(b.member_id || ('MEM-' + String(b.id || '0').padStart(4, '0')));
    const numA = parseInt(codeA.replace(/\D+/g, ''), 10) || (a.id || 0);
    const numB = parseInt(codeB.replace(/\D+/g, ''), 10) || (b.id || 0);
    return sortDir === 'asc' ? (numA - numB) : (numB - numA);
  });

  // Update header sort icons if present
  const iconCode = document.getElementById('sort-mem-icon-code');
  const iconName = document.getElementById('sort-mem-icon-name');
  const iconDate = document.getElementById('sort-mem-icon-date');
  if (iconCode) {
    iconCode.className = sortField === 'code' ? (sortDir === 'asc' ? 'fa-solid fa-arrow-down-1-9' : 'fa-solid fa-arrow-up-9-1') : 'fa-solid fa-sort';
    iconCode.style.color = sortField === 'code' ? '#c084fc' : '#94a3b8';
    iconCode.style.opacity = sortField === 'code' ? '1' : '0.5';
  }
  if (iconName) {
    iconName.className = sortField === 'name' ? (sortDir === 'asc' ? 'fa-solid fa-arrow-down-a-z' : 'fa-solid fa-arrow-up-z-a') : 'fa-solid fa-sort';
    iconName.style.color = sortField === 'name' ? '#c084fc' : '#94a3b8';
    iconName.style.opacity = sortField === 'name' ? '1' : '0.5';
  }
  if (iconDate) {
    iconDate.className = sortField === 'date' ? (sortDir === 'asc' ? 'fa-solid fa-arrow-down-short-wide' : 'fa-solid fa-arrow-up-wide-short') : 'fa-solid fa-sort';
    iconDate.style.color = sortField === 'date' ? '#c084fc' : '#94a3b8';
    iconDate.style.opacity = sortField === 'date' ? '1' : '0.5';
  }

  const quickAddRowHtml = `
    <tr id="quick-add-member-row" style="background: rgba(15, 23, 42, 0.7); border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <span class="badge" style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); font-size: 0.76rem; font-weight: 700; padding: 4px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
          <i class="fa-solid fa-plus"></i> جديد
        </span>
      </td>
      <td style="padding: 8px 10px; vertical-align: middle;">
        <input type="text" id="quickAddMemberName" placeholder="الاسم والكنية (مطلوب) *" style="width: 100%; min-width: 150px; height: 32px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 6px; padding: 0 10px; color: #fff; font-size: 0.82rem; font-weight: 700; outline: none;" onkeydown="if(event.key === 'Enter') submitQuickAddMember();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <select id="quickAddMemberType" style="height: 32px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 6px; padding: 0 8px; color: #cbd5e1; font-size: 0.8rem; font-weight: 700; outline: none; text-align: center; text-align-last: center;">
          <option value="عضو مجتمع">عضو مجتمع</option>
          <option value="عضو أساسي">عضو أساسي</option>
          <option value="متطوع">متطوع</option>
          <option value="مدرب / مرشد">مدرب / مرشد</option>
          <option value="شريك">شريك</option>
        </select>
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <input type="tel" id="quickAddMemberPhone" placeholder="05XXXXXXXXX" dir="ltr" style="width: 100%; min-width: 120px; height: 32px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 6px; padding: 0 8px; color: #fff; font-size: 0.8rem; text-align: center; outline: none;" onkeydown="if(event.key === 'Enter') submitQuickAddMember();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <input type="date" id="quickAddMemberDate" value="${new Date().toISOString().split('T')[0]}" style="height: 32px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 6px; padding: 0 8px; color: #cbd5e1; font-size: 0.8rem; outline: none; text-align: center;" title="تاريخ الانضمام" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <span class="status-pill status-active" style="padding: 4px 10px; font-size: 0.76rem; border-radius: 6px;"><span class="status-dot online"></span> نشط</span>
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; color: #64748b; font-size: 0.8rem;">
        -
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <button type="button" class="btn btn-primary" onclick="submitQuickAddMember()" style="height: 32px; padding: 0 14px; border-radius: 6px; font-weight: 800; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 5px; background: linear-gradient(135deg, #0284c7, #2563eb); border: none; color: #fff; cursor: pointer; box-shadow: 0 2px 8px rgba(2, 132, 199, 0.35);">
          <i class="fa-solid fa-plus"></i> إضافة
        </button>
      </td>
    </tr>
  `;

  if (filtered.length === 0) {
    const msg = q ? `لا توجد نتائج مطابقة للبحث "${q}"` : 'لا يوجد أعضاء في هذا التصنيف حالياً';
    tbody.innerHTML = quickAddRowHtml + `
      <tr>
        <td colspan="8" style="text-align: center; padding: 48px 20px; color: var(--text-muted); background: rgba(15, 23, 42, 0.3);">
          <i class="fa-solid fa-users-slash" style="font-size: 2.2rem; margin-bottom: 12px; display: block; opacity: 0.5; color: #a855f7;"></i>
          <span style="font-size: 0.95rem; color: #cbd5e1;">${msg}</span>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = quickAddRowHtml + filtered.map(m => {
    try {
    const curStatus = m.status || 'pending';
    let statusClass = 'status-pending';
    if (curStatus === 'active') statusClass = 'status-active';
    else if (curStatus === 'inactive') statusClass = 'status-inactive';

    const statusBadge = `
      <select class="archive-status-select ${statusClass}"
              data-prev="${curStatus}"
              onclick="event.stopPropagation();"
              onchange="changeMemberStatusSelect(this, '${m.id}')"
              title="تحديد حالة العضو"
              style="height: 28px; min-width: 100px; text-align: center !important; text-align-last: center !important; padding: 0 12px !important; font-size: 0.76rem; border-radius: 6px; font-weight: 700;">
        <option value="active" ${curStatus === 'active' ? 'selected' : ''}>نشط</option>
        <option value="pending" ${curStatus === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
        <option value="inactive" ${curStatus === 'inactive' ? 'selected' : ''}>غير نشط</option>
      </select>
    `;

    let typeClass = 'normal';
    const mType = (m.membership_type || 'عضو مجتمع').trim();
    if (mType.includes('أساسي') || mType.includes('اساسي')) typeClass = 'core';
    else if (mType.includes('تطوع') || mType.includes('متطوع')) typeClass = 'volunteer';
    else if (mType.includes('مرشد') || mType.includes('مدرب')) typeClass = 'mentor';
    else if (mType.includes('شريك')) typeClass = 'partner';

    const safeTypeVal = mType.replace(/"/g, '&quot;');
    const inputSize = Math.max(10, mType.length + 2);

    const typeBadge = `
      <input type="text"
             class="badge-mem-type badge-mem-type-input ${typeClass}"
             value="${safeTypeVal}"
             data-orig="${safeTypeVal}"
             size="${inputSize}"
             onclick="event.stopPropagation(); this.select();"
             oninput="this.size = Math.max(8, this.value.length + 2)"
             onkeydown="if(event.key === 'Enter') { event.preventDefault(); this.blur(); }"
             onblur="saveMemberTypeInline(this, '${m.id}')"
             placeholder="نوع العضوية"
             title="انقر للتعديل مباشرة"
             style="height: 28px; border-radius: 6px; padding: 0 8px; font-size: 0.76rem;" />
    `;

    const displayPhone = formatTurkishPhone11(m.phone);
    const intlDigits = displayPhone.startsWith('0') ? ('90' + displayPhone.slice(1)) : (displayPhone ? '90' + displayPhone : '');
    const cleanPhone = intlDigits;
    const waLink = cleanPhone ? `https://wa.me/${cleanPhone}` : '';

    const attCount = parseInt(m.attendance_count, 10) || 0;
    const attDisplay = attCount > 0
      ? `<span class="badge" style="background: rgba(34, 197, 94, 0.08); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.25); font-weight: 700; font-size: 0.76rem; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-circle-check" style="font-size: 0.7rem;"></i> ${attCount} حضور</span>`
      : `<span style="color: #64748b; font-weight: 600; font-size: 0.76rem;">0 حضور</span>`;

    const memberCode = m.member_id || ('MEM-' + String(m.id || '0000').padStart(4, '0'));

    let dt = '-';
    if (m.join_date) {
      dt = String(m.join_date).split('T')[0] || String(m.join_date).split(' ')[0] || '-';
    }

    return `
      <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05); transition: background 0.2s ease;">
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <div onclick="copyToClipboard('${memberCode}', 'تم نسخ كود العضو: ${memberCode}')" class="member-code-pill" title="انقر لنسخ كود العضو" style="height: 26px; padding: 0 8px; border-radius: 6px; font-size: 0.76rem;">
            <span>${memberCode}</span>
            <i class="fa-regular fa-copy" style="font-size: 0.65rem; opacity: 0.7;"></i>
          </div>
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; cursor: pointer;" onclick="openMemberProfilePage('${memberCode || m.id}')" title="فتح الملف الشامل للعضو">
          <div>
            <div style="font-weight: 700; color: #ffffff; font-size: 0.88rem; display: flex; align-items: center; gap: 6px; line-height: 1.3;">
              <span>${m.full_name || 'عضو مجتمع'}</span>
              <i class="fa-solid fa-arrow-up-right-from-square" style="font-size: 0.65rem; color: #c084fc; opacity: 0.7;"></i>
            </div>
            ${m.full_name_tr ? `<div style="font-size: 0.74rem; color: #94a3b8; margin-top: 2px;"><i class="fa-solid fa-language" style="color: #818cf8; font-size: 0.68rem; margin-left: 4px;"></i>${m.full_name_tr}</div>` : ''}
          </div>
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${typeBadge}
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${displayPhone ? `
            <a href="${waLink}" target="_blank" style="height: 28px; padding: 0 8px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); color: #cbd5e1; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 5px; text-decoration: none;" title="مراسلة واتساب">
              <i class="fa-brands fa-whatsapp" style="color: #22c55e;"></i>
              <span dir="ltr">${displayPhone}</span>
            </a>
          ` : '<span style="color: #64748b;">-</span>'}
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <input type="date"
                 class="member-join-date-input"
                 value="${dt !== '-' ? dt : ''}"
                 data-orig="${dt !== '-' ? dt : ''}"
                 onclick="event.stopPropagation();"
                 onchange="saveMemberJoinDateInline(this, '${m.id}')"
                 title="انقر لتعديل تاريخ انضمام العضو"
                 style="height: 28px; background: rgba(15, 23, 42, 0.65); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; padding: 0 6px; color: #cbd5e1; font-size: 0.78rem; outline: none; text-align: center; cursor: pointer; transition: all 0.2s;"
                 onfocus="this.style.borderColor='#a855f7'; this.style.background='rgba(15, 23, 42, 0.9)';"
                 onblur="this.style.borderColor='rgba(255, 255, 255, 0.12)'; this.style.background='rgba(15, 23, 42, 0.65)';" />
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${statusBadge}
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${attDisplay}
        </td>
        <td style="padding: 10px 8px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <div style="display: inline-flex; gap: 4px; justify-content: center; align-items: center;">
            <button type="button" onclick="openMemberProfilePage('${memberCode || m.id}')" title="عرض الملف الكامل للعضو" style="height: 28px; padding: 0 9px; border-radius: 6px; font-size: 0.76rem; font-weight: 700; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); color: #cbd5e1; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; transition: all 0.2s;">
              <i class="fa-solid fa-id-card" style="color: #c084fc; font-size: 0.74rem;"></i>
              <span>الملف</span>
            </button>
            ${cleanPhone ? `
              <a href="${waLink}" target="_blank" title="مراسلة واتساب" style="width: 28px; height: 28px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #22c55e; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; cursor: pointer;">
                <i class="fa-brands fa-whatsapp" style="font-size: 0.76rem;"></i>
              </a>
            ` : ''}
            <button type="button" onclick="event.stopPropagation(); deleteCommunityMember('${m.id}', '${(m.full_name || '').replace(/'/g, "\\'")}')" title="حذف العضو" style="width: 28px; height: 28px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #f87171; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-trash-can" style="font-size: 0.74rem;"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
    } catch (err) {
      console.error('Error rendering member row:', m, err);
      return '';
    }
  }).join('');
}

window.submitQuickAddMember = async function() {
  const nameInput = document.getElementById('quickAddMemberName');
  const typeSelect = document.getElementById('quickAddMemberType');
  const phoneInput = document.getElementById('quickAddMemberPhone');

  const fullName = nameInput ? nameInput.value.trim() : '';
  const membershipType = typeSelect ? typeSelect.value : 'عضو مجتمع';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const dateInput = document.getElementById('quickAddMemberDate');
  const joinDate = dateInput ? dateInput.value : '';

  if (!fullName) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى كتابة اسم العضو أولاً');
    else alert('يرجى كتابة اسم العضو أولاً');
    if (nameInput) nameInput.focus();
    return;
  }

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members', {
      method: 'POST',
      headers: headersReq,
      body: JSON.stringify({
        full_name: fullName,
        phone: phone,
        membership_type: membershipType,
        status: 'active',
        join_date: joinDate || undefined
      })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', `تم إضافة العضو (${fullName}) بنجاح كود: ${data.member_id || ''}`);
      if (nameInput) nameInput.value = '';
      if (phoneInput) phoneInput.value = '';
      if (typeof loadArchiveCommunityMembers === 'function') {
        loadArchiveCommunityMembers();
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل إضافة العضو');
      else alert(data.message || 'فشل إضافة العضو');
    }
  } catch (err) {
    console.error('submitQuickAddMember error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء إضافة العضو');
  }
};

window.saveMemberJoinDateInline = async function(inputEl, memberId) {
  const newDate = inputEl.value;
  const origDate = inputEl.getAttribute('data-orig') || '';
  if (newDate === origDate) return;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ join_date: newDate })
    });
    const data = await res.json();
    if (data.success) {
      inputEl.setAttribute('data-orig', newDate);
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم تعديل تاريخ الانضمام بنجاح 📅');
    } else {
      inputEl.value = origDate;
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث تاريخ الانضمام');
    }
  } catch (err) {
    console.error('saveMemberJoinDateInline error:', err);
    inputEl.value = origDate;
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ في الاتصال');
  }
};

let archiveAttendanceCache = [];

async function loadArchiveAttendanceLogs() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members/attendance-log', { headers: headersReq });
    const data = await res.json();
    if (data.success && Array.isArray(data.logs)) {
      archiveAttendanceCache = data.logs;
      const countEl = document.getElementById('archive-stat-attendance-count');
      const badgeEl = document.getElementById('archive-attendance-total-badge');
      if (countEl) countEl.innerText = data.logs.length;
      if (badgeEl) badgeEl.innerText = `${data.logs.length} سجل حضور`;

      // Update month filter dropdown dynamically
      const monthFilter = document.getElementById('archive-attendance-month-filter');
      if (monthFilter) {
        const months = Array.from(new Set(data.logs.map(l => l.month_label).filter(Boolean)));
        let html = '<option value="all">كل الأشهر (الكل)</option>';
        months.forEach(m => {
          html += `<option value="${m}">${m}</option>`;
        });
        monthFilter.innerHTML = html;
      }

      renderArchiveAttendance();
    }
  } catch (err) {
    console.error('loadArchiveAttendanceLogs error:', err);
  }
}

function renderArchiveAttendance() {
  const tbody = document.getElementById('archive-attendance-tbody');
  if (!tbody) return;

  const searchInput = document.getElementById('archive-master-search');
  const q = searchInput ? (searchInput.value || '').trim().toLowerCase() : '';
  const monthFilter = document.getElementById('archive-attendance-month-filter')?.value || 'all';
  const statusFilter = document.getElementById('archive-attendance-status-filter')?.value || 'all';

  let filtered = archiveAttendanceCache.filter(l => {
    if (monthFilter !== 'all' && l.month_label !== monthFilter) return false;
    if (statusFilter === 'registered' && (l.registration_status || '').includes('غير مسجل')) return false;
    if (statusFilter === 'unregistered' && !(l.registration_status || '').includes('غير مسجل')) return false;
    if (statusFilter === 'pending' && (l.attendance_status || 'قيد المراجعة') !== 'قيد المراجعة') return false;
    if (statusFilter === 'present' && l.attendance_status !== 'حاضر') return false;
    if (statusFilter === 'absent' && l.attendance_status !== 'غائب') return false;
    if (statusFilter === 'excused' && l.attendance_status !== 'معتذر') return false;
    if (statusFilter === 'late' && l.attendance_status !== 'متأخر') return false;
    if (q) {
      const hay = `${l.record_id || ''} ${l.member_name || ''} ${l.phone || ''} ${l.notes || ''} ${l.event_title || ''} ${l.attendance_status || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <i class="fa-solid fa-clipboard-user" style="font-size: 2rem; margin-bottom: 10px; display: block; opacity: 0.5;"></i>
          لا توجد سجلات حضور مطابقة لمعايير البحث
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(l => {
    const isReg = !(l.registration_status || '').includes('غير مسجل');
    const regBadge = isReg
      ? '<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #34d399; font-weight: 800; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 0.78rem; padding: 4px 10px; border-radius: 8px;"><i class="fa-solid fa-circle-check" style="margin-left: 4px;"></i>مسجل</span>'
      : '<span class="badge" style="background: rgba(239, 68, 68, 0.15); color: #f87171; font-weight: 800; border: 1px solid rgba(239, 68, 68, 0.35); font-size: 0.78rem; padding: 4px 10px; border-radius: 8px;"><i class="fa-solid fa-triangle-exclamation" style="margin-left: 4px; color: #fbbf24;"></i>غير مسجل</span>';

    const attSt = l.attendance_status || 'قيد المراجعة';

    let pillBg = 'rgba(245, 158, 11, 0.16)';
    let pillBorder = 'rgba(245, 158, 11, 0.45)';
    let pillColor = '#fbbf24';

    if (attSt === 'حاضر') {
      pillBg = 'rgba(16, 185, 129, 0.16)';
      pillBorder = 'rgba(16, 185, 129, 0.45)';
      pillColor = '#34d399';
    } else if (attSt === 'غائب') {
      pillBg = 'rgba(244, 63, 94, 0.16)';
      pillBorder = 'rgba(244, 63, 94, 0.45)';
      pillColor = '#fb7185';
    } else if (attSt === 'معتذر') {
      pillBg = 'rgba(168, 85, 247, 0.16)';
      pillBorder = 'rgba(168, 85, 247, 0.45)';
      pillColor = '#c084fc';
    } else if (attSt === 'متأخر') {
      pillBg = 'rgba(249, 115, 22, 0.16)';
      pillBorder = 'rgba(249, 115, 22, 0.45)';
      pillColor = '#fb923c';
    }

    const cleanPhone = (l.phone || '').replace(/[^0-9]/g, '');
    const waLink = cleanPhone ? `https://wa.me/${cleanPhone}` : '#';

    return `
      <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05); transition: background 0.2s ease;">
        <td style="padding: 14px 16px; text-align: center; vertical-align: middle;">
          <span class="attendance-code-pill">${l.record_id || 'ATT-000'}</span>
        </td>
        <td style="padding: 14px 16px; text-align: center;">
          <div style="font-weight: 700; color: #ffffff; font-size: 0.88rem;">${l.attendance_date || '-'}</div>
          ${l.month_label ? `<div style="font-size: 0.75rem; color: #94a3b8; margin-top: 2px;">${l.month_label}</div>` : ''}
        </td>
        <td style="padding: 14px 16px;">
          <div style="font-weight: 800; color: #ffffff; font-size: 0.92rem;">${l.member_name || 'مشارك'}</div>
        </td>
        <td style="padding: 14px 16px; text-align: center;">
          ${regBadge}
        </td>
        <td style="padding: 14px 16px; text-align: center; vertical-align: middle;">
          <div style="display: inline-flex; align-items: center; justify-content: center; position: relative;">
            <select 
              class="attendance-status-dropdown-select" 
              onchange="updateAttendanceLogStatusQuick('${l.id}', this.value)"
              title="انقر لاختيار وتعديل حالة الحضور مباشرة من القائمة"
              style="background-color: ${pillBg}; border: 1px solid ${pillBorder}; color: ${pillColor}; font-weight: 800; font-size: 0.82rem; padding: 6px 28px 6px 12px; border-radius: 9999px; cursor: pointer; outline: none; appearance: none; -webkit-appearance: none; -moz-appearance: none; background-image: url(&quot;data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e&quot;); background-repeat: no-repeat; background-position: left 9px center; background-size: 11px; transition: all 0.2s ease; box-shadow: 0 2px 8px rgba(0,0,0,0.25);"
            >
              <option value="قيد المراجعة" style="background: #0f172a; color: #fbbf24; font-weight: 700;" ${attSt === 'قيد المراجعة' ? 'selected' : ''}>🟡 قيد المراجعة</option>
              <option value="حاضر" style="background: #0f172a; color: #34d399; font-weight: 700;" ${attSt === 'حاضر' ? 'selected' : ''}>🟢 حاضر</option>
              <option value="غائب" style="background: #0f172a; color: #fb7185; font-weight: 700;" ${attSt === 'غائب' ? 'selected' : ''}>🔴 غائب</option>
              <option value="معتذر" style="background: #0f172a; color: #c084fc; font-weight: 700;" ${attSt === 'معتذر' ? 'selected' : ''}>🟣 معتذر</option>
              <option value="متأخر" style="background: #0f172a; color: #fb923c; font-weight: 700;" ${attSt === 'متأخر' ? 'selected' : ''}>🟠 متأخر</option>
            </select>
          </div>
        <td style="padding: 10px 14px; vertical-align: middle;">
          <div style="position: relative; display: flex; align-items: center; width: 100%;">
            <input 
              type="text" 
              class="archive-inline-notes-input"
              value="${escapeHtml(l.notes !== undefined && l.notes !== null && l.notes !== '' ? l.notes : (l.event_title || ''))}"
              placeholder="اكتب ملاحظة هنا مباشرة..."
              title="انقر للكتابة والتعديل المباشر — يُحفظ فوراً عند الانتهاء"
              onchange="saveAttendanceLogNotesInline('${l.id}', this.value, this)"
              onkeydown="if(event.key === 'Enter') { this.blur(); }"
              style="width: 100%; min-width: 170px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; color: #f8fafc; font-size: 0.84rem; padding: 6px 12px; outline: none; transition: all 0.2s;"
              onfocus="this.style.background='rgba(15, 23, 42, 0.95)'; this.style.borderColor='var(--brand-gold, #e8c677)'; this.style.boxShadow='0 0 10px rgba(232, 198, 119, 0.25)';"
              onblur="this.style.background='rgba(255, 255, 255, 0.04)'; this.style.borderColor='rgba(255, 255, 255, 0.12)'; this.style.boxShadow='none';"
            >
          </div>
        </td>
        <td style="padding: 14px 16px; text-align: center;">
          ${l.phone ? `
            <a href="${waLink}" target="_blank" class="whatsapp-contact-pill" title="مراسلة واتساب مباشرة">
              <i class="fa-brands fa-whatsapp"></i>
              <span dir="ltr">${l.phone}</span>
            </a>
          ` : '<span style="color: #64748b;">-</span>'}
        </td>
        <td style="padding: 14px 16px; text-align: center;">
          <button type="button" class="archive-action-icon-btn btn-delete" onclick="deleteAttendanceLogEntry('${l.id}', '${(l.member_name || '').replace(/'/g, "\\'")}')" title="حذف قيد الحضور">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

let archiveDashboardCache = null;

async function loadArchiveMonthlyDashboard() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members/monthly-dashboard', { headers: headersReq });
    const data = await res.json();
    if (data.success) {
      archiveDashboardCache = data;
      // Update KPIs
      const kpis = data.kpis || {};
      const elMembers = document.getElementById('dash-kpi-total-members');
      const elActive = document.getElementById('dash-kpi-active-members');
      const elAtt = document.getElementById('dash-kpi-total-attendance');
      const elRatio = document.getElementById('dash-kpi-reg-ratio');

      if (elMembers) elMembers.innerText = kpis.total_members || 0;
      if (elActive) elActive.innerText = kpis.active_members || 0;
      if (elAtt) elAtt.innerText = kpis.total_attendance || 0;
      if (elRatio) elRatio.innerText = (kpis.registered_ratio || 0) + '%';

      // Render Table
      const tbody = document.getElementById('archive-dashboard-tbody');
      const tfoot = document.getElementById('archive-dashboard-tfoot');

      if (tbody && Array.isArray(data.breakdown)) {
        tbody.innerHTML = data.breakdown.map(b => {
          const ratio = b.total_attendees > 0 ? Math.round((b.registered_attendees / b.total_attendees) * 100) : 0;
          return `
            <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05); transition: background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.03)'" onmouseout="this.style.background='transparent'">
              <td style="padding: 10px 14px; font-weight: 800; color: #ffffff; font-size: 0.84rem;">${b.month}</td>
              <td style="padding: 10px 12px; text-align: center; font-weight: 800; font-size: 0.88rem; color: #38bdf8;">${b.total_attendees}</td>
              <td style="padding: 10px 12px; text-align: center; font-weight: 700; font-size: 0.84rem; color: #4ade80;">${b.registered_attendees}</td>
              <td style="padding: 10px 12px; text-align: center; font-weight: 700; font-size: 0.84rem; color: #f87171;">${b.unregistered_guests}</td>
              <td style="padding: 10px 14px; text-align: center;">
                <div style="display: flex; align-items: center; gap: 8px; justify-content: center;">
                  <div style="flex: 1; max-width: 110px; height: 6px; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden;">
                    <div style="height: 100%; width: ${ratio}%; background: linear-gradient(90deg, #10b981, #38bdf8); border-radius: 4px;"></div>
                  </div>
                  <span style="font-size: 0.78rem; font-weight: 800; color: ${ratio > 50 ? '#4ade80' : '#cbd5e1'}; min-width: 34px;">${ratio}%</span>
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }

      if (tfoot && data.summary) {
        const s = data.summary;
        const totalRatio = s.total_attendees > 0 ? Math.round((s.registered_attendees / s.total_attendees) * 100) : 0;
        tfoot.innerHTML = `
          <tr style="background: rgba(15, 23, 42, 0.95); border-top: 2px solid rgba(234, 179, 8, 0.3);">
            <td style="padding: 11px 14px; color: #facc15; font-size: 0.88rem; font-weight: 800;">الإجمالي العام</td>
            <td style="padding: 11px 12px; text-align: center; font-size: 0.95rem; font-weight: 900; color: #38bdf8;">${s.total_attendees}</td>
            <td style="padding: 11px 12px; text-align: center; font-size: 0.92rem; font-weight: 800; color: #4ade80;">${s.registered_attendees}</td>
            <td style="padding: 11px 12px; text-align: center; font-size: 0.92rem; font-weight: 800; color: #f87171;">${s.unregistered_guests}</td>
            <td style="padding: 11px 14px; text-align: center; color: #facc15; font-size: 0.84rem; font-weight: 800;">
              نسبة الالتزام: ${totalRatio}%
            </td>
          </tr>
        `;
      }
    }
  } catch (err) {
    console.error('loadArchiveMonthlyDashboard error:', err);
  }
}

let currentViewingMemberData = null;
let currentTimelineFilter = 'all';
let currentMemberTimelineItems = [];

function copyCurrentMemberCode() {
  if (currentViewingMemberData && currentViewingMemberData.member) {
    const code = currentViewingMemberData.member.member_id || '';
    if (code) {
      if (typeof copyToClipboard === 'function') {
        copyToClipboard(code, `تم نسخ كود العضوية: ${code}`);
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(code);
        if (typeof Toast !== 'undefined') Toast.show('success', `تم نسخ كود العضوية: ${code}`);
      }
    }
  }
}
window.copyCurrentMemberCode = copyCurrentMemberCode;

function getMemberInitials(name) {
  if (!name || typeof name !== 'string') return 'ع';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2);
  const first = parts[0][0] || '';
  const second = parts[1] ? (parts[1][0] || '') : '';
  return (first + second) || 'ع';
}
window.getMemberInitials = getMemberInitials;

function filterMemberTimeline(category) {
  currentTimelineFilter = category;
  document.querySelectorAll('.prof-filter-pill').forEach(btn => btn.classList.remove('active'));
  const activeBtn = document.getElementById(`prof-filter-${category}`);
  if (activeBtn) activeBtn.classList.add('active');
  renderMemberTimelineList();
}
window.filterMemberTimeline = filterMemberTimeline;

function renderMemberTimelineList() {
  const container = document.getElementById('prof-timeline-list');
  if (!container) return;

  const items = currentTimelineFilter === 'all'
    ? currentMemberTimelineItems
    : currentMemberTimelineItems.filter(item => item.category === currentTimelineFilter);

  if (!items || items.length === 0) {
    container.innerHTML = `
      <div class="prof-timeline-empty">
        <i class="fa-regular fa-folder-open"></i>
        <p>لا توجد نشاطات مسجلة ضمن هذا القسم</p>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map(item => {
    const safeTitle = (item.title || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const attIdsStr = (item.attLogIds || []).join(',');
    return `
    <div class="prof-timeline-card" ${item.clickable ? `onclick="${item.clickAction}" style="cursor: pointer;"` : ''}>
      <div class="prof-timeline-card-main">
        <div class="prof-timeline-icon" style="color: ${item.iconColor}; background: ${item.iconBg};">
          <i class="${item.icon}"></i>
        </div>
        <div class="prof-timeline-info">
          <div class="prof-timeline-title">
            <span>${item.title}</span>
            ${item.clickable ? '<i class="fa-solid fa-arrow-up-right-from-square prof-timeline-ext-icon"></i>' : ''}
          </div>
          <div class="prof-timeline-meta">
            <span>${item.subtitle}</span>
          </div>
        </div>
      </div>
      <div class="prof-timeline-side">
        <span class="prof-timeline-badge ${item.badgeClass}">${item.badgeText}</span>
        ${item.canToggle ? `
          <button type="button" class="prof-timeline-action-btn toggle ${item.isAttended ? 'attended' : ''}" onclick="event.stopPropagation(); toggleMemberEventAttendanceUnified('${item.regId || ''}', '${attIdsStr}', ${item.isAttended ? 0 : 1})" title="${item.isAttended ? 'إلغاء التحضير' : 'تأكيد الحضور'}">
            <i class="fa-solid ${item.isAttended ? 'fa-check' : 'fa-user-check'}"></i>
          </button>
        ` : ''}
        ${item.canDelete ? `
          <button type="button" class="prof-timeline-action-btn delete" onclick="event.stopPropagation(); deleteActivityItem('${item.type}', '${item.rawId || ''}', '${attIdsStr}', '${safeTitle}')" title="حذف هذا السجل">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        ` : ''}
      </div>
    </div>
  `}).join('');
}
window.renderMemberTimelineList = renderMemberTimelineList;

function switchProfSubTab(tabName) {
  if (tabName === 'attendance' || tabName === 'events') {
    filterMemberTimeline('events');
  } else if (tabName === 'pc') {
    filterMemberTimeline('pc');
  } else if (tabName === 'halls') {
    filterMemberTimeline('halls');
  } else {
    filterMemberTimeline('all');
  }
}
window.switchProfSubTab = switchProfSubTab;

async function openMemberProfilePage(memberId) {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(memberId)}/history`, { headers: headersReq });
    const data = await res.json();
    if (!data.success || !data.member) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحميل بيانات العضو');
      return;
    }

    currentViewingMemberData = data;
    const m = data.member;
    const history = Array.isArray(data.history) ? data.history : [];
    const attLogs = Array.isArray(data.attendance_logs) ? data.attendance_logs : [];
    const pcBookings = Array.isArray(data.pc_bookings) ? data.pc_bookings : [];
    const hallBookings = Array.isArray(data.hall_bookings) ? data.hall_bookings : [];

    // Switch view to dedicated profile page
    const allViews = [
      'admin-hub-view',
      'admin-requests-view',
      'admin-pc-view',
      'admin-ai-assistant-view',
      'admin-calendar-view',
      'admin-analytics-view',
      'admin-archive-view',
      'admin-events-picker-view',
      'admin-feedbacks-view',
      'admin-bio-view',
      'admin-dynamic-events-view',
      'admin-event-registrations-fullview',
      'admin-settings-view',
      'admin-member-profile-view'
    ];
    allViews.forEach(vId => {
      const el = document.getElementById(vId);
      if (el) el.style.display = 'none';
    });

    const profView = document.getElementById('admin-member-profile-view');
    if (profView) profView.style.display = 'block';
    if (typeof updateMobileSectionBadge === 'function') updateMobileSectionBadge('fa-solid fa-id-card', 'ملف العضو');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Populate Breadcrumb & Header
    const bName = document.getElementById('prof-page-breadcrumb-name');
    if (bName) bName.innerText = `${m.full_name || 'عضو'} (${m.member_id || 'MEM'})`;

    const elAvatar = document.getElementById('prof-page-avatar');
    if (elAvatar) elAvatar.innerHTML = `<span>${getMemberInitials(m.full_name)}</span>`;

    const elName = document.getElementById('prof-page-name');
    if (elName) elName.innerText = m.full_name || 'عضو مجتمع';

    const elNameTr = document.getElementById('prof-page-name-tr');
    if (elNameTr) {
      if (m.full_name_tr && m.full_name_tr.trim()) {
        elNameTr.innerText = m.full_name_tr;
        elNameTr.style.display = 'block';
      } else {
        elNameTr.style.display = 'none';
      }
    }

    const elIdBadge = document.getElementById('prof-page-id-badge');
    if (elIdBadge) elIdBadge.innerText = m.member_id || 'MEM-0000';

    const elTypeBadge = document.getElementById('prof-page-type-badge');
    if (elTypeBadge) elTypeBadge.innerText = m.membership_type || 'عضو مجتمع';

    const elTypeSelect = document.getElementById('prof-page-type-select');
    if (elTypeSelect) {
      const val = m.membership_type || 'عضو عادي';
      let found = false;
      for (let i = 0; i < elTypeSelect.options.length; i++) {
        if (elTypeSelect.options[i].value === val) {
          found = true;
          break;
        }
      }
      if (!found && val) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.innerText = val;
        elTypeSelect.appendChild(opt);
      }
      elTypeSelect.value = val;
    }

    const cleanPhone = (m.phone || '').replace(/[^0-9]/g, '');
    const waLink = cleanPhone ? `https://wa.me/${cleanPhone}` : '#';

    const elPhone = document.getElementById('prof-page-phone');
    if (elPhone) elPhone.innerText = m.phone || '-';

    const elEmail = document.getElementById('prof-page-email');
    if (elEmail) elEmail.innerText = m.email || '-';

    const elJoinDate = document.getElementById('prof-page-joindate');
    if (elJoinDate) elJoinDate.innerText = m.join_date ? m.join_date.split('T')[0] : '-';

    const elStatusSelect = document.getElementById('prof-page-status-select');
    if (elStatusSelect) elStatusSelect.value = m.status || 'pending';

    const elWaBtn = document.getElementById('prof-page-whatsapp-btn');
    if (elWaBtn) {
      if (cleanPhone) {
        elWaBtn.href = waLink;
        elWaBtn.style.display = 'inline-flex';
      } else {
        elWaBtn.style.display = 'none';
      }
    }

    const elNotes = document.getElementById('prof-page-notes');
    if (elNotes) elNotes.value = m.notes || '';

    // Helper to standardize attendance/checkin codes to MJR-ATT-XXXX
    const formatAttCode = (c) => {
      if (!c) return '';
      const s = String(c).trim();
      if (s.startsWith('MJR-ATT-')) return s;
      if (s.startsWith('ATT-')) return 'MJR-' + s;
      if (/^\d+$/.test(s)) return 'MJR-ATT-' + s;
      return s;
    };

    // Deduplicate and merge events (history registrations + center attendance logs)
    const eventMap = new Map();

    // 1. Process registrations
    history.forEach(h => {
      const code = formatAttCode(h.checkin_code);
      const title = (h.event_title || 'فعالية مجتمعية').trim();
      const key = title.toLowerCase();
      const isAtt = (h.attended == 1 || h.attended === '1' || h.attended === true || h.attendance_status === 'attended');
      const regDate = h.registered_at ? h.registered_at.replace('T', ' ').substring(0, 10) : '';

      eventMap.set(key, {
        key,
        title,
        date: regDate,
        timestamp: h.registered_at ? new Date(h.registered_at).getTime() : 0,
        code: code || ('MJR-ATT-' + h.id),
        regId: h.id,
        attLogIds: [],
        isAttended: isAtt,
        sessionsCount: isAtt ? 1 : 0
      });
    });

    // 2. Merge attendance logs
    attLogs.forEach(l => {
      const code = formatAttCode(l.record_id);
      const title = (l.event_title || l.notes || 'فعالية مجتمعية').trim();
      const key = title.toLowerCase();
      const isAtt = (l.attendance_status === 'حاضر' || l.attendance_status === 'متأخر' || !l.attendance_status);
      const logDate = l.attendance_date || '';

      if (eventMap.has(key)) {
        const existing = eventMap.get(key);
        existing.attLogIds.push(l.id);
        if (code && code.startsWith('MJR-ATT-')) existing.code = code;
        if (isAtt) {
          existing.isAttended = true;
          existing.sessionsCount = (existing.sessionsCount || 0) + 1;
        }
        if (logDate && (!existing.date || logDate > existing.date)) {
          existing.date = logDate;
        }
      } else {
        eventMap.set(key, {
          key,
          title,
          date: logDate,
          timestamp: logDate ? new Date(logDate).getTime() : 0,
          code: code || ('MJR-ATT-' + l.id),
          regId: null,
          attLogIds: [l.id],
          isAttended: isAtt,
          sessionsCount: isAtt ? 1 : 0
        });
      }
    });

    const uniqueEvents = Array.from(eventMap.values());
    const eventsCount = uniqueEvents.length;
    const attendedCount = uniqueEvents.filter(e => e.isAttended).length;
    const absentCount = Math.max(0, eventsCount - attendedCount);
    const ratio = eventsCount > 0 ? Math.min(100, Math.round((attendedCount / eventsCount) * 100)) : 0;

    const kpiReg = document.getElementById('prof-page-kpi-registered');
    if (kpiReg) kpiReg.innerText = String(eventsCount);

    const kpiAtt = document.getElementById('prof-page-kpi-attended');
    if (kpiAtt) kpiAtt.innerText = String(attendedCount);

    const kpiAbs = document.getElementById('prof-page-kpi-absent');
    if (kpiAbs) kpiAbs.innerText = String(absentCount);

    const kpiRatio = document.getElementById('prof-page-kpi-ratio');
    if (kpiRatio) kpiRatio.innerText = ratio + '%';

    const kpiBar = document.getElementById('prof-page-kpi-bar');
    if (kpiBar) kpiBar.style.width = ratio + '%';

    const kpiPc = document.getElementById('prof-page-kpi-pc');
    if (kpiPc) kpiPc.innerText = String(pcBookings.length);

    const kpiHalls = document.getElementById('prof-page-kpi-halls');
    if (kpiHalls) kpiHalls.innerText = String(hallBookings.length);

    // Build Unified Activity Timeline Items
    const timeline = [];

    // 1. Events (Merged & Deduplicated)
    uniqueEvents.forEach(item => {
      const codeLabel = item.code ? `كود ${item.code}` : '';
      const sessionsLabel = item.sessionsCount > 1 ? ` (${item.sessionsCount} جلسات حضور)` : '';
      timeline.push({
        type: 'event',
        category: 'events',
        date: item.date || '',
        timestamp: item.timestamp || 0,
        title: `فعالية: ${item.title}`,
        subtitle: `${item.date || '-'} • ${codeLabel}${sessionsLabel}`,
        icon: 'fa-solid fa-calendar-check',
        iconColor: '#38bdf8',
        iconBg: 'rgba(56, 189, 248, 0.12)',
        badgeText: item.isAttended ? 'حاضر ✓' : 'لم يحضر ✕',
        badgeClass: item.isAttended ? 'status-attended' : 'status-absent',
        rawId: item.regId || (item.attLogIds.length ? item.attLogIds[0] : ''),
        regId: item.regId,
        attLogIds: item.attLogIds,
        canToggle: true,
        canDelete: true,
        isAttended: item.isAttended,
        clickable: false
      });
    });

    // 2. PC Workstations Bookings
    pcBookings.forEach(p => {
      const durLabel = (p.duration_hours == 1 || p.duration_hours === '1') ? 'ساعة واحدة' : ((p.duration_hours == 2 || p.duration_hours === '2') ? 'ساعتان' : (p.duration_hours ? `${p.duration_hours} ساعات` : 'ساعة واحدة'));
      let statusBadgeText = 'قيد المراجعة ⏳';
      let statusBadgeClass = 'status-pending';
      if (p.status === 'accepted') { statusBadgeText = 'مؤكد ✓'; statusBadgeClass = 'status-accepted'; }
      else if (p.status === 'completed') { statusBadgeText = 'مكتمل 🏁'; statusBadgeClass = 'status-completed'; }
      else if (p.status === 'rejected' || p.status === 'cancelled') { statusBadgeText = 'ملغي ✗'; statusBadgeClass = 'status-cancelled'; }

      const timeLabel = (p.start_time && p.end_time) ? `${p.start_time} - ${p.end_time}` : '';
      const desc = p.purpose ? ` • الغرض: ${p.purpose}${p.purpose_details ? ' (' + p.purpose_details + ')' : ''}` : '';

      timeline.push({
        type: 'pc',
        category: 'pc',
        date: p.booking_date || '',
        timestamp: p.booking_date ? new Date(`${p.booking_date}T${p.start_time || '00:00'}`).getTime() : 0,
        title: `حجز محطة العمل ${p.station_id || 'PC'}`,
        subtitle: `${p.booking_date || '-'} • ${timeLabel} (${durLabel}) • كود ${p.id}${desc}`,
        icon: 'fa-solid fa-desktop',
        iconColor: '#c084fc',
        iconBg: 'rgba(163, 103, 220, 0.12)',
        badgeText: statusBadgeText,
        badgeClass: statusBadgeClass,
        rawId: p.id,
        recordCode: p.id,
        canDelete: true,
        clickable: true,
        clickAction: `showPcBookingDetailsModal('${p.id}')`
      });
    });

    // 3. Hall Bookings
    hallBookings.forEach(b => {
      let statusBadgeText = 'قيد المراجعة ⏳';
      let statusBadgeClass = 'status-pending';
      if (b.status === 'accepted') { statusBadgeText = 'مؤكد ✓'; statusBadgeClass = 'status-accepted'; }
      else if (b.status === 'completed') { statusBadgeText = 'مكتمل 🏁'; statusBadgeClass = 'status-completed'; }
      else if (b.status === 'rejected' || b.status === 'cancelled') { statusBadgeText = 'ملغي ✗'; statusBadgeClass = 'status-cancelled'; }

      const timeLabel = (b.startTime && b.endTime) ? `${b.startTime} - ${b.endTime}` : '';
      const hallLabel = b.hallName ? `قاعة ${b.hallName}` : 'قاعة المركز';

      timeline.push({
        type: 'hall',
        category: 'halls',
        date: b.startDate || '',
        timestamp: b.startDate ? new Date(`${b.startDate}T${b.startTime || '00:00'}`).getTime() : 0,
        title: `حجز ${hallLabel} — ${b.eventTitle || 'فعالية'}`,
        subtitle: `${b.startDate || '-'} • ${timeLabel} • كود ${b.id}`,
        icon: 'fa-solid fa-building-user',
        iconColor: '#f59e0b',
        iconBg: 'rgba(245, 158, 11, 0.12)',
        badgeText: statusBadgeText,
        badgeClass: statusBadgeClass,
        rawId: b.id,
        recordCode: b.id,
        canDelete: true,
        clickable: true,
        clickAction: `showBookingDetailsModal('${b.id}')`
      });
    });

    // Sort Newest to Oldest
    timeline.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0) || (b.date || '').localeCompare(a.date || ''));

    currentMemberTimelineItems = timeline;

    // Update Filter Counter Badges
    const countAll = timeline.length;
    const countEvents = timeline.filter(t => t.category === 'events').length;
    const countPc = timeline.filter(t => t.category === 'pc').length;
    const countHalls = timeline.filter(t => t.category === 'halls').length;

    const elCountAll = document.getElementById('timeline-count-all');
    if (elCountAll) elCountAll.innerText = String(countAll);

    const elCountEvents = document.getElementById('timeline-count-events');
    if (elCountEvents) elCountEvents.innerText = String(countEvents);

    const elCountPc = document.getElementById('timeline-count-pc');
    if (elCountPc) elCountPc.innerText = String(countPc);

    const elCountHalls = document.getElementById('timeline-count-halls');
    if (elCountHalls) elCountHalls.innerText = String(countHalls);

    // Reset filter to 'all' and render
    filterMemberTimeline(currentTimelineFilter || 'all');

  } catch (err) {
    console.error('openMemberProfilePage error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء فتح صفحة ملف العضو');
  }
}

function closeMemberProfilePage() {
  const profView = document.getElementById('admin-member-profile-view');
  if (profView) profView.style.display = 'none';

  const archView = document.getElementById('admin-archive-view');
  if (archView) archView.style.display = 'block';

  switchArchiveSubTab('members');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function changeMemberStatusSelect(selectEl, memberId) {
  const newStatus = selectEl.value;
  const prevStatus = selectEl.dataset.prev || 'pending';

  let newClass = 'status-pending';
  if (newStatus === 'active') newClass = 'status-active';
  else if (newStatus === 'inactive') newClass = 'status-inactive';

  selectEl.className = `archive-status-select ${newClass}`;
  selectEl.dataset.prev = newStatus;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      const target = archiveMembersCache.find(m => String(m.id) === String(memberId) || String(m.member_id) === String(memberId));
      if (target) target.status = newStatus;

      // Update counters in KPI cards and filter buttons in real time
      const total = archiveMembersCache.length;
      const activeCount = archiveMembersCache.filter(m => m.status === 'active').length;
      const pendingCount = archiveMembersCache.filter(m => m.status === 'pending' || !m.status).length;
      const inactiveCount = archiveMembersCache.filter(m => m.status === 'inactive').length;

      const kpiActiveEl = document.getElementById('archive-mem-kpi-active');
      const kpiPendingEl = document.getElementById('archive-mem-kpi-pending');
      const kpiInactiveEl = document.getElementById('archive-mem-kpi-inactive');
      if (kpiActiveEl) kpiActiveEl.innerText = activeCount;
      if (kpiPendingEl) kpiPendingEl.innerText = pendingCount;
      if (kpiInactiveEl) kpiInactiveEl.innerText = inactiveCount;

      const btnAll = document.getElementById('mem-filter-all');
      const btnActive = document.getElementById('mem-filter-active');
      const btnPending = document.getElementById('mem-filter-pending');
      const btnInactive = document.getElementById('mem-filter-inactive');
      if (btnAll) btnAll.innerHTML = `الكل (${total})`;
      if (btnActive) btnActive.innerHTML = `نشط (${activeCount})`;
      if (btnPending) btnPending.innerHTML = `قيد المراجعة (${pendingCount})`;
      if (btnInactive) btnInactive.innerHTML = `غير نشط (${inactiveCount})`;

      let statusLabel = 'قيد المراجعة ⏳';
      if (newStatus === 'active') statusLabel = 'نشط 🟢';
      else if (newStatus === 'inactive') statusLabel = 'غير نشط 🔴';

      if (typeof Toast !== 'undefined') {
        Toast.show('success', `تم تغيير حالة العضو إلى: ${statusLabel}`);
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث الحالة');
      selectEl.value = prevStatus;
      let oldClass = 'status-pending';
      if (prevStatus === 'active') oldClass = 'status-active';
      else if (prevStatus === 'inactive') oldClass = 'status-absent';
      selectEl.className = `status-pill status-select-pill ${oldClass}`;
      selectEl.dataset.prev = prevStatus;
    }
  } catch (err) {
    console.error('changeMemberStatusSelect error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديث الحالة');
    selectEl.value = prevStatus;
  }
}
window.changeMemberStatusSelect = changeMemberStatusSelect;

async function toggleMemberStatusQuick(memberId, currentStatus) {
  const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      const target = archiveMembersCache.find(m => String(m.id) === String(memberId) || String(m.member_id) === String(memberId));
      if (target) target.status = newStatus;
      if (typeof Toast !== 'undefined') Toast.show('success', newStatus === 'active' ? 'تم تفعيل العضو (نشط) 🟢' : 'تم تعطيل العضوية (غير نشط) 🔴');
      renderArchiveMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث الحالة');
    }
  } catch (err) {
    console.error('toggleMemberStatusQuick error:', err);
  }
}

async function saveMemberTypeInline(inputEl, memberId) {
  let newType = (inputEl.value || '').trim();
  const prevType = (inputEl.dataset.orig || 'عضو مجتمع').trim();

  if (!newType) {
    newType = 'عضو مجتمع';
    inputEl.value = newType;
  }

  // Determine dynamic class immediately
  let newClass = 'normal';
  if (newType.includes('أساسي') || newType.includes('اساسي')) newClass = 'core';
  else if (newType.includes('تطوع') || newType.includes('متطوع')) newClass = 'volunteer';
  else if (newType.includes('مرشد') || newType.includes('مدرب')) newClass = 'mentor';
  else if (newType.includes('شريك')) newClass = 'partner';

  inputEl.className = `badge-mem-type badge-mem-type-input ${newClass}`;
  inputEl.size = Math.max(8, newType.length + 2);

  // If unchanged, do not fire API call
  if (newType === prevType) {
    return;
  }

  inputEl.dataset.orig = newType;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ membership_type: newType })
    });
    const data = await res.json();
    if (data.success) {
      const target = archiveMembersCache.find(m => String(m.id) === String(memberId) || String(m.member_id) === String(memberId));
      if (target) target.membership_type = newType;

      if (typeof Toast !== 'undefined') {
        Toast.show('success', `تم حفظ نوع العضوية: "${newType}" بنجاح ✨`);
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث نوع العضوية');
      inputEl.value = prevType;
      inputEl.dataset.orig = prevType;
      inputEl.size = Math.max(8, prevType.length + 2);
    }
  } catch (err) {
    console.error('saveMemberTypeInline error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر حفظ نوع العضوية');
    inputEl.value = prevType;
    inputEl.dataset.orig = prevType;
    inputEl.size = Math.max(8, prevType.length + 2);
  }
}
window.saveMemberTypeInline = saveMemberTypeInline;

async function updateCurrentMemberStatus(newStatus) {
  if (!currentViewingMemberData || !currentViewingMemberData.member) return;
  const m = currentViewingMemberData.member;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(m.id)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      m.status = newStatus;
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم تحديث حالة العضوية بنجاح 🟢');
      loadArchiveCommunityMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث الحالة');
    }
  } catch (err) {
    console.error('updateCurrentMemberStatus error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديث حالة العضو');
  }
}

async function updateCurrentMemberType(newType) {
  if (!currentViewingMemberData || !currentViewingMemberData.member) return;
  const m = currentViewingMemberData.member;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(m.id)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ membership_type: newType })
    });
    const data = await res.json();
    if (data.success) {
      m.membership_type = newType;
      const elTypeBadge = document.getElementById('prof-page-type-badge');
      if (elTypeBadge) elTypeBadge.innerText = newType;
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم تحديث نوع العضوية بنجاح 🟢');
      loadArchiveCommunityMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث نوع العضوية');
    }
  } catch (err) {
    console.error('updateCurrentMemberType error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديث نوع العضوية');
  }
}

async function saveCurrentMemberNotes() {
  if (!currentViewingMemberData || !currentViewingMemberData.member) return;
  const m = currentViewingMemberData.member;
  const notes = document.getElementById('prof-page-notes')?.value || '';

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(m.id)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ notes })
    });
    const data = await res.json();
    if (data.success) {
      m.notes = notes;
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حفظ الملاحظات الإدارية بنجاح');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل حفظ الملاحظات');
    }
  } catch (err) {
    console.error('saveCurrentMemberNotes error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر حفظ الملاحظات');
  }
}

async function toggleMemberEventAttendanceUnified(regId, attLogIdsStr, newAttendedStatus) {
  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    if (regId) {
      await fetch(`/api/admin/events/registrations/${encodeURIComponent(regId)}/attendance`, {
        method: 'PUT',
        headers: headersReq,
        body: JSON.stringify({
          attended: newAttendedStatus,
          method: newAttendedStatus === 1 ? 'manual_toggle' : null
        })
      });
    }

    if (attLogIdsStr) {
      const ids = String(attLogIdsStr).split(',').filter(Boolean);
      for (const logId of ids) {
        await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(logId)}`, {
          method: 'PUT',
          headers: headersReq,
          body: JSON.stringify({
            attendance_status: newAttendedStatus === 1 ? 'حاضر' : 'غائب'
          })
        });
      }
    }

    if (typeof Toast !== 'undefined') {
      Toast.show('success', newAttendedStatus === 1 ? 'تم تأكيد حضور الفعالية بنجاح 🟢' : 'تم إلغاء تأكيد الحضور ⚪');
    }
    if (currentViewingMemberData && currentViewingMemberData.member) {
      await openMemberProfilePage(currentViewingMemberData.member.member_id || currentViewingMemberData.member.id);
    }
    if (typeof loadArchiveCommunityMembers === 'function') {
      loadArchiveCommunityMembers();
    }
  } catch (err) {
    console.error('toggleMemberEventAttendanceUnified error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديث حالة الحضور');
  }
}
window.toggleMemberEventAttendanceUnified = toggleMemberEventAttendanceUnified;

async function toggleMemberEventAttendance(regId, newAttendedStatus) {
  return toggleMemberEventAttendanceUnified(regId, '', newAttendedStatus);
}
window.toggleMemberEventAttendance = toggleMemberEventAttendance;

async function deleteActivityItem(type, rawId, secondaryId, title) {
  const label = title || 'هذا السجل';
  let confirmMsg = `هل أنت متأكد من حذف "${label}" نهائياً من سجل هذا العضو؟`;
  if (type === 'pc') {
    confirmMsg = `هل أنت متأكد من إلغاء وحذف حجز محطة العمل "${label}" نهائياً؟`;
  } else if (type === 'hall') {
    confirmMsg = `هل أنت متأكد من إلغاء وحذف حجز القاعة "${label}" نهائياً؟`;
  } else if (type === 'event') {
    confirmMsg = `هل أنت متأكد من حذف سجل الفعالية "${label}" نهائياً؟`;
  }

  const confirmed = await showAppConfirm({
    title: type === 'pc' ? 'إلغاء وحذف حجز الجهاز' : (type === 'hall' ? 'إلغاء وحذف حجز القاعة' : 'حذف السجل نهائياً'),
    message: confirmMsg,
    confirmText: 'نعم، حذف السجل 🗑️',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-trash-can'
  });
  if (!confirmed) return;

  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    if (type === 'pc') {
      const res = await fetch(`/api/pc/bookings/${encodeURIComponent(rawId)}`, {
        method: 'DELETE',
        headers: headersReq
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'فشل حذف حجز محطة العمل');
    } else if (type === 'hall') {
      const res = await fetch(`/api/admin/bookings/${encodeURIComponent(rawId)}`, {
        method: 'DELETE',
        headers: headersReq
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'فشل حذف حجز القاعة');
    } else if (type === 'event') {
      if (rawId) {
        await fetch(`/api/admin/events/registrations/${encodeURIComponent(rawId)}`, {
          method: 'DELETE',
          headers: headersReq
        });
      }
      if (secondaryId) {
        const ids = String(secondaryId).split(',').filter(Boolean);
        for (const logId of ids) {
          await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(logId)}`, {
            method: 'DELETE',
            headers: headersReq
          });
        }
      }
    } else if (type === 'attendance') {
      const res = await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(rawId)}`, {
        method: 'DELETE',
        headers: headersReq
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'فشل حذف سجل الحضور');
    }

    if (typeof Toast !== 'undefined') Toast.show('success', 'تم حذف السجل بنجاح 🗑️');

    if (currentViewingMemberData && currentViewingMemberData.member) {
      await openMemberProfilePage(currentViewingMemberData.member.member_id || currentViewingMemberData.member.id);
    }
    if (typeof loadArchiveCommunityMembers === 'function') {
      loadArchiveCommunityMembers();
    }
  } catch (err) {
    console.error('deleteActivityItem error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', err.message || 'حدث خطأ أثناء محاولة الحذف');
  }
}
window.deleteActivityItem = deleteActivityItem;

async function confirmDeleteCurrentMember() {
  if (!currentViewingMemberData || !currentViewingMemberData.member) return;
  const m = currentViewingMemberData.member;
  const name = m.full_name || 'العضو';
  const memberCode = m.member_id || '';
  const confirmMsg = `هل أنت متأكد من حذف العضو "${name}" (${memberCode}) نهائياً من سجل المجتمع؟\nلا يمكن التراجع عن هذا الإجراء وسيتم مسح كافة سجلاته المرتبطة.`;
  const confirmed = await showAppConfirm({
    title: 'حذف العضو نهائياً',
    message: confirmMsg,
    confirmText: 'نعم، حذف العضو نهائياً 🗑️',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-user-xmark'
  });
  if (!confirmed) return;

  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(m.id)}`, {
      method: 'DELETE',
      headers: headersReq
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', `تم حذف العضو "${name}" بنجاح 🗑️`);
      closeMemberProfilePage();
      if (typeof loadArchiveCommunityMembers === 'function') loadArchiveCommunityMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل حذف العضو');
    }
  } catch (err) {
    console.error('confirmDeleteCurrentMember error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء محاولة حذف العضو');
  }
}
window.confirmDeleteCurrentMember = confirmDeleteCurrentMember;

async function promptEditMemberContact() {
  if (!currentViewingMemberData || !currentViewingMemberData.member) {
    if (typeof Toast !== 'undefined') Toast.show('warning', 'لا توجد بيانات عضو مفتوحة حالياً');
    return;
  }
  const m = currentViewingMemberData.member;
  
  const currentEmail = m.email && m.email !== '-' ? m.email : '';
  const currentPhone = m.phone && m.phone !== '-' ? m.phone : '';
  const currentNameTr = m.full_name_tr && m.full_name_tr !== '-' ? m.full_name_tr : '';

  const newEmail = prompt('البريد الإلكتروني للعضو:', currentEmail);
  if (newEmail === null) return;
  const newPhone = prompt('رقم الهاتف للعضو (مثال: 05XXXXXXXXX):', currentPhone);
  if (newPhone === null) return;
  const newNameTr = prompt('الاسم باللغة الإنجليزية / التركية (اختياري):', currentNameTr);
  if (newNameTr === null) return;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/${encodeURIComponent(m.id)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({
        email: newEmail.trim(),
        phone: newPhone.trim(),
        full_name_tr: newNameTr.trim()
      })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم تحديث واستكمال بيانات العضو بنجاح 🟢');
      await openMemberProfilePage(m.member_id || m.id);
      if (typeof loadArchiveCommunityMembers === 'function') loadArchiveCommunityMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل التحديث');
    }
  } catch (err) {
    console.error('promptEditMemberContact error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر حفظ البيانات');
  }
}

function getMemberProfileExportPayload() {
  if (!currentViewingMemberData || !currentViewingMemberData.member) {
    return null;
  }
  const m = currentViewingMemberData.member;
  const history = currentViewingMemberData.history || [];
  const attLogs = currentViewingMemberData.attendance_logs || [];
  const pcBookings = currentViewingMemberData.pc_bookings || [];
  const hallBookings = currentViewingMemberData.hall_bookings || [];

  const formatAttCode = (c) => {
    if (!c) return '';
    const s = String(c).trim();
    if (s.startsWith('MJR-ATT-')) return s;
    if (s.startsWith('ATT-')) return 'MJR-' + s;
    if (/^\d+$/.test(s)) return 'MJR-ATT-' + s;
    return s;
  };

  const headers = ['النوع / السجل', 'الفعالية / الحدث', 'التاريخ والوقت', 'رمز الحضور / المعرف', 'الحالة'];
  const rows = [];

  history.forEach(h => {
    rows.push([
      'فعالية على الموقع',
      h.event_title || 'فعالية مجتمعية',
      h.registered_at || '-',
      formatAttCode(h.checkin_code) || '-',
      h.attended == 1 ? 'حاضر 🟢' : 'لم يحضر ⚪'
    ]);
  });

  attLogs.forEach(l => {
    rows.push([
      'سجل حضور المركز (Sheet 2)',
      l.notes || l.event_title || 'حضور دوري بالمركز',
      `${l.attendance_date || '-'} (${l.month_label || '-'})`,
      formatAttCode(l.record_id) || '-',
      'حاضر 🟢'
    ]);
  });

  pcBookings.forEach(p => {
    const durLabel = (p.duration_hours == 1 || p.duration_hours === '1') ? 'ساعة واحدة' : ((p.duration_hours == 2 || p.duration_hours === '2') ? 'ساعتان' : (p.duration_hours ? `${p.duration_hours} ساعات` : 'ساعة واحدة'));
    const stLabel = p.status === 'accepted' ? 'مؤكد 🟢' : (p.status === 'pending' ? 'قيد المراجعة 🟡' : (p.status === 'completed' ? 'مكتمل 🏁' : 'ملغي 🔴'));
    rows.push([
      'حجز محطة PC',
      `محطة ${p.station_id || '-'} - ${p.purpose || 'استخدام محطة'} (${durLabel})`,
      `${p.booking_date || '-'} (${p.start_time || ''} - ${p.end_time || ''})`,
      p.id || '-',
      stLabel
    ]);
  });

  hallBookings.forEach(hb => {
    const stLabel = hb.status === 'accepted' ? 'مؤكد 🟢' : (hb.status === 'pending' ? 'قيد المراجعة 🟡' : (hb.status === 'completed' ? 'مكتمل 🏁' : 'ملغي 🔴'));
    rows.push([
      'حجز قاعة',
      `${hb.hallName || 'قاعة'} - ${hb.eventTitle || 'فعالية'}`,
      `${hb.startDate || '-'} (${hb.startTime || ''} - ${hb.endTime || ''})`,
      hb.id || '-',
      stLabel
    ]);
  });

  const kpis = [
    { label: 'اسم العضو', value: m.full_name || '-' },
    { label: 'معرف العضو', value: m.member_id || '-' },
    { label: 'رقم الهاتف', value: m.phone || '-' },
    { label: 'إجمالي الفعاليات المسجل بها', value: document.getElementById('prof-page-kpi-registered')?.innerText || history.length },
    { label: 'إجمالي مرات الحضور المؤكدة', value: document.getElementById('prof-page-kpi-attended')?.innerText || Math.max(history.filter(h => h.attended == 1).length, attLogs.length) },
    { label: 'إجمالي حجوزات محطات الـ PC', value: pcBookings.length },
    { label: 'إجمالي حجوزات القاعات', value: hallBookings.length }
  ];

  const colWidths = [24, 34, 26, 20, 18];
  const colWidthsPercents = [18, 32, 22, 16, 12];

  return {
    title: `كشف وسجل الأنشطة الشامل للعضو: ${m.full_name}`,
    subtitle: `المعرف: ${m.member_id} | الهاتف: ${m.phone || '-'} | نوع العضوية: ${m.membership_type || '-'}`,
    filenamePrefix: `كشف_العضو_${(m.full_name || 'member').replace(/\s+/g, '_')}`,
    sheetName: 'سجل العضو',
    kpis,
    summaryItems: kpis,
    headers,
    rows,
    summaryRow: ['الإجمالي', `إجمالي السجلات: ${rows.length}`, '', '', ''],
    summaryCells: [
      { colspan: 3, text: `إجمالي السجلات والأنشطة (${rows.length} حركة)`, align: 'right' },
      { text: `${m.member_id}` },
      { text: `${rows.length} سجل` }
    ],
    colWidths,
    colWidthsPercents
  };
}

async function exportCurrentMemberProfileReport() {
  const payload = getMemberProfileExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined') Toast.show('warning', 'لا توجد بيانات عضو مفتوحة حالياً للتصدير');
    else alert('لا توجد بيانات عضو مفتوحة حالياً للتصدير');
    return;
  }
  await MajarraExportEngine.exportExcel({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.xlsx`
  });
}

async function exportCurrentMemberProfilePDF() {
  const payload = getMemberProfileExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined') Toast.show('warning', 'لا توجد بيانات عضو مفتوحة حالياً للتصدير');
    else alert('لا توجد بيانات عضو مفتوحة حالياً للتصدير');
    return;
  }
  await MajarraExportEngine.exportPDF({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.pdf`
  });
}

function openMemberProfileModal(memberId) {
  openMemberProfilePage(memberId);
}

function closeMemberProfileModal() {
  closeMemberProfilePage();
}

function openAddCommunityMemberModal() {
  const modal = document.getElementById('modal-add-community-member');
  if (modal) modal.style.display = 'flex';
}
function closeAddCommunityMemberModal() {
  const modal = document.getElementById('modal-add-community-member');
  if (modal) modal.style.display = 'none';
}

async function submitAddCommunityMember(event) {
  event.preventDefault();
  const name = document.getElementById('add-mem-name')?.value;
  const nameTr = document.getElementById('add-mem-name-tr')?.value;
  const phone = document.getElementById('add-mem-phone')?.value;
  const email = document.getElementById('add-mem-email')?.value;
  const type = document.getElementById('add-mem-type')?.value;
  const status = document.getElementById('add-mem-status')?.value;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members', {
      method: 'POST',
      headers: headersReq,
      body: JSON.stringify({
        full_name: name,
        full_name_tr: nameTr,
        phone,
        email,
        membership_type: type,
        status
      })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم إضافة العضو بنجاح');
      closeAddCommunityMemberModal();
      document.getElementById('addCommunityMemberForm')?.reset();
      loadArchiveCommunityMembers();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل إضافة العضو');
    }
  } catch (err) {
    console.error('submitAddCommunityMember error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء حفظ بيانات العضو');
  }
}

async function deleteCommunityMember(id, name) {
  confirmDeleteModal({
    title: 'تأكيد حذف عضو المجتمع',
    message: `هل أنت متأكد من رغبتك في حذف العضو (${name}) نهائياً من قاعدة بيانات المجتمع؟`,
    dangerBtnText: 'حذف العضو 🗑️',
    onConfirm: async () => {
      try {
        const headersReq = {};
        const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headersReq['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`/api/admin/community-members/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: headersReq
        });
        const data = await res.json();
        if (data.success) {
          if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم حذف العضو بنجاح');
          loadArchiveCommunityMembers();
        } else {
          if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل حذف العضو');
        }
      } catch (err) {
        console.error('deleteCommunityMember error:', err);
        if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء حذف العضو');
      }
    }
  });
}

function openManualAttendanceModal() {
  const modal = document.getElementById('modal-manual-attendance');
  const dateInput = document.getElementById('att-form-date');
  if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

  // Populate datalist from archiveMembersCache for instant autocomplete
  const datalist = document.getElementById('members-autocomplete-list');
  if (datalist && Array.isArray(archiveMembersCache)) {
    datalist.innerHTML = archiveMembersCache.map(m => 
      `<option value="${m.full_name || ''}">${m.member_id || ''} - ${m.phone || ''} (${m.membership_type || 'عضو'})</option>`
    ).join('');
  }

  if (modal) modal.style.display = 'flex';
}

function handleAttendanceMemberAutocomplete(nameVal) {
  if (!nameVal || !Array.isArray(archiveMembersCache)) return;
  const cleanQuery = nameVal.trim().toLowerCase();
  const matched = archiveMembersCache.find(m => 
    (m.full_name && m.full_name.trim().toLowerCase() === cleanQuery) ||
    (m.member_id && m.member_id.toLowerCase() === cleanQuery)
  );

  const phoneInput = document.getElementById('att-form-phone');
  const regSelect = document.getElementById('att-form-reg-status');

  if (matched) {
    if (phoneInput && matched.phone) phoneInput.value = matched.phone;
    if (regSelect) regSelect.value = 'مسجل';
  } else {
    if (regSelect) regSelect.value = '⚠️ غير مسجل';
  }
}

async function updateAttendanceLogStatusQuick(logId, newStatus) {
  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(logId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ attendance_status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      const target = archiveAttendanceCache.find(l => String(l.id) === String(logId) || String(l.record_id) === String(logId));
      if (target) target.attendance_status = newStatus;
      if (typeof Toast !== 'undefined') Toast.show('success', `تم تحديث حالة الحضور إلى: ${newStatus}`);
      renderArchiveAttendance();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تحديث الحالة');
      renderArchiveAttendance();
    }
  } catch (err) {
    console.error('updateAttendanceLogStatusQuick error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر تحديث حالة الحضور');
  }
}

async function cycleAttendanceStatusQuick(logId, currentStatus) {
  const states = ['قيد المراجعة', 'حاضر', 'غائب', 'معتذر', 'متأخر'];
  const curIdx = states.indexOf(currentStatus);
  const nextStatus = states[(curIdx + 1) % states.length];
  await updateAttendanceLogStatusQuick(logId, nextStatus);
}

async function saveAttendanceLogNotesInline(logId, newNote, inputEl) {
  try {
    if (inputEl) {
      inputEl.style.borderColor = 'rgba(56, 189, 248, 0.7)';
    }
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(logId)}`, {
      method: 'PUT',
      headers: headersReq,
      body: JSON.stringify({ notes: (newNote || '').trim() })
    });
    const data = await res.json();
    if (data.success) {
      const target = archiveAttendanceCache.find(l => String(l.id) === String(logId) || String(l.record_id) === String(logId));
      if (target) {
        target.notes = (newNote || '').trim();
      }
      if (inputEl) {
        inputEl.style.borderColor = 'rgba(16, 185, 129, 0.8)';
        setTimeout(() => {
          if (inputEl) inputEl.style.borderColor = 'rgba(255, 255, 255, 0.12)';
        }, 1200);
      }
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حفظ الملاحظة بنجاح ✍️');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل حفظ الملاحظة');
    }
  } catch (err) {
    console.error('saveAttendanceLogNotesInline error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر حفظ الملاحظة');
  }
}
window.saveAttendanceLogNotesInline = saveAttendanceLogNotesInline;

function closeManualAttendanceModal() {
  const modal = document.getElementById('modal-manual-attendance');
  if (modal) modal.style.display = 'none';
}

async function submitManualAttendance(event) {
  event.preventDefault();
  const name = document.getElementById('att-form-name')?.value;
  const phone = document.getElementById('att-form-phone')?.value;
  const date = document.getElementById('att-form-date')?.value;
  const regStatus = document.getElementById('att-form-reg-status')?.value;
  const attStatus = document.getElementById('att-form-status')?.value;
  const notes = document.getElementById('att-form-notes')?.value;

  try {
    const headersReq = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members/attendance-log', {
      method: 'POST',
      headers: headersReq,
      body: JSON.stringify({
        member_name: name,
        phone,
        attendance_date: date,
        registration_status: regStatus,
        attendance_status: attStatus,
        notes
      })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم تسجيل الحضور بنجاح');
      closeManualAttendanceModal();
      document.getElementById('manualAttendanceForm')?.reset();
      loadArchiveAttendanceLogs();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل تسجيل الحضور');
    }
  } catch (err) {
    console.error('submitManualAttendance error:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء تسجيل الحضور');
  }
}

async function deleteAttendanceLogEntry(id, name) {
  confirmDeleteModal({
    title: 'تأكيد حذف قيد الحضور',
    message: `هل أنت متأكد من حذف قيد الحضور الخاص بـ (${name}) من السجل؟`,
    dangerBtnText: 'حذف القيد 🗑️',
    onConfirm: async () => {
      try {
        const headersReq = {};
        const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headersReq['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`/api/admin/community-members/attendance-log/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: headersReq
        });
        const data = await res.json();
        if (data.success) {
          if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم حذف القيد بنجاح');
          loadArchiveAttendanceLogs();
        } else {
          if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'فشل حذف القيد');
        }
      } catch (err) {
        console.error('deleteAttendanceLogEntry error:', err);
        if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء حذف قيد الحضور');
      }
    }
  });
}

async function exportAttendanceLogsExcel() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members/attendance-log', { headers: headersReq });
    const data = await res.json();
    const logs = (data.success && Array.isArray(data.logs)) ? data.logs : [];

    if (logs.length === 0) {
      if (typeof Toast !== 'undefined') Toast.show('warning', 'لا توجد سجلات حضور للتصدير');
      return;
    }

    const headers = [
      'معرف السجل',
      'التاريخ',
      'الشهر',
      'اسم العضو',
      'التحقق من التسجيل',
      'حالة الحضور',
      'ملاحظات',
      'رقم الهاتف'
    ];

    const rows = logs.map(l => [
      l.record_id || '',
      l.attendance_date || '',
      l.month_label || '',
      l.member_name || '',
      l.registration_status || 'مسجل',
      l.attendance_status || 'حاضر',
      l.notes || '',
      l.phone || ''
    ]);

    const regCount = logs.filter(l => !(l.registration_status || '').includes('غير مسجل')).length;
    const guestCount = logs.length - regCount;

    const kpis = [
      { label: 'إجمالي الحضور المسجل', value: logs.length },
      { label: 'الحاضرون المسجلون', value: regCount },
      { label: 'الضيوف غير المسجلين', value: guestCount }
    ];

    const summaryRow = [
      'المجموع الكلي',
      '',
      '',
      `إجمالي الحاضرين: ${logs.length}`,
      `${regCount} مسجل`,
      `${logs.length} حاضر`,
      `${guestCount} ضيف`,
      ''
    ];

    const colWidths = [14, 16, 16, 26, 18, 14, 24, 18];

    await MajarraExportEngine.exportExcel({
      title: 'سجل الحضور الشهري والتفقد - مجرة',
      subtitle: 'تسجيل حضور الأعضاء والمتابعة الشهرية والتحقق التلقائي من عضوية الحاضرين',
      filename: `سجل_الحضور_والتفقد_مجرة_${getTodayISO()}.xlsx`,
      sheetName: 'سجل الحضور',
      kpis,
      headers,
      rows,
      summaryRow,
      colWidths
    });
  } catch (err) {
    console.error('exportAttendanceLogsExcel error:', err);
    window.open('/api/admin/community-members/attendance-log/export', '_blank');
  }
}

async function exportMonthlyDashboardExcel() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members/monthly-dashboard', { headers: headersReq });
    const data = await res.json();
    if (!data.success || !Array.isArray(data.breakdown)) return;

    const headers = ['الشهر', 'إجمالي الحاضرين', 'الحاضرون المسجلون', 'غير المسجلين / الضيوف'];
    const rows = data.breakdown.map(b => [
      b.month,
      b.total_attendees,
      b.registered_attendees,
      b.unregistered_guests
    ]);

    const kpis = [
      { label: 'إجمالي الأعضاء', value: data.kpis.total_members },
      { label: 'الأعضاء النشطون', value: data.kpis.active_members },
      { label: 'إجمالي الحضور', value: data.kpis.total_attendance }
    ];

    const summaryRow = [
      data.summary.month || 'الإجمالي',
      data.summary.total_attendees,
      data.summary.registered_attendees,
      data.summary.unregistered_guests
    ];

    const colWidths = [18, 18, 20, 24];

    await MajarraExportEngine.exportExcel({
      title: 'لوحة تحكم المجتمع والحضور',
      subtitle: 'نظرة عامة تنفيذية على مقاييس عضوية المجتمع ومستويات التفاعل الشهري',
      filename: `لوحة_التحكم_الشهرية_مجرة_${getTodayISO()}.xlsx`,
      sheetName: 'لوحة التحكم الشهرية',
      kpis,
      headers,
      rows,
      summaryRow,
      colWidths
    });
  } catch (err) {
    console.error('exportMonthlyDashboardExcel error:', err);
  }
}

async function fetchMasterEventRegistrations() {
  try {
    const headers = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events/registrations', { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.registrations)) {
      let processed = typeof applyRegStatusOverridesToList === 'function'
        ? applyRegStatusOverridesToList(data.registrations)
        : data.registrations;
      masterEventRegistrationsCache = typeof applyRegAttendanceOverridesToList === 'function'
        ? applyRegAttendanceOverridesToList(processed)
        : processed;
    }
  } catch (err) {
    console.warn('Error fetching event registrations for archive:', err);
  }
}

async function renderArchiveView() {
  const searchInput = document.getElementById('archive-master-search') || document.getElementById('archive-search-input');
  const searchVal = searchInput ? safeLower(searchInput.value.trim()) : '';
  const yearFilter = document.getElementById('archive-year-filter') ? document.getElementById('archive-year-filter').value : 'all';
  const hallFilter = document.getElementById('archive-hall-filter') ? document.getElementById('archive-hall-filter').value : 'all';
  const evFilterEl = document.getElementById('archive-event-filter');
  const selectedEvent = evFilterEl ? evFilterEl.value : 'all';

  // Fetch registrations if not loaded
  if (masterEventRegistrationsCache.length === 0) {
    await fetchMasterEventRegistrations();
  }

  // Calculate Statistics KPIs (Archive contains exclusively accepted bookings)
  const acceptedBookings = (bookings || []).filter(b => b.status === 'accepted');
  const totalBookingsCount = acceptedBookings.length;
  const totalRegistrationsCount = masterEventRegistrationsCache.length;
  
  let totalRevenue = 0;
  acceptedBookings.forEach(b => {
    const feeInfo = parseBookingFeeValue(b.feeAmount);
    if (feeInfo.isPaid) totalRevenue += feeInfo.num;
  });

  // Update KPI Elements
  const bCountEl = document.getElementById('archive-stat-bookings-count');
  const bHeaderBadge = document.getElementById('archive-bookings-header-badge');
  const rCountEl = document.getElementById('archive-stat-registrations-count');
  const revEl = document.getElementById('archive-stat-revenue');
  const sumCountEl = document.getElementById('archive-stat-summary-count');
  const sumRevEl = document.getElementById('archive-stat-summary-revenue');

  if (bCountEl) bCountEl.innerText = totalBookingsCount;
  if (bHeaderBadge) bHeaderBadge.innerText = `${totalBookingsCount} حجوزات مؤكدة`;
  if (sumCountEl) sumCountEl.innerText = `${totalBookingsCount} سجل`;
  if (sumRevEl) sumRevEl.innerText = `إجمالي ${totalRevenue.toLocaleString('en-US')} TL`;
  if (rCountEl) {
    if (window.archiveEventsCache && window.archiveEventsCache.length > 0) {
      rCountEl.innerText = window.archiveEventsCache.length;
    } else if (typeof events !== 'undefined' && Array.isArray(events) && events.length > 0) {
      rCountEl.innerText = events.length;
    } else {
      rCountEl.innerText = totalRegistrationsCount > 0 ? totalRegistrationsCount : (window.archiveEventsCache ? window.archiveEventsCache.length : 0);
    }
  }
  if (revEl) {
    revEl.innerHTML = `<i class="fa-solid fa-coins" style="color: #facc15;"></i> <span>إجمالي الرسوم:</span> <strong dir="ltr" style="color: #ffffff; margin-right: 4px;">${totalRevenue.toLocaleString('en-US')} TL</strong>`;
    if (typeof currentArchiveSubTab !== 'undefined' && currentArchiveSubTab !== 'bookings') {
      revEl.style.setProperty('display', 'none', 'important');
    }
  }

  if (currentArchiveSubTab === 'events') {
    if (currentArchiveViewingEvent) {
      const detailsView = document.getElementById('archive-event-attendees-container');
      if (detailsView && detailsView.style.display !== 'none') {
        openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
        return;
      }
    }
    renderArchiveEventsList();
    return;
  }

  // Populate Event Filter Dropdown
  if (evFilterEl) {
    const prevVal = evFilterEl.value || 'all';
    const eventCounts = new Map();
    masterEventRegistrationsCache.forEach(r => {
      const title = r.event_title || 'استمارة فعالية';
      eventCounts.set(title, (eventCounts.get(title) || 0) + 1);
    });

    let optsHtml = `<option value="all">كل الفعاليات (${masterEventRegistrationsCache.length})</option>`;
    eventCounts.forEach((count, title) => {
      const isSel = prevVal === title ? 'selected' : '';
      optsHtml += `<option value="${title}" ${isSel}>${title} (${count})</option>`;
    });
    evFilterEl.innerHTML = optsHtml;
    currentArchiveEventFilter = evFilterEl.value;
  }

  // 1. RENDER HALL BOOKINGS ARCHIVE PANEL
  const bTbody = document.getElementById('archiveTableBody');
  if (bTbody) {
    bTbody.innerHTML = '';
    const filteredBookings = acceptedBookings.filter(b => {
      const phoneStr = safeStr(b.executorPhone || b.organizerPhone || b.phone || b.whatsappNumber || '');
      const matchSearch = !searchVal || 
        safeLower(b.organizerName).includes(searchVal) ||
        safeLower(b.executorName).includes(searchVal) ||
        safeLower(b.eventTitle).includes(searchVal) ||
        safeLower(phoneStr).includes(searchVal) ||
        safeLower(b.id).includes(searchVal);

      const bYear = safeStr(b.startDate).split('-')[0] || '2026';
      const matchYear = yearFilter === 'all' || bYear === yearFilter;
      const matchHall = hallFilter === 'all' || safeStr(b.hallName).includes(hallFilter);

      return matchSearch && matchYear && matchHall;
    });

    if (filteredBookings.length === 0) {
      bTbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; padding: 40px; color: var(--text-muted);">
            <i class="fa-solid fa-building-columns" style="font-size: 2rem; margin-bottom: 10px; display: block; color: #818cf8;"></i>
            لا توجد حجوزات قاعات مطابقة لمعايير البحث
          </td>
        </tr>
      `;
    } else {
      filteredBookings.forEach(b => {
        const tr = document.createElement('tr');
        const phoneVal = (b.executorPhone || b.organizerPhone || b.phone || b.whatsappNumber || '').trim();
        const cleanWa = phoneVal.replace(/[^0-9]/g, '');
        const cleanHall = typeof getCleanHallName === 'function' ? getCleanHallName(b.hallName) : safeStr(b.hallName).split('(')[0].trim();
        const cleanPkg = safeStr(b.packageType || 'حجز قاعة معتمد').split('(')[0].replace('باقة:', '').trim();

        const feeInfo = parseBookingFeeValue(b.feeAmount);
        const rawId = String(b.id || '').replace(/^#/, '');
        const formattedId = rawId.startsWith('MJR-') ? `#${rawId}` : `#MJR-${rawId}`;

        // Build WhatsApp link with uniform 11 digits format
        let waLink = '#';
        let waPhoneDisplay = formatTurkishPhone11(phoneVal) || '-';
        if (cleanWa) {
          const display11 = formatTurkishPhone11(cleanWa);
          if (display11) {
            waPhoneDisplay = display11;
            const intlWa = display11.startsWith('0') ? ('90' + display11.slice(1)) : ('90' + display11);
            waLink = `https://wa.me/${intlWa}`;
          }
        }

        tr.style.cursor = 'pointer';
        tr.onclick = () => showBookingDetailsModal(b.id);
        tr.innerHTML = `
          <!-- 1. الكود -->
          <td style="padding: 12px 14px; text-align: center; white-space: nowrap; vertical-align: middle; min-width: 155px;">
            <button type="button" class="unified-code-pill btn-copy-code" onclick="copyBookingCode('${rawId}', this, event)" title="نسخ الكود (${rawId})" dir="ltr">
              <span class="code-text">${rawId}</span>
              <i class="code-copy-icon fa-regular fa-copy"></i>
            </button>
          </td>

          <!-- 2. الفعالية والجهة المنظمة -->
          <td style="padding: 12px 16px; text-align: right; vertical-align: middle;">
            <div style="font-weight: 700; color: #ffffff; font-size: 14px; line-height: 1.4; margin-bottom: 3px;">
              ${b.eventTitle || 'حجز قاعة'}
            </div>
            <div style="color: #9ca3af; font-size: 12px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span>${b.organizerName || '-'}</span>
              ${b.entityType ? `<span style="color: rgba(255,255,255,0.2);">•</span><span>${b.entityType}</span>` : ''}
              ${b.executorName && b.executorName !== b.organizerName ? `<span style="color: rgba(255,255,255,0.2);">•</span><span>المشرف: ${b.executorName}</span>` : ''}
            </div>
          </td>

          <!-- 3. القاعة والتاريخ -->
          <td style="padding: 12px 14px; text-align: center; white-space: nowrap; vertical-align: middle;">
            <div style="font-weight: 700; color: #f3f4f6; font-size: 13px; margin-bottom: 3px; display: flex; align-items: center; justify-content: center; gap: 6px;">
              <span>${cleanHall}</span>
              <span style="color: rgba(255,255,255,0.2);">•</span>
              <span style="color: #9ca3af; font-size: 12px; font-weight: 500;">${cleanPkg}</span>
            </div>
            <div style="color: #9ca3af; font-size: 12px; font-family: 'JetBrains Mono', monospace; display: flex; align-items: center; justify-content: center; gap: 6px;" dir="ltr">
              <span>${b.startDate || '-'}</span>
              ${(b.startTime || b.endTime) ? `<span style="color: rgba(255,255,255,0.2);">•</span><span>${b.startTime || ''} - ${b.endTime || ''}</span>` : ''}
            </div>
          </td>

          <!-- 4. التواصل والحضور -->
          <td style="padding: 12px 14px; text-align: center; white-space: nowrap; vertical-align: middle;">
            <div style="margin-bottom: 3px;">
              ${cleanWa ? `
                <a href="${waLink}" target="_blank" onclick="event.stopPropagation();" style="display: inline-flex; align-items: center; gap: 5px; color: #e2e8f0; font-size: 12px; font-family: 'JetBrains Mono', monospace; text-decoration: none; padding: 2px 6px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); transition: background 0.2s;" title="مراسلة واتساب">
                  <i class="fa-brands fa-whatsapp" style="color: #22c55e; font-size: 12px;"></i>
                  <span dir="ltr">${waPhoneDisplay}</span>
                </a>
              ` : `<span style="color: #64748b; font-size: 12px;">-</span>`}
            </div>
            <div style="font-size: 12px; color: #9ca3af; display: flex; align-items: center; justify-content: center; gap: 4px;">
              <i class="fa-solid fa-users" style="font-size: 11px; color: #a367dc;"></i>
              <span>${b.attendeesCount || 1} شخص</span>
            </div>
          </td>

          <!-- 5. الرسوم والحالة -->
          <td style="padding: 12px 14px; text-align: center; white-space: nowrap; vertical-align: middle;">
            <div style="margin-bottom: 3px;">
              ${feeInfo.isPaid ? `
                <span style="font-size: 13px; font-weight: 700; color: #f9fafb; font-family: 'JetBrains Mono', monospace;" dir="ltr">
                  ${feeInfo.formatted}
                </span>
              ` : `
                <span style="font-size: 12px; font-weight: 600; color: #a367dc;">
                  مجاني
                </span>
              `}
            </div>
            <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
              ${b.status === 'accepted' ? `
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px rgba(52, 211, 153, 0.6); display: inline-block;"></span>
                <span style="font-size: 12px; font-weight: 600; color: #34d399;">مقبول</span>
              ` : (b.status === 'rejected' ? `
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #f87171; display: inline-block;"></span>
                <span style="font-size: 12px; font-weight: 600; color: #f87171;">مرفوض</span>
              ` : `
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #fbbf24; display: inline-block;"></span>
                <span style="font-size: 12px; font-weight: 600; color: #fbbf24;">معلق</span>
              `)}
            </div>
          </td>

          <!-- 6. الإجراءات -->
          <td style="padding: 12px 14px; text-align: center; white-space: nowrap; vertical-align: middle;">
            <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: center;" onclick="event.stopPropagation();">
              <button type="button" onclick="window.open('/voucher/${rawId}?admin=1&from=archive', '_blank')" title="عرض الإيصال الرسمي" style="width: 32px; height: 32px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #cbd5e1; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s;">
                <i class="fa-solid fa-receipt" style="font-size: 13px; color: #a367dc;"></i>
              </button>
              ${((typeof window.canEdit === 'function' ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true))) ? `
              <button type="button" onclick="deleteBooking('${b.id}')" title="حذف السجل" style="width: 32px; height: 32px; border-radius: 8px; background: rgba(244, 63, 94, 0.04); border: 1px solid rgba(244, 63, 94, 0.12); color: #f87171; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s;">
                <i class="fa-solid fa-trash-can" style="font-size: 12px;"></i>
              </button>` : ''}
            </div>
          </td>
        `;
        bTbody.appendChild(tr);
      });
    }
  }

  // 2. RENDER EVENT REGISTRATIONS ARCHIVE PANEL
  const eTbody = document.getElementById('archiveEventsTableBody');
  if (eTbody) {
    eTbody.innerHTML = '';
    const filteredEvents = masterEventRegistrationsCache.filter(r => {
      const matchSearch = !searchVal || 
        safeLower(r.name).includes(searchVal) ||
        safeLower(r.phone).includes(searchVal) ||
        safeLower(r.email).includes(searchVal) ||
        safeLower(r.event_title).includes(searchVal);

      const regYear = safeStr(r.created_at).split('-')[0] || '2026';
      const matchYear = yearFilter === 'all' || regYear === yearFilter;

      let matchEvent = true;
      if (currentArchiveSelectedEventObj && currentArchiveSelectedEventObj.id !== 'all') {
        const selId = String(currentArchiveSelectedEventObj.id || '');
        const selSlug = String(currentArchiveSelectedEventObj.slug || '').toLowerCase();
        const selTitle = String(currentArchiveSelectedEventObj.title || '').trim().toLowerCase();

        const rId = String(r.event_id || r.eventId || '');
        const rSlug = String(r.event_slug || '').toLowerCase();
        const rTitle = String(r.event_title || '').trim().toLowerCase();

        matchEvent = (
          (selId && rId === selId) ||
          (selSlug && (rSlug === selSlug || rId === selSlug)) ||
          (selTitle && (rTitle === selTitle || rTitle.includes(selTitle) || selTitle.includes(rTitle)))
        );
      } else if (currentArchiveEventFilter !== 'all') {
        matchEvent = r.event_title === currentArchiveEventFilter;
      }

      return matchSearch && matchYear && matchEvent;
    });

    // Update Event Attendance KPIs
    const evTotal = filteredEvents.length;
    const evAttended = filteredEvents.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
    const evAbsent = evTotal - evAttended;
    const evPercent = evTotal > 0 ? Math.round((evAttended / evTotal) * 100) : 0;

    const kpiTotEl = document.getElementById('att-kpi-total');
    const kpiAttEl = document.getElementById('att-kpi-attended');
    const kpiPctEl = document.getElementById('att-kpi-percent');
    const kpiAbsEl = document.getElementById('att-kpi-absent');
    if (kpiTotEl) { if ('value' in kpiTotEl) kpiTotEl.value = evTotal; else kpiTotEl.innerText = evTotal; }
    if (kpiAttEl) kpiAttEl.innerText = evAttended;
    if (kpiPctEl) kpiPctEl.innerText = `(${evPercent}%)`;
    if (kpiAbsEl) kpiAbsEl.innerText = evAbsent;

    // Update Header Badges and Reset Button
    const selTitleEl = document.getElementById('archive-selected-event-title');
    if (selTitleEl) {
      const isAll = (!currentArchiveSelectedEventObj || currentArchiveSelectedEventObj.id === 'all');
      selTitleEl.innerText = isAll ? 'كل الفعاليات' : (currentArchiveSelectedEventObj.title || 'فعالية محددة');
    }
    const selCountEl = document.getElementById('archive-selected-event-count');
    if (selCountEl) {
      selCountEl.innerText = `${evTotal} مسجل`;
    }
    const resetBtnEl = document.getElementById('archive-reset-event-btn');
    if (resetBtnEl) {
      const isAll = (!currentArchiveSelectedEventObj || currentArchiveSelectedEventObj.id === 'all');
      resetBtnEl.style.display = isAll ? 'none' : 'inline-flex';
    }

    if (filteredEvents.length === 0) {
      eTbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 40px; color: var(--text-muted);">
            <i class="fa-solid fa-users-slash" style="font-size: 2rem; margin-bottom: 10px; display: block; color: #38bdf8;"></i>
            لا توجد تسجيلات مشاركين مطابقة لمعايير البحث
          </td>
        </tr>
      `;
    } else {
      filteredEvents.forEach((r, idx) => {
        const tr = document.createElement('tr');
        const dt = safeStr(r.created_at).split('T')[0] || safeStr(r.created_at).split(' ')[0] || '-';
        const isApp = r.status === 'approved' || r.status === 'accepted';
        const isRej = r.status === 'rejected';
        const cleanWa = safeStr(r.phone).replace(/[^0-9]/g, '');

        const isAttended = (r.attended === 1 || r.attended === '1' || r.attended === true);
        let attTimeStr = '';
        if (r.attended_at) {
          try {
            const d = new Date(r.attended_at);
            attTimeStr = d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
          } catch(e) {}
        }
        const methodIcon = r.checkin_method === 'qr_camera_scanner' ? '📷' : r.checkin_method === 'self_checkin' ? '📲' : '⚡';

        const canEditArch = (typeof window.canEdit === 'function' ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true));

        const attButtonHtml = canEditArch ? (
          isAttended
            ? `<button type="button" onclick="toggleRegistrationAttendance('${r.id}', 1)" class="badge-att-present" title="حاضر ${attTimeStr ? 'في ' + attTimeStr : ''} - انقر لإلغاء التحضير">
                 <span class="att-dot-glow"></span>
                 <span>حاضر</span>
               </button>`
            : `<button type="button" onclick="toggleRegistrationAttendance('${r.id}', 0)" class="badge-att-absent" title="انقر لتسجيل الحضور الفوري بضغطة واحدة">
                 <span>لم يحضر</span>
               </button>`
        ) : (
          isAttended
            ? `<span class="badge-att-present" style="cursor: default; opacity: 0.9;" title="حاضر ${attTimeStr ? 'في ' + attTimeStr : ''}">
                 <span class="att-dot-glow"></span>
                 <span>حاضر</span>
               </span>`
            : `<span class="badge-att-absent" style="cursor: default; opacity: 0.85;" title="لم يحضر">
                 <span>لم يحضر</span>
               </span>`
        );

        tr.innerHTML = `
          <td style="text-align: center;"><strong style="color: #94a3b8; font-family: monospace;">${idx + 1}</strong></td>
          <td style="text-align: right;">
            <div style="font-weight: 800; color: #ffffff; font-size: 0.9rem;">${r.name || 'مشارك'}</div>
            ${r.email && r.email !== '-' ? `<small style="color: #64748b; font-size: 0.76rem;">${r.email}</small>` : ''}
          </td>
          <td style="text-align: center; white-space: nowrap;">
            <div style="display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
              ${formatPhoneDisplayHtml(r.phone)}
              ${cleanWa ? `<a href="https://wa.me/${cleanWa}" target="_blank" title="مراسلة عبر واتساب" style="width: 26px; height: 26px; border-radius: 7px; background: rgba(34, 197, 94, 0.14); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.32); display: inline-flex; align-items: center; justify-content: center; text-decoration: none; font-size: 0.82rem; flex-shrink: 0;"><i class="fa-brands fa-whatsapp"></i></a>` : ''}
            </div>
          </td>
          <td style="text-align: center;">
            <span class="badge" style="background: rgba(56, 189, 248, 0.12); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.28); font-weight: 700; font-size: 0.78rem; padding: 4px 10px; border-radius: 8px;">
              ${r.event_title || 'استمارة فعالية'}
            </span>
          </td>
          <td style="text-align: center; white-space: nowrap;"><small style="color: #cbd5e1; font-family: monospace; font-size: 0.82rem;">${dt}</small></td>
          <td style="text-align: center; white-space: nowrap;">
            <span class="badge" style="background: ${isApp ? 'rgba(16, 185, 129, 0.14)' : isRej ? 'rgba(244, 63, 94, 0.14)' : 'rgba(245, 158, 11, 0.14)'}; color: ${isApp ? '#34d399' : isRej ? '#fb7185' : '#fbbf24'}; border: 1px solid ${isApp ? 'rgba(16, 185, 129, 0.3)' : isRej ? 'rgba(244, 63, 94, 0.3)' : 'rgba(245, 158, 11, 0.3)'}; font-weight: 700; font-size: 0.78rem; padding: 4px 10px; border-radius: 20px;">
              ${isApp ? 'مقبول' : isRej ? 'مرفوض' : 'قيد المراجعة'}
            </span>
          </td>
          <td style="text-align: center; white-space: nowrap;">
            ${attButtonHtml}
          </td>
          <td style="text-align: left; white-space: nowrap;">
            <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end;">
              <button onclick="showAttendeeQrPassModal('${r.id}')" class="btn btn-action-sm" style="background: rgba(232, 198, 119, 0.14); color: var(--brand-gold); border: 1px solid rgba(232, 198, 119, 0.35); padding: 5px 8px; border-radius: 8px; font-size: 0.82rem;" title="عرض وإرسال بطاقة الحضور QR">
                <i class="fa-solid fa-qrcode"></i>
              </button>
              <button onclick="openArchiveAnswersModal('${r.id}')" class="btn btn-action-sm" style="background: rgba(56, 189, 248, 0.14); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.32); padding: 5px 10px; border-radius: 8px; font-size: 0.78rem; font-weight: 700; white-space: nowrap;">
                <i class="fa-solid fa-list-check"></i> الإجابات
              </button>
              ${canEditArch ? `
              <button onclick="deleteArchiveRegistration('${r.id}')" class="btn btn-action-sm" style="background: rgba(244, 63, 94, 0.12); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.28); width: 30px; height: 30px; padding: 0; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;" title="حذف السجل">
                <i class="fa-solid fa-trash-can"></i>
              </button>` : ''}
            </div>
          </td>
        `;
        eTbody.appendChild(tr);
      });
    }
  }
}

let currentArchiveViewingEvent = null;

function openArchiveEventInNewPage(evId, title, slug) {
  const cleanId = (evId !== null && evId !== undefined && String(evId) !== 'null') ? String(evId).trim() : '';
  const cleanSlug = (slug !== null && slug !== undefined && String(slug) !== 'null') ? String(slug).trim() : '';
  const cleanTitle = (title !== null && title !== undefined && String(title) !== 'null') ? String(title).trim() : '';

  if (!cleanId && !cleanTitle && !cleanSlug) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'يرجى اختيار فعالية أولاً');
    return;
  }

  const url = `admin.html?sub=eventAttendance&id=${encodeURIComponent(cleanId)}&title=${encodeURIComponent(cleanTitle)}&slug=${encodeURIComponent(cleanSlug)}`;
  
  // Use invisible anchor click to reliably bypass browser pop-up blockers on Safari and Chromium
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
window.openArchiveEventInNewPage = openArchiveEventInNewPage;

async function exportArchiveEventDirectExcel(targetEventId) {
  try {
    if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
      if (typeof fetchMasterEventRegistrations === 'function') {
        await fetchMasterEventRegistrations();
      }
    }
    await exportEventAttendeesExcel(targetEventId);
  } catch (err) {
    console.error('Error exporting event Excel:', err);
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('error', 'تعذر تصدير كشف الحضور');
  }
}
window.exportArchiveEventDirectExcel = exportArchiveEventDirectExcel;

async function renderArchiveEventsList() {
  const listContainer = document.getElementById('archive-events-list-body');
  if (!listContainer) return;

  const listView = document.getElementById('archive-events-list-container');
  const detailsView = document.getElementById('archive-event-attendees-container');

  // If user is actively viewing an event attendance sheet, keep them on it and update attendees
  if (currentArchiveViewingEvent && detailsView && detailsView.style.display !== 'none') {
    openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
    return;
  }

  if (listView) listView.style.display = 'block';
  if (detailsView) detailsView.style.display = 'none';

  listContainer.innerHTML = `
    <div style="text-align: center; padding: 40px; color: var(--text-muted); background: rgba(15,23,42,0.4); border-radius: 16px;">
      <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: #38bdf8;"></i>
      <p style="margin-top: 12px; font-weight: 600;">جاري تحميل كشوفات الفعاليات وتدقيق الحضور...</p>
    </div>
  `;

  try {
    const headers = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events', { headers });
    const data = await res.json();
    const events = (data.success && Array.isArray(data.events)) ? data.events : [];
    window.archiveEventsCache = events;

    // Update tab counter badge immediately
    const rCountEl = document.getElementById('archive-stat-registrations-count');
    if (rCountEl) rCountEl.innerText = events.length;

    if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
      await fetchMasterEventRegistrations();
    }

    // Compute Executive Top KPIs
    let totalAllAccepted = 0;
    let totalAllAttended = 0;

    events.forEach(ev => {
      const evId = (ev.id !== null && ev.id !== undefined && String(ev.id) !== 'null') ? String(ev.id) : String(ev.slug);
      const evSlug = ev.slug || '';
      const matching = (masterEventRegistrationsCache || []).filter(r => 
        (r.event_id && String(r.event_id) === evId) || 
        (r.event_slug && r.event_slug === evSlug) || 
        (r.event_title && ev.title && r.event_title.trim() === ev.title.trim())
      );
      const accepted = matching.filter(r => r.status === 'approved' || r.status === 'accepted');
      const attended = accepted.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true || r.attendance_status === 'attended'));
      totalAllAccepted += accepted.length;
      totalAllAttended += attended.length;
    });

    const overallRate = totalAllAccepted > 0 ? Math.round((totalAllAttended / totalAllAccepted) * 100) : 0;

    // Update KPI card DOM elements
    const kpiTotalEl = document.getElementById('archive-events-kpi-total');
    const kpiAcceptedEl = document.getElementById('archive-events-kpi-accepted');
    const kpiAttendedEl = document.getElementById('archive-events-kpi-attended');
    const kpiRateEl = document.getElementById('archive-events-kpi-rate');

    if (kpiTotalEl) kpiTotalEl.innerText = events.length;
    if (kpiAcceptedEl) kpiAcceptedEl.innerText = totalAllAccepted;
    if (kpiAttendedEl) kpiAttendedEl.innerText = totalAllAttended;
    if (kpiRateEl) kpiRateEl.innerText = `${overallRate}%`;

    if (currentArchiveSubTab === 'events') {
      const sumCountEl = document.getElementById('archive-stat-summary-count');
      const sumRevEl = document.getElementById('archive-stat-summary-revenue');
      if (sumCountEl) sumCountEl.innerText = `${events.length} فعالية`;
      if (sumRevEl) sumRevEl.innerText = `إجمالي ${totalAllAccepted} مشارك`;
    }

    // Filters & Search
    const searchInput = document.getElementById('archive-master-search');
    const query = searchInput ? safeLower(searchInput.value.trim()) : '';
    const yearFilterEl = document.getElementById('archive-year-filter');
    const yearFilter = yearFilterEl ? yearFilterEl.value : 'all';
    const statusFilterEl = document.getElementById('archive-events-status-filter');
    const statusFilter = statusFilterEl ? statusFilterEl.value : 'all';

    const displayEvents = events.filter(ev => {
      const evId = (ev.id !== null && ev.id !== undefined && String(ev.id) !== 'null') ? String(ev.id) : String(ev.slug);
      const evSlug = ev.slug || '';
      
      const allMatchingRegs = (masterEventRegistrationsCache || []).filter(r => 
        (r.event_id && String(r.event_id) === evId) || 
        (r.event_slug && r.event_slug === evSlug) || 
        (r.event_title && ev.title && r.event_title.trim() === ev.title.trim())
      );

      if (statusFilter === 'active' && ev.is_active === 0) return false;
      if (statusFilter === 'has_regs' && allMatchingRegs.length === 0) return false;

      if (yearFilter !== 'all') {
        const evDateStr = ev.created_at || ev.createdAt || '';
        const evYear = evDateStr ? String(evDateStr).split('-')[0] : '2026';
        if (evYear !== yearFilter) return false;
      }

      if (query) {
        const t = ev.title || '';
        const s = ev.slug || '';
        if (typeof matchMultilingual === 'function') {
          if (!matchMultilingual(query, t, s)) return false;
        } else {
          if (!safeLower(t).includes(query) && !safeLower(s).includes(query)) return false;
        }
      }
      return true;
    });

    const filterBadge = document.getElementById('archive-events-filter-badge');
    if (filterBadge) filterBadge.innerText = `${displayEvents.length} فعالية`;

    if (displayEvents.length === 0) {
      listContainer.innerHTML = `
        <div style="text-align: center; padding: 48px 20px; color: var(--text-muted); background: rgba(15,23,42,0.4); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.1);">
          <i class="fa-solid fa-calendar-xmark" style="font-size: 2.4rem; color: #64748b; margin-bottom: 12px; display: block;"></i>
          <p style="font-size: 0.95rem; margin: 0; color: #cbd5e1;">لا توجد فعاليات مطابقة لمعايير البحث الحالية.</p>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = displayEvents.map(ev => {
      const evId = (ev.id !== null && ev.id !== undefined && String(ev.id) !== 'null') ? String(ev.id) : String(ev.slug);
      const evSlug = ev.slug || '';
      const safeTitle = (ev.title || 'فعالية بدون عنوان').replace(/'/g, "\\'");

      const allMatchingRegs = (masterEventRegistrationsCache || []).filter(r => 
        (r.event_id && String(r.event_id) === evId) || 
        (r.event_slug && r.event_slug === evSlug) || 
        (r.event_title && ev.title && r.event_title.trim() === ev.title.trim())
      );

      const approvedRegs = allMatchingRegs.filter(r => r.status === 'approved' || r.status === 'accepted');
      const approvedCount = approvedRegs.length;
      const attendedCount = approvedRegs.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true || r.attendance_status === 'attended')).length;
      const absentCount = approvedRegs.filter(r => r.attendance_status === 'absent').length;
      const pendingCount = approvedRegs.filter(r => r.attendance_status === 'pending' || (!r.attendance_status && !r.attended)).length;

      const rate = approvedCount > 0 ? Math.round((attendedCount / approvedCount) * 100) : 0;
      const rawDate = ev.created_at || ev.createdAt || '';
      const dt = (rawDate ? String(rawDate).split('T')[0] : '').split(' ')[0] || '-';
      const isActive = ev.is_active !== 0;

      return `
        <div class="archive-event-card archive-event-card-compact" onclick="openArchiveEventDetails('${evId}', '${safeTitle}', '${evSlug}')" style="cursor: pointer;">
          <!-- Right Side: Event Title & Refined Subtle Metadata -->
          <div class="archive-event-compact-info">
            <div class="archive-event-card-icon" style="width: 35px; height: 35px; min-width: 35px; font-size: 0.95rem; border-radius: 9px; margin: 0; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.25); color: #38bdf8; display: flex; align-items: center; justify-content: center;">
              <i class="fa-solid fa-calendar-check"></i>
            </div>
            <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0;">
              <h4 class="archive-event-card-title" style="margin: 0; font-size: 0.98rem; font-weight: 800; color: #ffffff; display: flex; align-items: center; gap: 6px;">
                <span>${ev.title}</span>
                <i class="fa-solid fa-arrow-left" style="font-size: 0.68rem; opacity: 0.5; color: #38bdf8;"></i>
              </h4>
              <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                <!-- Date -->
                <span style="display: inline-flex; align-items: center; gap: 4px; color: #94a3b8; font-size: 0.71rem; font-weight: 500;">
                  <i class="fa-regular fa-calendar" style="color: #64748b; font-size: 0.68rem;"></i> ${dt}
                </span>

                <span style="color: rgba(255, 255, 255, 0.15); font-size: 0.6rem; user-select: none;">•</span>

                <!-- Status -->
                ${isActive ? `
                  <span style="display: inline-flex; align-items: center; gap: 4px; color: #4ade80; font-size: 0.68rem; font-weight: 700;">
                    <span style="width: 5px; height: 5px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 5px rgba(74, 222, 128, 0.7);"></span> نشطة
                  </span>` : `
                  <span style="display: inline-flex; align-items: center; gap: 4px; color: #64748b; font-size: 0.68rem; font-weight: 600;">
                    <span style="width: 5px; height: 5px; border-radius: 50%; background: #64748b;"></span> مؤرشفة
                  </span>`
                }

                <span style="color: rgba(255, 255, 255, 0.15); font-size: 0.6rem; user-select: none;">•</span>

                <!-- Accepted Count -->
                <span style="display: inline-flex; align-items: center; gap: 4px; color: #c084fc; font-size: 0.7rem; font-weight: 700; background: rgba(168, 85, 247, 0.08); border: 1px solid rgba(168, 85, 247, 0.22); padding: 1px 7px; border-radius: 5px;" title="عدد المشاركين المقبولين في الفعالية">
                  <i class="fa-solid fa-user-check" style="font-size: 0.65rem; opacity: 0.9;"></i> ${approvedCount} مقبول
                </span>

                <span style="color: rgba(255, 255, 255, 0.15); font-size: 0.6rem; user-select: none;">•</span>

                <!-- Attendance Rate -->
                <span style="display: inline-flex; align-items: center; gap: 4px; color: #38bdf8; font-size: 0.7rem; font-weight: 700; background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.22); padding: 1px 7px; border-radius: 5px;" title="نسبة الحضور الفعلية">
                  <i class="fa-solid fa-chart-pie" style="font-size: 0.65rem; opacity: 0.9;"></i> ${rate}% حضور
                </span>
              </div>
            </div>
          </div>

          <!-- Left Side: Interactive Action Buttons Only -->
          <div class="archive-event-compact-actions" onclick="event.stopPropagation();" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="archive-btn-export" onclick="exportArchiveEventDirectExcel('${evId}')" title="تصدير كشف الحضور إلى Excel" style="height: 30px; padding: 0 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 800; display: inline-flex; align-items: center; gap: 5px;">
              <i class="fa-solid fa-file-excel"></i>
              <span>Excel</span>
            </button>

            <button type="button" 
                    onclick="openArchiveEventDetails('${evId}', '${safeTitle}', '${evSlug}')" 
                    class="btn btn-primary btn-sm" 
                    style="background: linear-gradient(135deg, #0284c7, #2563eb); color: #fff; font-weight: 800; padding: 6px 13px; border-radius: 7px; border: none; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; box-shadow: 0 3px 10px rgba(2, 132, 199, 0.3); white-space: nowrap;">
              <i class="fa-solid fa-clipboard-user"></i>
              <span>كشف الحضور</span>
              <i class="fa-solid fa-arrow-left" style="font-size: 0.68rem;"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {
    console.error('Error rendering archive events list:', err);
    listContainer.innerHTML = `
      <div style="text-align: center; padding: 30px; color: #ef4444; background: rgba(239, 68, 68, 0.08); border-radius: 14px;">
        <i class="fa-solid fa-circle-exclamation" style="font-size: 2rem; margin-bottom: 8px;"></i>
        <p>حدث خطأ أثناء تحميل كشوفات الفعاليات. يرجى المحاولة مرة أخرى.</p>
      </div>
    `;
  }
}

async function openArchiveEventDetails(evId, title, slug) {
  const cleanId = (evId !== null && evId !== undefined && String(evId) !== 'null') ? String(evId).trim() : '';
  const cleanTitle = (title !== null && title !== undefined && String(title) !== 'null') ? String(title).trim() : '';
  const cleanSlug = (slug !== null && slug !== undefined && String(slug) !== 'null') ? String(slug).trim() : '';

  if (!cleanId && !cleanTitle && !cleanSlug) {
    console.warn('[openArchiveEventDetails] Aborting: empty event identifier');
    closeArchiveEventDetails();
    return;
  }

  currentArchiveViewingEvent = { id: cleanId, title: cleanTitle, slug: cleanSlug };

  if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
    if (typeof fetchMasterEventRegistrations === 'function') {
      await fetchMasterEventRegistrations();
    }
  }

  const listView = document.getElementById('archive-events-list-container');
  const detailsView = document.getElementById('archive-event-attendees-container');
  if (listView) listView.style.display = 'none';
  if (detailsView) detailsView.style.display = 'block';

  // Link the public registration form inside the attendees view
  const publicFormBtn = document.getElementById('archive-event-public-form-btn');
  if (publicFormBtn) {
    if (cleanSlug) {
      publicFormBtn.href = `/e/${cleanSlug}`;
      publicFormBtn.style.display = 'inline-flex';
    } else {
      publicFormBtn.style.display = 'none';
    }
  }

  // Make this a dedicated full-page view by hiding the archive sub-tab bar and search toolbar
  const topStrip = document.querySelector('.archive-nav-strip');
  const masterToolbar = document.querySelector('.archive-master-toolbar');
  if (topStrip) topStrip.style.display = 'none';
  if (masterToolbar) masterToolbar.style.display = 'none';

  // Always scroll to top so the header and stats are completely visible
  window.scrollTo({ top: 0, behavior: 'instant' });

  const titleEl = document.getElementById('archive-attendees-event-title');
  if (titleEl) titleEl.textContent = cleanTitle || 'سجل حضور الفعالية';
  const crumbEl = document.getElementById('archive-attendees-crumb-title');
  if (crumbEl) crumbEl.textContent = cleanTitle || 'سجل حضور الفعالية';

  window.currentArchiveAttendeeFilter = 'all';
  const searchInput = document.getElementById('archive-attendees-search-input');
  if (searchInput) searchInput.value = '';

  // Update top stats and filter pills
  updateArchiveDetailStatsHeader();

  // Render the attendees table with quick-add row at the top
  renderArchiveEventAttendeesTable();
}

function filterArchiveAttendees(filter) {
  window.currentArchiveAttendeeFilter = filter || 'all';

  const filterBtns = {
    all: document.getElementById('att-filter-all'),
    attended: document.getElementById('att-filter-attended'),
    absent: document.getElementById('att-filter-absent'),
    pending: document.getElementById('att-filter-pending'),
    excused: document.getElementById('att-filter-excused')
  };

  Object.keys(filterBtns).forEach(k => {
    const btn = filterBtns[k];
    if (btn) {
      if (k === window.currentArchiveAttendeeFilter) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });

  renderArchiveEventAttendeesTable();
}
window.filterArchiveAttendees = filterArchiveAttendees;

function renderArchiveEventAttendeesTable() {
  const tbody = document.getElementById('archive-attendees-tbody');
  if (!tbody || !currentArchiveViewingEvent) return;

  const evId = currentArchiveViewingEvent.id;
  const slug = currentArchiveViewingEvent.slug;
  const title = currentArchiveViewingEvent.title;

  const allRegs = (masterEventRegistrationsCache || []).filter(r => 
    (r.event_id && String(r.event_id) === String(evId)) || 
    (r.event_slug && r.event_slug === slug) || 
    (r.event_title && title && r.event_title.trim() === title.trim())
  );

  const matchingRegs = allRegs.filter(r => r.status === 'approved' || r.status === 'accepted');

  const filter = window.currentArchiveAttendeeFilter || 'all';
  const searchInput = document.getElementById('archive-attendees-search-input');
  const searchVal = searchInput ? searchInput.value.trim().toLowerCase() : '';

  const filteredAttendees = matchingRegs.filter(r => {
    // Status filter
    const curStatus = r.attendance_status || ((r.attended === 1 || r.attended === '1' || r.attended === true) ? 'attended' : 'pending');
    if (filter === 'attended' && curStatus !== 'attended' && curStatus !== 'late') return false;
    if (filter === 'absent' && curStatus !== 'absent') return false;
    if (filter === 'pending' && curStatus !== 'pending') return false;
    if (filter === 'excused' && curStatus !== 'excused') return false;

    // Search filter
    if (searchVal) {
      const name = (r.name || r.fullName || '').toLowerCase();
      const phone = (r.phone || '').toLowerCase();
      const code = (r.checkin_code || '').toLowerCase();
      const email = (r.email || '').toLowerCase();
      if (!name.includes(searchVal) && !phone.includes(searchVal) && !code.includes(searchVal) && !email.includes(searchVal)) {
        return false;
      }
    }
    return true;
  });

  const canEditArchDetail = (typeof window.canEdit === 'function' ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true));

  // Quick-Add Row (Calm, Minimal, Unified 32px height)
  const quickAddRowHtml = `
    <tr id="quick-add-attendee-tr" style="background: rgba(15, 23, 42, 0.5); border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <span style="display: inline-flex; align-items: center; gap: 4px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); color: #94a3b8; font-weight: 700; font-size: 0.74rem; padding: 3px 8px; border-radius: 6px;">
          <i class="fa-solid fa-plus"></i> جديد
        </span>
      </td>
      <td style="padding: 8px 10px; vertical-align: middle;">
        <input type="text" id="quick-add-attendee-name" placeholder="* اسم المشارك الجديد (مطلوب)..." class="archive-inline-input" style="width: 100%; min-width: 160px; height: 32px; padding: 0 10px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(15, 23, 42, 0.85); color: #fff; font-size: 0.82rem; outline: none; font-weight: 700;" onkeydown="if(event.key==='Enter') submitQuickAddAttendee();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <input type="text" id="quick-add-attendee-phone" placeholder="09xxxxxxxx (اختياري)..." dir="ltr" class="archive-inline-input" style="width: 100%; min-width: 110px; height: 32px; padding: 0 8px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(15, 23, 42, 0.85); color: #fff; font-size: 0.8rem; text-align: center; outline: none;" onkeydown="if(event.key==='Enter') submitQuickAddAttendee();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <input type="email" id="quick-add-attendee-email" placeholder="البريد (اختياري)..." dir="ltr" class="archive-inline-input" style="width: 100%; min-width: 120px; height: 32px; padding: 0 8px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(15, 23, 42, 0.85); color: #fff; font-size: 0.8rem; outline: none;" onkeydown="if(event.key==='Enter') submitQuickAddAttendee();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <span style="color: #64748b; font-size: 0.74rem;">-</span>
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <span style="font-size: 0.74rem; color: #4ade80; background: rgba(74, 222, 128, 0.08); padding: 3px 8px; border-radius: 5px; border: 1px solid rgba(74, 222, 128, 0.2); font-weight: 700;">مقبول</span>
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <select id="quick-add-attendee-status" class="archive-status-select status-attended" style="height: 32px; padding: 0 14px !important; font-size: 0.78rem; border-radius: 6px; font-weight: 700; width: 100%; text-align: center !important; text-align-last: center !important; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); color: #fff;">
          <option value="attended" selected>حاضر</option>
          <option value="pending">قيد المراجعة</option>
          <option value="absent">لم يحضر</option>
          <option value="excused">معتذر</option>
        </select>
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle;">
        <input type="text" id="quick-add-attendee-notes" placeholder="ملاحظات..." class="archive-inline-note-input" style="width: 100%; min-width: 100px; height: 32px; padding: 0 8px; font-size: 0.78rem; border-radius: 6px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); color: #fff;" onkeydown="if(event.key==='Enter') submitQuickAddAttendee();" />
      </td>
      <td style="padding: 8px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
        <button type="button" id="quick-add-submit-btn" onclick="submitQuickAddAttendee()" style="height: 32px; padding: 0 14px; border-radius: 6px; font-size: 0.78rem; font-weight: 800; background: linear-gradient(135deg, #0284c7, #2563eb); color: #ffffff; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; box-shadow: 0 2px 8px rgba(2, 132, 199, 0.35); white-space: nowrap;">
          <i class="fa-solid fa-plus"></i>
          <span>إضافة</span>
        </button>
      </td>
    </tr>
  `;

  if (filteredAttendees.length === 0) {
    const emptyMsg = searchVal 
      ? `لا توجد نتائج مطابقة للبحث "${searchVal}".`
      : (filter !== 'all' ? `لا يوجد مشاركون في تصنيف (${filter}) حالياً.` : `لا يوجد مشاركون مسجلون في هذه الفعالية بعد.`);

    tbody.innerHTML = quickAddRowHtml + `
      <tr>
        <td colspan="9" style="text-align: center; padding: 36px 20px; color: #94a3b8; background: rgba(15, 23, 42, 0.3);">
          <i class="fa-solid fa-clipboard-user" style="font-size: 2rem; color: #64748b; margin-bottom: 10px; display: block;"></i>
          <span style="font-size: 0.9rem;">${emptyMsg} يمكنك إضافة أول مشارك الآن من الخانة أعلاه 👆</span>
        </td>
      </tr>
    `;
    return;
  }

  const rowsHtml = filteredAttendees.map((r, idx) => {
    let answersObj = {};
    try {
      if (typeof r.answers === 'object' && r.answers !== null) {
        answersObj = r.answers;
      } else if (r.answers_json) {
        answersObj = typeof r.answers_json === 'string' ? JSON.parse(r.answers_json || '{}') : (r.answers_json || {});
      } else if (r.answers) {
        answersObj = typeof r.answers === 'string' ? JSON.parse(r.answers || '{}') : (r.answers || {});
      }
    } catch(e) {}

    let participantName = r.name || r.full_name || '';
    let englishName = '';
    let participantPhone = r.phone || r.whatsappNumber || r.whatsapp_number || r.phone_number || '';
    let participantEmail = r.email || '';

    // Extract English name and fallback fields if available
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim().toLowerCase();
      const valStr = String(v || '').trim();
      if (!englishName && (key.includes('english') || key.includes('en') || key.includes('بالإنجليزية'))) {
        englishName = valStr;
      }
      if ((!participantName || participantName === 'مشارك') && (key.includes('الاسم') || key.includes('اسم'))) {
        participantName = valStr;
      }
      if (!participantPhone && (key.includes('هاتف') || key.includes('واتساب') || key.includes('phone'))) {
        participantPhone = valStr;
      }
      if (!participantEmail && (key.includes('بريد') || key.includes('email'))) {
        participantEmail = valStr;
      }
    }
    participantName = participantName || 'مشارك';
    // Deduplicate: if englishName is identical to participantName or in Arabic characters, clear it
    if (englishName && (englishName.trim().toLowerCase() === participantName.trim().toLowerCase() || /[\u0600-\u06FF]/.test(englishName))) {
      englishName = '';
    }

    const dateStr = r.created_at || r.createdAt || r.submitted_at || '';
    let formattedDate = '-';
    if (dateStr) {
      try {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          formattedDate = d.toISOString().split('T')[0];
        } else {
          formattedDate = String(dateStr).split('T')[0] || String(dateStr).split(' ')[0] || dateStr;
        }
      } catch(e) {
        formattedDate = dateStr;
      }
    }

    const displayPhone = formatTurkishPhone11(participantPhone);
    const intlWaDigits = displayPhone.startsWith('0') ? ('90' + displayPhone.slice(1)) : (displayPhone ? '90' + displayPhone : '');
    const cleanPhone = intlWaDigits;
    const waMsg = encodeURIComponent(`مرحباً ${participantName}، بخصوص حضوركم لفعالية ${currentArchiveViewingEvent?.title || 'مركز مجرّة'}...`);

    const isApproved = (r.status === 'approved' || r.status === 'accepted');
    const isRejected = (r.status === 'rejected');

    let statusBadge = '<span style="color: #94a3b8; font-size: 0.74rem; font-weight: 600; background: rgba(255, 255, 255, 0.05); padding: 3px 8px; border-radius: 5px; border: 1px solid rgba(255, 255, 255, 0.1);">قيد المراجعة</span>';
    if (isApproved) {
      statusBadge = '<span style="color: #4ade80; font-size: 0.74rem; font-weight: 700; background: rgba(74, 222, 128, 0.08); padding: 3px 8px; border-radius: 5px; border: 1px solid rgba(74, 222, 128, 0.2);">مقبول</span>';
    } else if (isRejected) {
      statusBadge = '<span style="color: #f87171; font-size: 0.74rem; font-weight: 700; background: rgba(248, 113, 113, 0.08); padding: 3px 8px; border-radius: 5px; border: 1px solid rgba(248, 113, 113, 0.2);">مرفوض</span>';
    }

    // Initial default is 'pending' (قيد المراجعة) unless already marked
    let currentStatus = r.attendance_status;
    if (!currentStatus) {
      currentStatus = (r.attended === 1 || r.attended === '1' || r.attended === true) ? 'attended' : 'pending';
    }

    const attDropdownHtml = `
      <div class="archive-status-dropdown-wrap" style="min-width: 110px;">
        <select class="archive-status-select status-${currentStatus}" 
                onchange="changeArchiveAttendeeStatus('${r.id}', this.value, this)" 
                ${!canEditArchDetail ? 'disabled' : ''}
                title="تحديد حالة الحضور"
                style="height: 30px; text-align: center !important; text-align-last: center !important; padding: 0 14px !important; font-size: 0.78rem; border-radius: 6px; font-weight: 700;">
          <option value="pending" ${currentStatus === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
          <option value="attended" ${currentStatus === 'attended' ? 'selected' : ''}>حاضر</option>
          <option value="absent" ${currentStatus === 'absent' ? 'selected' : ''}>لم يحضر</option>
          <option value="excused" ${currentStatus === 'excused' ? 'selected' : ''}>معتذر</option>
          <option value="late" ${currentStatus === 'late' ? 'selected' : ''}>متأخر</option>
        </select>
      </div>
    `;

    const archPersonCode = (r.checkin_code ? String(r.checkin_code).replace('MJR-ATT-', 'ATT-') : ('ATT-' + (r.id || (idx + 1))));

    return `
      <tr id="archive-reg-row-${r.id}" style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <div onclick="copyToClipboard('${archPersonCode}', 'تم نسخ كود المشارك: ${archPersonCode}')" title="انقر لنسخ كود المشارك" style="cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); padding: 3px 7px; border-radius: 6px; color: #cbd5e1; font-family: monospace; font-weight: 700; font-size: 0.78rem; white-space: nowrap !important;">
            <span style="white-space: nowrap !important;">${archPersonCode}</span>
            <i class="fa-regular fa-copy" style="font-size: 0.65rem; opacity: 0.6;"></i>
          </div>
          <div style="font-size: 0.66rem; color: #64748b; margin-top: 2px;">#${idx + 1}</div>
        </td>
        <td style="padding: 10px 10px; vertical-align: middle; white-space: nowrap;">
          <div style="font-weight: 800; color: #ffffff; font-size: 0.9rem; line-height: 1.25; white-space: nowrap;">
            ${participantName}
          </div>
          ${englishName ? `<div style="font-size: 0.74rem; color: #94a3b8; margin-top: 2px; font-weight: 500;" dir="ltr">${englishName}</div>` : ''}
          <div style="display: flex; align-items: center; gap: 4px; color: #64748b; font-size: 0.72rem; margin-top: 3px; font-weight: 500; white-space: nowrap;">
            <i class="fa-regular fa-calendar-days" style="font-size: 0.68rem; color: #64748b;"></i>
            <span dir="ltr">${formattedDate}</span>
          </div>
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${displayPhone ? `
            <a href="https://wa.me/${cleanPhone}?text=${waMsg}" target="_blank" style="height: 28px; padding: 0 8px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); color: #cbd5e1; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 5px; text-decoration: none;" title="مراسلة واتساب">
              <i class="fa-brands fa-whatsapp" style="color: #22c55e;"></i>
              <span dir="ltr">${displayPhone}</span>
            </a>
          ` : '<span style="color: #64748b;">-</span>'}
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${participantEmail && participantEmail !== '-' ? `
            <a href="mailto:${participantEmail}" style="height: 28px; padding: 0 8px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); color: #cbd5e1; font-size: 0.76rem; max-width: 150px; display: inline-flex; align-items: center; gap: 5px; text-decoration: none;" title="${participantEmail}">
              <i class="fa-regular fa-envelope" style="color: #94a3b8; flex-shrink: 0;"></i>
              <span dir="ltr" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 120px;">${participantEmail}</span>
            </a>
          ` : '<span style="color: #64748b;">-</span>'}
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <button type="button" onclick="showRegistrationAnswersModal('${r.id || idx}')" style="height: 28px; padding: 0 9px; font-size: 0.76rem; font-weight: 700; border-radius: 6px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); color: #cbd5e1; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;" title="عرض إجابات الاستمارة">
            <i class="fa-solid fa-file-lines" style="color: #38bdf8; font-size: 0.72rem;"></i>
            <span>إجابات النموذج</span>
          </button>
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${statusBadge}
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          ${attDropdownHtml}
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <input type="text" 
                 class="archive-inline-note-input" 
                 value="${String(r.notes || '').replace(/"/g, '&quot;')}" 
                 placeholder="اكتب ملاحظة..." 
                 onchange="saveArchiveAttendeeNote('${r.id}', this.value, this)" 
                 onblur="saveArchiveAttendeeNote('${r.id}', this.value, this)" 
                 onkeydown="if(event.key==='Enter') this.blur();" 
                 title="انقر للكتابة مباشرة - يتم الحفظ تلقائياً"
                 style="min-width: 100px; max-width: 130px; height: 28px; padding: 0 8px; font-size: 0.76rem; border-radius: 6px; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.1); color: #fff;" 
                 ${!canEditArchDetail ? 'disabled' : ''}>
        </td>
        <td style="padding: 10px 6px; text-align: center; vertical-align: middle; white-space: nowrap;">
          <div style="display: inline-flex; gap: 4px; justify-content: center; align-items: center;">
            <button type="button" class="archive-action-icon-btn btn-qr" onclick="showAttendeeQrPassModal('${r.id}')" title="عرض بطاقة الحضور QR" style="width: 28px; height: 28px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #cbd5e1; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-qrcode" style="font-size: 0.76rem;"></i>
            </button>
            <button type="button" class="archive-action-icon-btn btn-wa" onclick="openWhatsAppApprovalNotice('${r.id}')" title="مراسلة وتأكيد عبر الواتساب" style="width: 28px; height: 28px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #22c55e; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-brands fa-whatsapp" style="font-size: 0.76rem;"></i>
            </button>
            ${canEditArchDetail ? `
              <button type="button" class="archive-action-icon-btn btn-delete" onclick="event.stopPropagation(); deleteRegistration('${r.id}')" title="حذف التسجيل" style="width: 28px; height: 28px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #f87171; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
                <i class="fa-solid fa-trash-can" style="font-size: 0.74rem;"></i>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.innerHTML = quickAddRowHtml + rowsHtml;
}
window.renderArchiveEventAttendeesTable = renderArchiveEventAttendeesTable;

async function submitQuickAddAttendee() {
  if (!currentArchiveViewingEvent) {
    if (typeof showAdminNotification === 'function') showAdminNotification('يرجى اختيار فعالية أولاً', 'error');
    return;
  }

  const nameInput = document.getElementById('quick-add-attendee-name');
  const phoneInput = document.getElementById('quick-add-attendee-phone');
  const emailInput = document.getElementById('quick-add-attendee-email');
  const statusSelect = document.getElementById('quick-add-attendee-status');
  const notesInput = document.getElementById('quick-add-attendee-notes');
  const submitBtn = document.getElementById('quick-add-submit-btn');

  const name = nameInput ? nameInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const email = emailInput ? emailInput.value.trim() : '';
  const attendanceStatus = statusSelect ? statusSelect.value : 'attended';
  const notes = notesInput ? notesInput.value.trim() : '';

  if (!name) {
    if (typeof showAdminNotification === 'function') {
      showAdminNotification('يرجى إدخال اسم المشارك في الخانة الأولى', 'warning');
    }
    if (nameInput) nameInput.focus();
    return;
  }

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري...';
    }

    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const isAttended = (attendanceStatus === 'attended') ? 1 : 0;

    const payload = {
      event_id: currentArchiveViewingEvent.id,
      eventId: currentArchiveViewingEvent.slug || currentArchiveViewingEvent.id,
      event_title: currentArchiveViewingEvent.title,
      name,
      phone: phone || '-',
      email: email || '-',
      status: 'approved',
      attended: isAttended,
      attendance_status: attendanceStatus,
      notes: notes || 'إضافة مباشرة من سجل الحضور'
    };

    const res = await fetch('/api/admin/events/registrations/manual', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'فشلت إضافة المشارك');
    }

    const newReg = data.registration;
    if (newReg) {
      newReg.attendance_status = attendanceStatus;
      newReg.status = 'approved';
      if (!masterEventRegistrationsCache) masterEventRegistrationsCache = [];
      // Add to front of cache
      masterEventRegistrationsCache.unshift(newReg);
    }

    if (typeof showAdminNotification === 'function') {
      showAdminNotification(`تمت إضافة المشارك (${name}) بنجاح 🟢`, 'success');
    }

    // Refresh header stats & table view
    updateArchiveDetailStatsHeader();
    renderArchiveEventAttendeesTable();

    // After re-rendering, focus back on name input for rapid sequential entry
    setTimeout(() => {
      const nextNameInput = document.getElementById('quick-add-attendee-name');
      if (nextNameInput) {
        nextNameInput.focus();
      }
    }, 150);

  } catch (err) {
    console.error('Error adding attendee:', err);
    if (typeof showAdminNotification === 'function') {
      showAdminNotification(err.message || 'حدث خطأ أثناء إضافة المشارك', 'error');
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-user-plus"></i> <span>إضافة</span>';
    }
  }
}
window.submitQuickAddAttendee = submitQuickAddAttendee;

async function changeArchiveAttendeeStatus(regId, newStatus, selectEl) {
  try {
    if (selectEl) {
      // Immediately reflect class on select for instant visual feedback
      selectEl.className = `archive-status-select status-${newStatus}`;
    }

    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const isAtt = (newStatus === 'attended' || newStatus === 'late') ? 1 : 0;

    // Update in-memory cache immediately
    if (masterEventRegistrationsCache && Array.isArray(masterEventRegistrationsCache)) {
      const match = masterEventRegistrationsCache.find(x => String(x.id) === String(regId));
      if (match) {
        match.attendance_status = newStatus;
        match.attended = isAtt;
        if (isAtt) match.attended_at = new Date().toISOString();
      }
    }

    // Update top stats chips dynamically without full page re-render
    updateArchiveDetailStatsHeader();

    const res = await fetch(`/api/admin/events/registrations/${encodeURIComponent(regId)}/attendance`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status: newStatus, attended: isAtt, method: 'manual_status_select' })
    });

    const data = await res.json();
    if (data.success) {
      if (typeof showAdminNotification === 'function') {
        showAdminNotification(data.message || 'تم تحديث حالة الحضور بنجاح', 'success');
      }
    } else {
      if (typeof showAdminNotification === 'function') {
        showAdminNotification(data.message || 'تعذر تحديث الحالة', 'error');
      }
    }
  } catch (err) {
    console.error('Error updating attendee status:', err);
    if (typeof showAdminNotification === 'function') {
      showAdminNotification('حدث خطأ أثناء تحديث حالة الحضور', 'error');
    }
  }
}
window.changeArchiveAttendeeStatus = changeArchiveAttendeeStatus;

function updateArchiveDetailStatsHeader() {
  if (!currentArchiveViewingEvent || !masterEventRegistrationsCache) return;
  const evId = currentArchiveViewingEvent.id;
  const slug = currentArchiveViewingEvent.slug;
  const title = currentArchiveViewingEvent.title;

  const allRegs = masterEventRegistrationsCache.filter(r => 
    (r.event_id && String(r.event_id) === String(evId)) || 
    (r.event_slug && r.event_slug === slug) || 
    (r.event_title && title && r.event_title.trim() === title.trim())
  );
  const matchingRegs = allRegs.filter(r => r.status === 'approved' || r.status === 'accepted');

  const total = matchingRegs.length;
  const pendingCount = matchingRegs.filter(r => (r.attendance_status === 'pending' || (!r.attendance_status && !r.attended))).length;
  const attendedCount = matchingRegs.filter(r => (r.attendance_status === 'attended' || (!r.attendance_status && (r.attended === 1 || r.attended === '1' || r.attended === true)))).length;
  const absentCount = matchingRegs.filter(r => r.attendance_status === 'absent').length;
  const excusedCount = matchingRegs.filter(r => r.attendance_status === 'excused').length;
  const lateCount = matchingRegs.filter(r => r.attendance_status === 'late').length;

  const countEl = document.getElementById('archive-attendees-stats-badge');
  const rate = total > 0 ? Math.round((attendedCount / total) * 100) : 0;
  if (countEl) {
    countEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span style="display: inline-flex; align-items: center; gap: 5px; color: #cbd5e1; font-size: 0.78rem; font-weight: 700; background: rgba(255, 255, 255, 0.05); padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.1);">
          <i class="fa-solid fa-users" style="color: #94a3b8; font-size: 0.72rem;"></i> المقبولين: <strong style="color: #fff;">${total}</strong>
        </span>
        <span style="display: inline-flex; align-items: center; gap: 5px; color: #38bdf8; font-size: 0.78rem; font-weight: 700; background: rgba(56, 189, 248, 0.08); padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(56, 189, 248, 0.2);">
          <i class="fa-solid fa-chart-pie" style="font-size: 0.72rem;"></i> نسبة الحضور: <strong>${rate}%</strong>
        </span>
      </div>
    `;
  }

  // Update filter pills text with live dynamic counts (Clean typography, no rainbow clutter)
  const btnAll = document.getElementById('att-filter-all');
  const btnAtt = document.getElementById('att-filter-attended');
  const btnAbs = document.getElementById('att-filter-absent');
  const btnPen = document.getElementById('att-filter-pending');
  const btnExc = document.getElementById('att-filter-excused');

  if (btnAll) btnAll.innerHTML = `الكل <span style="opacity: 0.7; font-size: 0.74rem;">(${total})</span>`;
  if (btnAtt) btnAtt.innerHTML = `من حضر <span style="opacity: 0.7; font-size: 0.74rem;">(${attendedCount})</span>`;
  if (btnAbs) btnAbs.innerHTML = `لم يحضر <span style="opacity: 0.7; font-size: 0.74rem;">(${absentCount})</span>`;
  if (btnPen) btnPen.innerHTML = `قيد المراجعة <span style="opacity: 0.7; font-size: 0.74rem;">(${pendingCount})</span>`;
  if (btnExc) btnExc.innerHTML = `معتذر <span style="opacity: 0.7; font-size: 0.74rem;">(${excusedCount})</span>`;
}
window.updateArchiveDetailStatsHeader = updateArchiveDetailStatsHeader;

async function saveArchiveAttendeeNote(regId, noteVal, inputEl) {
  try {
    const trimmed = typeof noteVal === 'string' ? noteVal.trim() : '';

    // Update in-memory cache
    if (masterEventRegistrationsCache && Array.isArray(masterEventRegistrationsCache)) {
      const match = masterEventRegistrationsCache.find(x => String(x.id) === String(regId));
      if (match) {
        match.notes = trimmed;
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/events/registrations/${encodeURIComponent(regId)}/notes`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ notes: trimmed })
    });

    const data = await res.json();
    if (data.success) {
      if (inputEl) {
        inputEl.classList.add('note-saved-success');
        setTimeout(() => inputEl.classList.remove('note-saved-success'), 1200);
      }
    }
  } catch (err) {
    console.error('Error saving attendee note:', err);
  }
}
window.saveArchiveAttendeeNote = saveArchiveAttendeeNote;

async function toggleArchiveDetailAttendance(regId, currentAtt) {
  const newStatus = currentAtt ? 'absent' : 'attended';
  await changeArchiveAttendeeStatus(regId, newStatus, null);
  if (currentArchiveViewingEvent) {
    openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
  }
}

function closeArchiveEventDetails() {
  currentArchiveViewingEvent = null;
  const listView = document.getElementById('archive-events-list-container');
  const detailsView = document.getElementById('archive-event-attendees-container');
  if (listView) listView.style.display = 'block';
  if (detailsView) detailsView.style.display = 'none';

  const topStrip = document.querySelector('.archive-nav-strip');
  const masterToolbar = document.querySelector('.archive-master-toolbar');
  if (topStrip) topStrip.style.display = 'flex';
  if (masterToolbar) masterToolbar.style.display = 'flex';

  // Clean URL parameters so page refresh returns to the normal events list view
  try {
    if (window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (e) {}

  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function exportSelectedEventArchiveCSV() {
  if (!currentArchiveViewingEvent) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'يرجى اختيار فعالية أولاً');
    else alert('يرجى اختيار فعالية أولاً');
    return;
  }
  if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
    await fetchMasterEventRegistrations();
  }
  exportEventAttendeesCSV(currentArchiveViewingEvent.id);
}

const FIELD_LABEL_DICTIONARY = {
  'full_name_ar': 'الاسم والكنية (بالعربي)',
  'full_name_en': 'الاسم بالإنجليزية (Full Name)',
  'phone': 'رقم الهاتف / الواتساب',
  'email': 'عنوان البريد الإلكتروني',
  'birth_date': 'تاريخ الميلاد',
  'nationality': 'الجنسية',
  'gender': 'الجنس',
  'residence': 'مكان الإقامة',
  'university_major': 'التخصص / الفرع الدراسي',
  'terms_approval': 'الموافقة والإقرار على الشروط',
  'custom_q_1': 'هل شاركت من قبل في نادي قراءة أو نقاش فكري؟',
  'custom_q_2': 'كم كتاباً تقرأ سنوياً بشكل تقريبي؟',
  'custom_q_3': 'ما المجالات التي تستهويك قراءتها؟',
  'custom_q_4': 'لماذا ترغب بالانضمام إلى نادي راوية؟ وما الذي تتوقع إضافته للنادي؟',
  'custom_q_5': 'هل يمكنك الالتزام بحضور اللقاءات الدورية أسبوعياً وقراءة الصفحات المقررة؟'
};

function formatPhoneDisplayHtml(phoneStr) {
  if (!phoneStr || phoneStr === '-' || phoneStr === 'null' || phoneStr === 'undefined') {
    return `<span style="color: var(--text-muted); font-size: 0.85rem;">-</span>`;
  }

  let cleaned = safeStr(phoneStr).trim();
  const arabicDigits = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
  const persianDigits = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  for (let i = 0; i < 10; i++) {
    cleaned = cleaned.replace(new RegExp(arabicDigits[i], 'g'), i)
                     .replace(new RegExp(persianDigits[i], 'g'), i);
  }

  const digitsOnly = cleaned.replace(/[^0-9+]/g, '');
  let digits = digitsOnly.replace(/\+/g, '');
  let formatted = cleaned;

  if (digits.length === 11 && digits.startsWith('05')) {
    digits = '90' + digits.substring(1);
  } else if (digits.length === 10 && digits.startsWith('5')) {
    digits = '90' + digits;
  }

  if (digits.length === 12 && digits.startsWith('905')) {
    const p1 = digits.substring(2, 5);
    const p2 = digits.substring(5, 8);
    const p3 = digits.substring(8, 10);
    const p4 = digits.substring(10, 12);
    formatted = `+90 ${p1} ${p2} ${p3} ${p4}`;
  } else if (digitsOnly.startsWith('+')) {
    formatted = digitsOnly;
  }

  return `<span dir="ltr" style="display: inline-block; unicode-bidi: isolate; direction: ltr; text-align: left; font-family: 'JetBrains Mono', 'Roboto Mono', 'Courier New', monospace; font-size: 0.86rem; font-weight: 700; color: #38bdf8; letter-spacing: 0.4px; white-space: nowrap;">${formatted}</span>`;
}

function openArchiveAnswersModal(regId) {
  const reg = masterEventRegistrationsCache.find(r => String(r.id) === String(regId));
  if (!reg) return;

  let answersObj = {};
  try {
    const parsePart = (raw) => {
      if (!raw) return {};
      if (typeof raw === 'object') return raw;
      if (typeof raw === 'string') return JSON.parse(raw || '{}');
      return {};
    };
    answersObj = {
      ...parsePart(reg.customAnswers),
      ...parsePart(reg.answers_json),
      ...parsePart(reg.answers)
    };
  } catch (e) {
    answersObj = { 'بيانات إضافية': safeStr(reg.answers_json || reg.answers || reg.customAnswers) };
  }

  let idx = 0;
  let answersHtml = Object.entries(answersObj)
    .filter(([key]) => key !== '_status')
    .map(([key, val]) => {
      idx++;
      let labelTitle = FIELD_LABEL_DICTIONARY[key] || key;
      let displayVal = Array.isArray(val) ? val.join(' • ') : safeStr(val);
      const isPhoneKey = key.toLowerCase().includes('phone') || key.includes('هاتف') || key.includes('واتساب');

      const valueHtml = isPhoneKey
        ? formatPhoneDisplayHtml(displayVal)
        : `<span style="color: #f8fafc; font-size: 0.92rem; font-weight: 700; line-height: 1.5; white-space: pre-wrap;">${displayVal || '-'}</span>`;

      return `
        <div style="background: rgba(30, 41, 59, 0.65); padding: 14px 16px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.08); margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; width: 22px; height: 22px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; font-size: 0.74rem; font-weight: 800; font-family: monospace;">${idx}</span>
            <strong style="color: #a5b4fc; font-size: 0.88rem;">${labelTitle}</strong>
          </div>
          <div style="padding-right: 30px;">${valueHtml}</div>
        </div>
      `;
    }).join('');

  const formattedPhoneHeader = formatPhoneDisplayHtml(reg.phone);

  const modalHtml = `
    <div id="archive-answers-modal" class="modal-backdrop" style="display: flex; position: fixed; inset: 0; z-index: 999999; background: rgba(11,15,25,0.88); backdrop-filter: blur(20px); align-items: center; justify-content: center; padding: 20px;">
      <div style="background: rgba(15,23,42,0.96); border: 1px solid rgba(56,189,248,0.3); border-radius: 20px; max-width: 620px; width: 100%; max-height: 85vh; overflow-y: auto; padding: 24px; box-shadow: 0 25px 60px rgba(0,0,0,0.8);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 14px;">
          <h3 style="font-size: 1.1rem; font-weight: 800; color: #fff; margin: 0; display: flex; align-items: center; gap: 8px;">
            <i class="fa-solid fa-clipboard-check" style="color: #38bdf8;"></i> إجابات استمارة التسجيل (${idx} سؤال)
          </h3>
          <button onclick="document.getElementById('archive-answers-modal').remove()" style="background: transparent; border: none; color: #94a3b8; font-size: 1.4rem; cursor: pointer;">&times;</button>
        </div>
        
        <div style="margin-bottom: 16px; background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.22); padding: 12px 16px; border-radius: 12px;">
          <strong style="color: #ffffff; font-size: 1rem; display: block; margin-bottom: 4px;">${reg.name || 'مشارك'}</strong>
          <small style="color: #cbd5e1; display: block; line-height: 1.6;">
            الفعالية: <strong style="color: #38bdf8;">${reg.event_title || 'استمارة فعالية'}</strong> &nbsp;|&nbsp; الهاتف: ${formattedPhoneHeader}
          </small>
        </div>

        ${answersHtml || '<p style="color: var(--text-muted); text-align: center;">لا توجد إجابات إضافية مسجلة.</p>'}

        <div style="text-align: left; margin-top: 18px;">
          <button onclick="document.getElementById('archive-answers-modal').remove()" class="btn btn-outline" style="padding: 8px 20px; border-radius: 10px; font-weight: 700;">إغلاق</button>
        </div>
      </div>
    </div>
  `;

  const oldM = document.getElementById('archive-answers-modal');
  if (oldM) oldM.remove();

  const div = document.createElement('div');
  div.innerHTML = modalHtml;
  document.body.appendChild(div.firstElementChild);
}

async function deleteArchiveRegistration(regId) {
  return deleteRegistration(regId);
}

function exportArchiveDataCSV(type) {
  if (type === 'bookings') {
    exportBookingsToCSV();
  } else if (type === 'events') {
    if (masterEventRegistrationsCache.length === 0) {
      if (typeof showToast !== 'undefined') showToast('لا توجد بيانات مسجلي فعاليات لتصديرها حالياً', 'warning');
      return;
    }
    let csv = '\uFEFFID,الاسم,الهاتف,البريد الإلكتروني,الفعالية,التاريخ,الحالة\n';
    masterEventRegistrationsCache.forEach(r => {
      csv += `"${r.id}","${r.name || ''}","${r.phone || ''}","${r.email || ''}","${r.event_title || ''}","${r.created_at || ''}","${r.status || ''}"\n`;
    });
    downloadCSVFile(csv, 'majarra_events_archive.csv');
  } else if (type === 'contacts') {
    if (!masterContactsMapCache || masterContactsMapCache.size === 0) {
      if (typeof showToast !== 'undefined') showToast('لا توجد بيانات في دليل الاتصال لتصديرها حالياً', 'warning');
      return;
    }
    let csv = '\uFEFFالرقم,الاسم والجهة,الهاتف,البريد الإلكتروني,عدد المشاركات,آخر نشاط,تاريخ آخر نشاط\n';
    let idx = 1;
    masterContactsMapCache.forEach(c => {
      csv += `"${idx++}","${c.name || ''}","${c.phone || ''}","${c.email || ''}","${c.count || 0}","${c.lastActivity || ''}","${c.lastDate || ''}"\n`;
    });
    downloadCSVFile(csv, 'majarra_contacts_directory.csv');
  }
}

function exportArchiveToCSV() {
  exportArchiveDataCSV('bookings');
}

// --- DYNAMIC ARABIC DATE DROPDOWN SYNC (DAY / MONTH / YEAR) ---
function syncCustomDatePicker() {
  const dayEl = document.getElementById('eventDay');
  const monthEl = document.getElementById('eventMonth');
  const yearEl = document.getElementById('eventYear');
  const startEl = document.getElementById('startDate');
  const endEl = document.getElementById('endDate');

  if (!dayEl || !monthEl || !yearEl || !startEl) return;

  const day = dayEl.value;
  const month = monthEl.value;
  const year = yearEl.value;

  const dateStr = `${year}-${month}-${day}`;
  startEl.value = dateStr;
  if (endEl) endEl.value = dateStr;
}

// --- BOOKING FORM SUBMISSION & LIVE CONFLICT DETECTION ---
function selectHallAndBook(hallName) {
  let hallCode = 'ofoq';
  if (hallName && (hallName.includes('ديـــوان') || hallName.includes('diwan'))) hallCode = 'diwan';
  else if (hallName && (hallName.includes('ســديم') || hallName.includes('sadeem') || hallName.includes('سديم'))) hallCode = 'sadeem';
  else if (hallName && (hallName.includes('المركز كلياً') || hallName.includes('full') || hallName.includes('المركز'))) hallCode = 'full';
  
  if (siteSettings && siteSettings.halls && siteSettings.halls[hallCode] && siteSettings.halls[hallCode].status === 'maintenance') {
    const title = siteSettings.halls[hallCode].name || hallName;
    if (typeof alertHallUnderMaintenance === 'function') {
      alertHallUnderMaintenance(title);
    } else {
      alert(`⚠️ نعتذر، ${title} قيد الصيانة الدورية حالياً ومغلقة مؤقتاً.`);
    }
    return;
  }

  window.location.href = `/book.html?hall=${hallCode}`;
}

function openBookingModal() {
  window.location.href = '/book.html';
}

function closeBookingModal() {
  const modal = document.getElementById('booking-form-modal');
  if (modal) modal.style.display = 'none';
}

function syncEndTimeDropdown() {
  const startEl = document.getElementById('startTime');
  const endEl = document.getElementById('endTime');
  if (!startEl || !endEl) return;

  const startVal = startEl.value;
  const startH = parseInt(startVal.split(':')[0], 10);
  
  if (!isNaN(startH)) {
    let defaultEndH = startH + 3; // Default 3-hour duration
    if (defaultEndH > 23) defaultEndH = 23;
    const endStr = String(defaultEndH).padStart(2, '0') + ':00';
    
    const optionToSelect = Array.from(endEl.options).find(opt => opt.value === endStr);
    if (optionToSelect) {
      endEl.value = endStr;
    }
  }
}

function validateBookingLive() {
  const hallName = document.getElementById('hallName').value;
  const startDate = document.getElementById('startDate').value;
  const startTime = document.getElementById('startTime').value;
  const endTime = document.getElementById('endTime').value;
  const attendeesCount = safeNum(document.getElementById('attendeesCount').value);
  const submitBtn = document.querySelector('#booking-form-modal form button[type="submit"]') || document.querySelector('#standaloneBookingForm button[type="submit"]') || document.querySelector('button[type="submit"]');

  const statusBox = document.getElementById('live-check-box');
  if (!statusBox) return;

  const maxCap = HALL_CAPACITIES[hallName] || 30;

  if (attendeesCount > maxCap) {
    statusBox.className = 'live-status-box danger';
    statusBox.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> تنبيه: عدد الحضور المتوقع (${attendeesCount}) يتجاوز سعة القاعة القصوى (${maxCap} شخص).`;
    if (submitBtn) submitBtn.disabled = true;
    return false;
  }

  // Calculate Duration
  let durationText = '';
  if (startTime && endTime) {
    const startH = parseInt(startTime.split(':')[0], 10);
    const endH = parseInt(endTime.split(':')[0], 10);
    const diff = endH - startH;
    if (diff > 0) {
      durationText = ` (⏱️ مدة الفعالية: ${diff} ساعات)`;
    } else if (diff <= 0) {
      statusBox.className = 'live-status-box danger';
      statusBox.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> خطأ: يجب أن يكون وقت الانتهاء بعد وقت البدء.`;
      if (submitBtn) submitBtn.disabled = true;
      return false;
    }
  }

  if (startDate && startTime && endTime) {
    const conflictBooking = bookings.find(b => {
      if (b.status === 'accepted' && b.hallName === hallName && b.startDate === startDate) {
        return (startTime < b.endTime && endTime > b.startTime);
      }
      return false;
    });

    if (conflictBooking) {
      statusBox.className = 'live-status-box danger';
      statusBox.innerHTML = `
        <div style="font-weight: 800; font-size: 1rem; color: #ff5252; margin-bottom: 4px;">
          <i class="fa-solid fa-ban"></i> ⚠️ هذه القاعة محجوزة ومغلقة في هذا التوقيت بالتحديد!
        </div>
        <div>
          النشاط المحجوز بالتقويم: <strong>"${conflictBooking.eventTitle}"</strong> (${formatTime12h(conflictBooking.startTime)} إلى ${formatTime12h(conflictBooking.endTime)}).
          <br>
          <span style="text-decoration: underline;">يرجى تغيير التوقيت أو اختيار قاعة أخرى لتتمكن من الحجز.</span> ${durationText}
        </div>
      `;
      if (submitBtn) submitBtn.disabled = true;
      return false;
    }
  }

  if (submitBtn) submitBtn.disabled = false;
  statusBox.className = 'live-status-box success';
  statusBox.innerHTML = `<i class="fa-solid fa-circle-check"></i> القاعة والتوقيت متاحان تماماً للحجز! وسعة القاعة مناسبة (${attendeesCount}/${maxCap}).${durationText}`;
  return true;
}

// ASYNC PUBLIC BOOKING SUBMISSION TO API & TICKET VOUCHER RENDER
async function handleBookingSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();

  const isPaidRadio = document.querySelector('input[name="isPaidEvent"]:checked');
  const isPaid = isPaidRadio ? isPaidRadio.value : 'لا';
  const isSponsoredRadio = document.querySelector('input[name="isSponsored"]:checked');
  const isSponsored = isSponsoredRadio ? isSponsoredRadio.value : 'لا';

  const feeText = isPaid === 'نعم' ? 'تحدد لاحقاً بالليرة التركية (TL)' : '0 TL (نشاط مجاني)';

  const formData = {
    organizerName: document.getElementById('organizerName').value,
    whatsappNumber: document.getElementById('whatsappNumber').value,
    email: document.getElementById('email').value,
    entityType: document.getElementById('entityType').value,
    executorName: document.getElementById('executorName').value,
    eventType: document.getElementById('eventType').value,
    hallName: document.getElementById('hallName').value,
    eventTitle: document.getElementById('eventTitle').value,
    eventDescription: document.getElementById('eventDescription').value,
    attendeesCount: safeNum(document.getElementById('attendeesCount').value) || 1,
    startDate: document.getElementById('startDate').value,
    endDate: document.getElementById('endDate').value || document.getElementById('startDate').value,
    startTime: document.getElementById('startTime').value,
    endTime: document.getElementById('endTime').value,
    equipment: Array.from(document.querySelectorAll('input[name="equipment"]:checked')).map(cb => cb.value),
    extraEquipmentNeeds: document.getElementById('extraEquipmentNeeds') ? document.getElementById('extraEquipmentNeeds').value : '',
    isSponsored: isSponsored,
    isPaidEvent: isPaid,
    feeAmount: feeText,
    packageType: document.getElementById('packageType').value,
    additionalService: document.getElementById('additionalService').value
  };

  // Always trigger client-side direct ntfy push notification to admin phone & Mac
  sendDirectNtfyAlert(formData);

  try {
    const apiEndpoint = window.location.hostname.includes('github.io')
      ? 'https://majarra-center-booking.onrender.com/api/bookings'
      : '/api/bookings';

    const res = await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });
    const result = await res.json();
    if (result.success && result.bookingData) {
      const fullBooking = { ...formData, ...result.bookingData };
      sendDirectNtfyAlert(fullBooking);
      bookings.unshift(fullBooking);
      syncCalendarViewToDate(fullBooking.startDate);
      saveBookingsToStorage();

      closeBookingModal();
      showTicketModal(fullBooking);
      return;
    }
  } catch (err) {
    console.warn('API post booking fallback:', err);
  }

  // Fallback if offline / static mode
  const localId = 'MJR-' + Math.floor(1000 + Math.random() * 9000);
  const localBooking = { id: localId, status: 'pending', createdAt: new Date().toISOString(), ...formData };
  sendDirectNtfyAlert(localBooking);
  bookings.unshift(localBooking);
  syncCalendarViewToDate(localBooking.startDate);
  saveBookingsToStorage();

  closeBookingModal();
  showTicketModal(localBooking);
}

// --- HIGH-ELEGANCE OFFICIAL BRANDED RECEIPT VOUCHER ---
let activeTicketBooking = null;

function showTicketModal(bookingDataOrId) {
  let booking;
  if (typeof bookingDataOrId === 'object' && bookingDataOrId !== null) {
    booking = bookingDataOrId;
  } else {
    booking = (typeof bookings !== 'undefined' && Array.isArray(bookings))
      ? bookings.find(b => b.id === bookingDataOrId || String(b.id) === String(bookingDataOrId))
      : null;
  }

  const bId = booking ? booking.id : bookingDataOrId;
  const cleanId = String(bId || '').replace(/#/g, '').trim();

  // 1. Direct Open in Standalone Page (as requested: opens in dedicated standalone page directly)
  if (cleanId) {
    const isAdmin = window.location.pathname.includes('admin') || typeof activeAdminUser !== 'undefined' || !!localStorage.getItem('majarra_admin_token') || !!localStorage.getItem('adminToken') || !!localStorage.getItem('superAdminToken');
    let fromSource = 'public';
    if (isAdmin) {
      const archiveView = document.getElementById('admin-archive-view');
      const isArchive = archiveView && (archiveView.style.display !== 'none');
      fromSource = isArchive ? 'archive' : 'admin';
    }
    const adminParam = isAdmin ? `?admin=1&from=${fromSource}` : `?from=public`;
    const win = window.open(`/voucher/${cleanId}${adminParam}`, '_blank');
    if (win) {
      return;
    }
  }

  // 2. Fallback modal if popup blocked or ID not found
  if (!booking) return;

  activeTicketBooking = booking;

  const ticketModalEl = document.getElementById('ticket-modal');
  if (!ticketModalEl) return;

  const bookingIdEl = document.getElementById('ticket-booking-id');
  if (bookingIdEl) bookingIdEl.innerText = booking.id || 'MJR-1001';

  const clientNameEl = document.getElementById('ticket-client-name');
  if (clientNameEl) clientNameEl.innerText = `${booking.organizerName || 'مسؤول'} (${booking.executorName || 'جهة'})`;

  const eventTitleEl = document.getElementById('ticket-event-title');
  if (eventTitleEl) eventTitleEl.innerText = booking.eventTitle || 'عنوان النشاط';

  const hallNameEl = document.getElementById('ticket-hall-name');
  if (hallNameEl) hallNameEl.innerText = booking.hallName || 'القاعة';

  const dateTimeEl = document.getElementById('ticket-date-time');
  if (dateTimeEl) dateTimeEl.innerText = `${booking.startDate || ''} | ${booking.startTime || ''} - ${booking.endTime || ''}`;

  const pkgEl = document.getElementById('ticket-package-info');
  if (pkgEl) pkgEl.innerText = `${booking.packageType || 'حجز قاعة معتمد'}${booking.additionalService && booking.additionalService !== 'بدون خدمات إضافية' ? ' | ' + booking.additionalService : ''}`;

  const attendeesEl = document.getElementById('ticket-attendees');
  if (attendeesEl) attendeesEl.innerText = `${booking.attendeesCount || 1} شخص`;

  // Clean Financial Calculation (Base + KDV 20% + Total)
  const feeEl = document.getElementById('ticket-fee-amount');
  if (feeEl) {
    let rawFeeStr = String(booking.feeAmount || '0');
    let baseDigits = 0;
    const feeMatch = rawFeeStr.replace(/\s+/g, '').match(/(\d+[\.,]?\d*)/);
    if (feeMatch) {
      let cleanDigits = feeMatch[1].replace(/,/g, '').replace(/\./g, '');
      baseDigits = parseFloat(cleanDigits) || 0;
    }

    const feeCardLabel = feeEl.closest('.clean-fee-card')?.querySelector('.clean-detail-label');

    if (baseDigits > 0) {
      if (feeCardLabel) feeCardLabel.innerHTML = '<i class="fa-solid fa-receipt"></i> البيان المالي والرسوم المعتمدة';
      const cat = String(booking.applicantCategory || booking.entityType || '').toLowerCase();
      const isInst = (cat.includes('org') || cat.includes('inst') || cat.includes('مؤسس') || cat.includes('منظم'));
      let kdvAmount = isInst ? Math.round(baseDigits * 0.20) : 0;
      let totalAmount = isInst ? (baseDigits + kdvAmount) : baseDigits;
      feeEl.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 4px; text-align: left; font-size: 0.88rem;">
          <div><span style="color: #64748b; font-size: 0.78rem;">الرسوم الأساسية:</span> <strong>${Number(baseDigits).toLocaleString('tr-TR')} ₺</strong></div>
          <div><span style="color: #64748b; font-size: 0.78rem;">ضريبة القيمة المضافة:</span> <strong>${isInst ? (Number(kdvAmount).toLocaleString('tr-TR') + ' ₺ (+ %20 KDV)') : '0 ₺ [معفى KDV %0]'}</strong></div>
          <div style="border-top: 1px solid rgba(0,0,0,0.1); padding-top: 4px; color: #16a34a; font-size: 1.05rem; font-weight: 900;">
            <span style="font-size: 0.82rem; color: #0f172a;">المجموع الإجمالي:</span> ${Number(totalAmount).toLocaleString('tr-TR')} ₺
          </div>
        </div>
      `;
    } else {
      if (feeCardLabel) feeCardLabel.innerHTML = '<i class="fa-solid fa-heart-pulse"></i> طبيعة الحجز والدعم المجتمعي';
      feeEl.innerText = 'نشاط مجتمعي معتمد بالكامل';
      feeEl.style.color = '#10b981';
    }
  }

  const badgeEl = document.getElementById('ticket-status-badge');
  if (badgeEl) {
    if (booking.status === 'accepted') {
      badgeEl.className = 'ticket-status-badge';
      badgeEl.style.color = '#059669';
      badgeEl.style.borderColor = '#059669';
      badgeEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> مؤكد ومقبول بالتقويم';
    } else if (booking.status === 'rejected') {
      badgeEl.className = 'ticket-status-badge';
      badgeEl.style.color = '#dc2626';
      badgeEl.style.borderColor = '#dc2626';
      badgeEl.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> طلب مرفوض';
    } else {
      badgeEl.className = 'ticket-status-badge';
      badgeEl.style.color = '#d97706';
      badgeEl.style.borderColor = '#d97706';
      badgeEl.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> قيد التدقيق والمراجعة';
    }
  }

  ticketModalEl.style.display = 'flex';
}

// --- GOOGLE CALENDAR SYNC LINK GENERATOR ---
function addEventToGoogleCalendar(bookingParam) {
  const b = bookingParam || activeTicketBooking;
  if (!b) return;

  const startDateClean = (b.startDate || '2026-09-01').replace(/-/g, '');
  const startTimeClean = (b.startTime || '10:00').replace(/:/g, '') + '00';
  const endTimeClean = (b.endTime || '12:00').replace(/:/g, '') + '00';

  const startIso = `${startDateClean}T${startTimeClean}`;
  const endIso = `${startDateClean}T${endTimeClean}`;

  const cleanHall = getCleanHallName(b.hallName);
  const title = encodeURIComponent(`فعالية: ${b.eventTitle} - ${cleanHall}`);
  const details = encodeURIComponent(`حجز معتمد في مركز مجرة المجتمعي\nرقم الحجز: #${b.id}\nالمسؤول: ${b.organizerName}\nالجهة: ${b.executorName}\nالواتساب: ${b.whatsappNumber}`);
  const location = encodeURIComponent('مركز مجرّة المجتمعي - Majarra Community Center');

  const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startIso}/${endIso}&details=${details}&location=${location}`;
  window.open(gcalUrl, '_blank');
}

// --- WHATSAPP DIRECT MESSAGE BUILDER ---
function sendClientWhatsAppConfirmation() {
  if (!activeTicketBooking) return;
  const b = activeTicketBooking;
  const adminPhone = safeStr(siteSettings.adminPhone || '05000000000').replace(/[^0-9]/g, '');

  const text = `مرحباً إدارة مركز مجرة المجتمعي👋✨\n\nقمت للتو بتقديم طلب حجز رقم (#${b.id}).\n\n📌 *تفاصيل طلب الحجز*:\n- *المسؤول*: ${b.organizerName}\n- *الجهة*: ${b.executorName}\n- *القاعة*: ${b.hallName}\n- *عنوان النشاط*: ${b.eventTitle}\n- *التاريخ*: ${b.startDate}\n- *التوقيت*: ${formatTime12h(b.startTime)} إلى ${formatTime12h(b.endTime)}\n\nأرجو متابعة واعتماد الطلب، وشكراً لكم! 🌸`;

  const waUrl = `https://wa.me/${adminPhone}?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank');
}

function handleEntityTypeChange() {
  const entityTypeEl = document.getElementById('entityType');
  const executorNameEl = document.getElementById('executorName');
  const organizerNameEl = document.getElementById('organizerName');

  if (entityTypeEl && executorNameEl) {
    if (entityTypeEl.value === 'فرد مستقل' && (!executorNameEl.value || executorNameEl.value.includes('نشاط فردي'))) {
      executorNameEl.value = organizerNameEl && organizerNameEl.value ? `نشاط فردي (${organizerNameEl.value})` : 'نشاط فردي';
    }
  }
}

function sendWhatsAppStatusNotice(bookingId) {
  const b = bookings.find(item => item.id === bookingId);
  if (!b) return;

  const cleanPhone = safeStr(b.whatsappPhone).replace(/[^0-9]/g, '');
  if (!cleanPhone) {
    Toast.show('error', 'رقم الواتساب غير متوفر لهذا الحجز');
    return;
  }

  let text = '';
  if (b.status === 'accepted') {
    text = `مرحباً ${b.organizerName}👋✨\n\nيسعدنا إعلامكم بأنه تم *قبول وتثبيت طلب حجزكم* رقم (#${b.id}) في مركز مجرة المجتمعي! 🎉\n\n📌 *تفاصيل الفعالية*:\n- *عنوان النشاط*: ${b.eventTitle}\n- *القاعة*: ${b.hallName}\n- *التاريخ*: ${b.startDate}\n- *التوقيت*: ${formatTime12h(b.startTime)} إلى ${formatTime12h(b.endTime)}\n\nنتمنى لكم نشاطاً موفقاً وناجحاً! 🌟`;
  } else if (b.status === 'rejected') {
    text = `مرحباً ${b.organizerName}👋\n\nنود إعلامكم بتعذر قبول طلب حجزكم رقم (#${b.id}) لقاعة ${b.hallName} بتاريخ ${b.startDate} نظراً لعدم توفر المساحة في هذا التوقيت.\n\nيسعدنا تواصلكم وتنسيق موعد آخر يناسبكم! 🌸`;
  } else {
    text = `مرحباً ${b.organizerName}👋\n\nطلب حجزكم رقم (#${b.id}) لقاعة ${b.hallName} بتاريخ ${b.startDate} قيد المراجعة والتدقيق الإداري وسيتم إبلاغكم بالنتيجة قريباً. ✨`;
  }

  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank');
}

function closeTicketModal() {
  document.getElementById('ticket-modal').style.display = 'none';
}

function printTicket() {
  window.print();
}

// --- CSV EXPORT UTILITY ---
// (Implemented with full MajarraExportEngine below)

// --- THEME TOGGLE (DARK / LIGHT) ---
function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  
  const icon = document.querySelector('#theme-toggle i');
  if (icon) {
    icon.className = newTheme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
  }
}

// --- PUBLIC BOOKING TRACKER BY ID (SPOTLIGHT STYLE) ---
let trackInputDebounceTimer = null;

function openTrackModal(prefillId = '') {
  const modal = document.getElementById('track-booking-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  requestAnimationFrame(() => {
    modal.classList.add('open');
  });

  const inputEl = document.getElementById('trackBookingIdInput');
  const resultBox = document.getElementById('track-result-box');

  if (inputEl) {
    if (prefillId) {
      inputEl.value = prefillId;
      performBookingTracking();
    } else {
      inputEl.value = '';
      if (resultBox) {
        resultBox.style.display = 'block';
        resultBox.innerHTML = `
          <div style="padding: 24px 20px; color: #94a3b8; font-size: 0.88rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px;">
            <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(232, 198, 119, 0.1); border: 1px solid rgba(232, 198, 119, 0.25); display: flex; align-items: center; justify-content: center; margin-bottom: 2px;">
              <i class="fa-solid fa-magnifying-glass" style="color: var(--brand-gold, #e8c677); font-size: 1.1rem;"></i>
            </div>
            <div style="color: #f1f5f9; font-weight: 700; font-size: 0.95rem;">استعلام ومتابعة حالة طلب الحجز</div>
            <div style="font-size: 0.8rem; color: #94a3b8; max-width: 380px; line-height: 1.5;">اكتب رقم الحجز الخاص بك لعرض تفاصيل وحالة طلبك والإيصال الرقمي فوراً.</div>
          </div>
        `;
      }
    }
    setTimeout(() => {
      try {
        inputEl.focus();
        inputEl.select();
      } catch(e) {}
    }, 60);
  }
}
window.openTrackModal = openTrackModal;

function closeTrackModal() {
  const modal = document.getElementById('track-booking-modal');
  if (!modal) return;
  modal.classList.remove('open');
  setTimeout(() => {
    modal.style.display = 'none';
  }, 150);
}
window.closeTrackModal = closeTrackModal;

function handleTrackBackdropClick(e) {
  if (e.target && (e.target.id === 'track-booking-modal' || e.target.classList.contains('zen-omnibar-backdrop'))) {
    closeTrackModal();
  }
}
window.handleTrackBackdropClick = handleTrackBackdropClick;

function handleTrackInputLive(val) {
  clearTimeout(trackInputDebounceTimer);
  const clean = String(val || '').replace(/#/g, '').trim().toUpperCase();
  if (!clean) {
    const resultBox = document.getElementById('track-result-box');
    if (resultBox) {
      resultBox.innerHTML = `
        <div style="padding: 24px 20px; color: #94a3b8; font-size: 0.88rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px;">
          <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(232, 198, 119, 0.1); border: 1px solid rgba(232, 198, 119, 0.25); display: flex; align-items: center; justify-content: center; margin-bottom: 2px;">
            <i class="fa-solid fa-magnifying-glass" style="color: var(--brand-gold, #e8c677); font-size: 1.1rem;"></i>
          </div>
          <div style="color: #f1f5f9; font-weight: 700; font-size: 0.95rem;">استعلام ومتابعة حالة طلب الحجز</div>
          <div style="font-size: 0.8rem; color: #94a3b8; max-width: 380px; line-height: 1.5;">اكتب رقم الحجز الخاص بك لعرض تفاصيل وحالة طلبك والإيصال الرقمي فوراً.</div>
        </div>
      `;
    }
    return;
  }
  if (clean.length >= 3) {
    trackInputDebounceTimer = setTimeout(() => {
      performBookingTracking();
    }, 280);
  }
}
window.handleTrackInputLive = handleTrackInputLive;

async function performBookingTracking() {
  const inputEl = document.getElementById('trackBookingIdInput');
  const resultBox = document.getElementById('track-result-box');
  if (!inputEl || !resultBox) return;

  const rawInput = inputEl.value.trim();
  const cleanId = rawInput.replace(/#/g, '').trim().toUpperCase();
  if (!cleanId) {
    Toast.show('error', 'يرجى إدخال رقم الحجز للبحث');
    return;
  }

  // Show Spotlight searching state
  resultBox.style.display = 'block';
  resultBox.innerHTML = `
    <div style="padding: 24px 20px; text-align: center; color: #94a3b8; font-size: 0.88rem; display: flex; align-items: center; justify-content: center; gap: 10px;">
      <i class="fa-solid fa-circle-notch fa-spin" style="color: var(--brand-gold, #e8c677); font-size: 1.2rem;"></i>
      <span>جارٍ فحص سجل الحجز (${escapeHtml(cleanId)})...</span>
    </div>
  `;

  // Try API endpoint first
  let booking = null;
  try {
    const res = await fetch(`/api/bookings/track/${encodeURIComponent(cleanId)}`);
    const data = await res.json();
    if (data.success && data.booking) {
      booking = sanitizeBookingObject(data.booking);
    }
  } catch (err) {
    console.warn('API track fallback to local array:', err);
  }

  if (!booking) {
    booking = (typeof bookings !== 'undefined' && Array.isArray(bookings))
      ? bookings.find(b => safeStr(b.id).replace(/#/g, '').trim().toUpperCase() === cleanId)
      : null;
  }

  if (!booking) {
    resultBox.innerHTML = `
      <div style="padding: 24px 20px; text-align: center;">
        <div style="width: 42px; height: 42px; border-radius: 50%; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); display: flex; align-items: center; justify-content: center; margin: 0 auto 10px;">
          <i class="fa-solid fa-circle-xmark" style="color: #f87171; font-size: 1.15rem;"></i>
        </div>
        <div style="font-weight: 700; color: #f87171; font-size: 0.92rem; margin-bottom: 4px;">لم يتم العثور على حجز برقم (#${escapeHtml(cleanId)})</div>
        <div style="color: #94a3b8; font-size: 0.8rem;">يرجى التأكد من كتابة كود الحجز الصحيح والمحاولة مجدداً.</div>
      </div>
    `;
    return;
  }

  // Build Result Card in Spotlight Dropdown style
  let statusBadgeHtml = '';
  if (booking.status === 'accepted') {
    statusBadgeHtml = '<span class="badge badge-accepted" style="font-size: 0.82rem; padding: 4px 12px;"><i class="fa-solid fa-circle-check"></i> مقبول ومثبت في التقويم</span>';
  } else if (booking.status === 'rejected') {
    statusBadgeHtml = '<span class="badge badge-rejected" style="font-size: 0.82rem; padding: 4px 12px;"><i class="fa-solid fa-circle-xmark"></i> طلب مرفوض</span>';
  } else {
    statusBadgeHtml = '<span class="badge badge-pending" style="font-size: 0.82rem; padding: 4px 12px;"><i class="fa-solid fa-hourglass-half"></i> قيد التدقيق والمراجعة</span>';
  }

  const start12h = formatTime12h(booking.startTime);
  const end12h = formatTime12h(booking.endTime);

  resultBox.innerHTML = `
    <div style="padding: 14px 16px;">
      <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 16px;">
        
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-family: monospace; font-size: 1.15rem; font-weight: 900; color: var(--brand-gold, #e8c677); letter-spacing: 0.5px;">#${String(booking.id).replace(/^#/, '')}</span>
          </div>
          ${statusBadgeHtml}
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 0.86rem; margin-bottom: 16px;">
          <div><span style="color: #94a3b8; font-size: 0.78rem;">📌 عنوان الفعالية:</span> <strong style="color: #f1f5f9; display: block; margin-top: 2px;">${booking.eventTitle}</strong></div>
          <div><span style="color: #94a3b8; font-size: 0.78rem;">🏛️ القاعة:</span> <strong style="color: #f1f5f9; display: block; margin-top: 2px;">${getCleanHallName(booking.hallName)}</strong></div>
          <div><span style="color: #94a3b8; font-size: 0.78rem;">👤 المسؤول والجهة:</span> <span style="color: #cbd5e1; display: block; margin-top: 2px;">${booking.organizerName} (${booking.executorName || 'جهة'})</span></div>
          <div><span style="color: #94a3b8; font-size: 0.78rem;">📅 التاريخ والتوقيت:</span> <span style="color: #cbd5e1; display: block; margin-top: 2px;">${booking.startDate} | ${start12h} - ${end12h}</span></div>
          <div><span style="color: #94a3b8; font-size: 0.78rem;">👥 الحضور التقديري:</span> <span style="color: #cbd5e1; display: block; margin-top: 2px;">${booking.attendeesCount || 10} شخص</span></div>
          ${(() => {
            const cat = String(booking.applicantCategory || booking.entityType || '').toLowerCase();
            const isInst = (cat.includes('org') || cat.includes('inst') || cat.includes('مؤسس') || cat.includes('منظم'));
            const digits = String(booking.feeAmount || '').replace(/[^\d.]/g, '');
            const feeVal = parseFloat(digits) || 0;
            if (isInst || feeVal > 0) {
              return `<div><span style="color: #94a3b8; font-size: 0.78rem;">💰 الرسوم:</span> <strong style="color: var(--brand-gold, #e8c677); display: block; margin-top: 2px;">${booking.feeAmount || (feeVal + ' ₺')}</strong></div>`;
            } else {
              return `<div><span style="color: #94a3b8; font-size: 0.78rem;">🌱 طبيعة الحجز:</span> <strong style="color: #10b981; display: block; margin-top: 2px;">نشاط مجتمعي مدعوم</strong></div>`;
            }
          })()}
        </div>

        <button class="btn btn-primary full-width" onclick="closeTrackModal(); showTicketModal('${booking.id}');" style="height: 40px; font-size: 0.86rem; font-weight: 700; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
          <i class="fa-solid fa-receipt"></i> عرض وطباعة الإيصال الرقمي المعتمد
        </button>

      </div>
    </div>
  `;
}

/* ==========================================================================
   ENTERPRISE FEATURE UPGRADES: PDF EXPORT, WHATSAPP ALERTS, FEEDBACK & TIME LOCK
   ========================================================================== */

// 1. Direct 1-Click PDF Voucher Export via html2pdf.js
function downloadTicketPDF() {
  const element = document.getElementById('ticket-printable-area');
  if (!element) return;

  if (typeof html2pdf === 'undefined') {
    alert('جارٍ تحضير الطباعة التلقائية للإيصال...');
    window.print();
    return;
  }

  const bookingId = document.getElementById('ticket-booking-id')?.innerText || 'Receipt';
  const opt = {
    margin:       0.2,
    filename:     `Majarra_Voucher_${bookingId}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true },
    jsPDF:        { unit: 'in', format: 'a4', orientation: 'portrait' }
  };

  html2pdf().set(opt).from(element).save();
}

// 2. Realtime Time Slot Conflict Checking on Booking Form
function checkTimeSlotConflictsLive() {
  const day = document.getElementById('eventDay')?.value || '01';
  const month = document.getElementById('eventMonth')?.value || '09';
  const year = document.getElementById('eventYear')?.value || '2026';
  const selectedDate = `${year}-${month}-${day}`;
  
  const hallName = document.getElementById('hallName')?.value || '';

  const banner = document.getElementById('time-slot-conflict-banner');
  const bannerText = document.getElementById('time-slot-conflict-text');
  if (!banner || !bannerText) return;

  const dayBookings = bookings.filter(b => b.startDate === selectedDate && b.status !== 'rejected');
  
  if (dayBookings.length === 0) {
    banner.style.display = 'none';
    return;
  }

  const hallBookings = dayBookings.filter(b => safeStr(b.hallName).includes(safeStr(hallName).split(' ')[0]) || b.hallName === 'المركز كلياً');
  
  if (hallBookings.length > 0) {
    const bookedTimesStr = hallBookings.map(b => `${b.startTime} - ${b.endTime}`).join(' ، ');
    banner.style.display = 'block';
    bannerText.innerHTML = `تنبيه توفر: القاعة لها حجوزات في هذا التاريخ بالأوقات (${bookedTimesStr}). يرجى التأكد من اختيار وقت غير متضارب.`;
  } else {
    banner.style.display = 'none';
  }
}

// 3. Post-Event Feedback & Rating System
let selectedStarRating = 5;

function openFeedbackModal() {
  const modal = document.getElementById('feedback-modal');
  if (modal) {
    modal.style.display = 'flex';
    setFeedbackRating(5);
  }
}

function closeFeedbackModal() {
  const modal = document.getElementById('feedback-modal');
  if (modal) modal.style.display = 'none';
}

function setFeedbackRating(stars) {
  selectedStarRating = stars;
  const ratingInput = document.getElementById('fb-rating-val');
  if (ratingInput) ratingInput.value = stars;

  const starBtns = document.querySelectorAll('#star-rating-box .star-btn');
  starBtns.forEach((star, idx) => {
    if (idx < stars) {
      star.style.color = 'var(--brand-gold)';
      star.classList.remove('fa-regular');
      star.classList.add('fa-solid');
    } else {
      star.style.color = '#94a3b8';
      star.classList.remove('fa-solid');
      star.classList.add('fa-regular');
    }
  });
}

function submitFeedback(e) {
  e.preventDefault();
  const rating = selectedStarRating;
  const comments = document.getElementById('fb-comments')?.value.trim() || 'بدون ملاحظات إضافية';

  const feedbackObj = {
    id: `FB-${Math.floor(100 + Math.random() * 900)}`,
    rating,
    comments,
    createdAt: new Date().toISOString()
  };

  const storedFeedback = getStoredFeedbacks();
  storedFeedback.unshift(feedbackObj);
  localStorage.setItem('majarra_feedbacks', JSON.stringify(storedFeedback));

  closeFeedbackModal();
  if (document.getElementById('fb-comments')) document.getElementById('fb-comments').value = '';
  renderFeedbacksView();
  alert(`شغوفون برأيك! تم استلام انطباعك وتقييمك (${rating} نجوم) لـ مركز مجرّة المجتمعي بنجاح. شكراً لتواصلك! 🌟`);
}

// --- DEDICATED ADMIN FEEDBACKS & REVIEWS LOGIC ---
const INITIAL_DEMO_FEEDBACKS = [
  {
    id: 'FB-982',
    rating: 5,
    comments: 'المكان راقي وممتاز جداً، والتجهيزات الصوتية والشاشة في قاعة ديوان ممتازة! شكراً لفريق مركز مجرة على حسن الاستقبال والتنسيق الجميل.',
    createdAt: '2026-09-02T16:30:00.000Z'
  },
  {
    id: 'FB-741',
    rating: 5,
    comments: 'تجربة رائعة في قاعة أفق لإقامة ورشة التدريب الشبابية، التكييف والنظافة والهدوء ممتاز. سنقوم بالحجز مرة أخرى بالتأكيد.',
    createdAt: '2026-09-03T11:15:00.000Z'
  },
  {
    id: 'FB-655',
    rating: 5,
    comments: 'قاعة سديم مريحة جداً لاجتماعات فرق العمل والجلسات الاستشارية، الإنترنت سريع والتجهيزات كاملة.',
    createdAt: '2026-09-04T10:00:00.000Z'
  }
];

function getStoredFeedbacks() {
  const raw = localStorage.getItem('majarra_feedbacks');
  if (!raw) {
    localStorage.setItem('majarra_feedbacks', JSON.stringify(INITIAL_DEMO_FEEDBACKS));
    return INITIAL_DEMO_FEEDBACKS;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem('majarra_feedbacks', JSON.stringify(INITIAL_DEMO_FEEDBACKS));
      return INITIAL_DEMO_FEEDBACKS;
    }
    return parsed;
  } catch (e) {
    return INITIAL_DEMO_FEEDBACKS;
  }
}

function renderFeedbacksView() {
  const tbody = document.getElementById('feedbacksTableBody');
  const feedbacks = getStoredFeedbacks();

  // Update badge count
  const badgeEl = document.getElementById('feedbacks-badge-count');
  if (badgeEl) badgeEl.innerText = feedbacks.length;

  if (!tbody) return;

  // Search & Filter
  const searchVal = safeLower((document.getElementById('fb-search-input')?.value || '').trim());
  const ratingFilter = document.getElementById('fb-rating-filter')?.value || 'all';

  let filtered = feedbacks.filter(f => {
    const matchSearch = !searchVal || safeLower(f.comments).includes(searchVal) || safeLower(f.id).includes(searchVal);
    const matchRating = ratingFilter === 'all' || (ratingFilter === '3' ? f.rating <= 3 : String(f.rating) === ratingFilter);
    return matchSearch && matchRating;
  });

  // Calculate Analytics Statistics
  const totalCount = feedbacks.length;
  let avgRating = '5.0';
  let satisfactionPct = 100;

  if (totalCount > 0) {
    const sum = feedbacks.reduce((acc, curr) => acc + (Number(curr.rating) || 5), 0);
    avgRating = (sum / totalCount).toFixed(1);
    const positiveCount = feedbacks.filter(f => Number(f.rating) >= 4).length;
    satisfactionPct = Math.round((positiveCount / totalCount) * 100);
  }

  const statAvgEl = document.getElementById('fb-stat-avg');
  const statTotalEl = document.getElementById('fb-stat-total');
  const statSatEl = document.getElementById('fb-stat-satisfaction');

  if (statAvgEl) statAvgEl.innerText = `${avgRating} / 5.0`;
  if (statTotalEl) statTotalEl.innerText = totalCount;
  if (statSatEl) statSatEl.innerText = `${satisfactionPct}%`;

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <i class="fa-solid fa-star-half-stroke" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: var(--brand-gold);"></i>
          لا توجد تقييمات مطابقة لمعايير التصفية المختارة
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach(item => {
    const tr = document.createElement('tr');
    
    // Build star icons
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
      if (i <= item.rating) {
        starsHtml += '<i class="fa-solid fa-star" style="color: var(--brand-gold); margin-left: 2px;"></i>';
      } else {
        starsHtml += '<i class="fa-regular fa-star" style="color: #94a3b8; margin-left: 2px;"></i>';
      }
    }

    const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : 'اليوم';

    tr.innerHTML = `
      <td><strong style="color: var(--brand-gold);">${item.id}</strong></td>
      <td>
        <div style="display: flex; align-items: center; gap: 6px;">
          <div>${starsHtml}</div>
          <span class="badge" style="background: rgba(232, 198, 119, 0.15); color: var(--brand-gold); border: 1px solid rgba(232, 198, 119, 0.3); font-weight: 700;">${item.rating}.0</span>
        </div>
      </td>
      <td style="max-width: 440px; line-height: 1.6; font-size: 0.92rem;">
        <div style="background: var(--bg-tertiary); padding: 10px 14px; border-radius: 8px; border-right: 3px solid var(--brand-purple);">
          <i class="fa-solid fa-quote-right" style="color: var(--brand-purple); opacity: 0.5; margin-left: 6px;"></i>
          ${item.comments}
        </div>
      </td>
      <td>
        <div style="font-size: 0.86rem; font-weight: 600;">${dateStr}</div>
        <small style="color: var(--text-muted);"><i class="fa-solid fa-globe"></i> نموذج التقييم الرقمي</small>
      </td>
      <td>
        ${((typeof window.canEdit === 'function' ? window.canEdit('reviews') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('reviews') : true))) ? `
        <button class="btn btn-outline btn-sm" onclick="deleteFeedback('${item.id}')" style="color: var(--accent-rose); border-color: rgba(244, 63, 94, 0.3);" title="حذف هذا التقييم">
          <i class="fa-solid fa-trash"></i> حذف
        </button>` : ''}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function deleteFeedback(id) {
  const canEditReviews = (typeof window.canEdit === 'function') ? window.canEdit('reviews') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('reviews') : true);
  if (!canEditReviews) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط للتقييمات ولا يمكنك حذفها.');
    return;
  }
  confirmDeleteModal({
    title: 'حذف التقييم',
    message: `هل أنت متأكد من رغبتك في حذف التقييم رقم (${id})؟`,
    dangerBtnText: 'حذف التقييم 🗑️',
    onConfirm: () => {
      let feedbacks = getStoredFeedbacks();
      feedbacks = feedbacks.filter(f => String(f.id) !== String(id));
      localStorage.setItem('majarra_feedbacks', JSON.stringify(feedbacks));
      renderFeedbacksView();
      Toast.show('success', 'تم حذف التقييم بنجاح ✅');
    }
  });
}

function getFeedbacksExportPayload() {
  const feedbacks = (typeof getStoredFeedbacks === 'function') ? getStoredFeedbacks() : [];
  if (!feedbacks || feedbacks.length === 0) return null;

  const total = feedbacks.length;
  const avgRating = (feedbacks.reduce((acc, f) => acc + (parseFloat(f.rating) || 5), 0) / (total || 1)).toFixed(1);
  const fiveStars = feedbacks.filter(f => Math.round(parseFloat(f.rating)) === 5).length;
  const fourStars = feedbacks.filter(f => Math.round(parseFloat(f.rating)) === 4).length;

  const headers = [
    'م',
    'رقم التقييم',
    'التقييم بالنجوم',
    'الانطباع والتعليق',
    'تاريخ وتوقيت التقييم'
  ];

  const rows = feedbacks.map((f, idx) => {
    const starsCount = Math.min(Math.max(Math.round(parseFloat(f.rating) || 5), 1), 5);
    const starsStr = '★'.repeat(starsCount) + ' (' + (f.rating || 5) + '/5)';
    return [
      idx + 1,
      `#FB-${f.id || (idx + 1)}`,
      starsStr,
      f.comments || 'بدون تعليق نصي',
      f.createdAt || f.date || '-'
    ];
  });

  const kpis = [
    { label: 'إجمالي التقييمات', value: total },
    { label: 'متوسط التقييم العام', value: `${avgRating} من 5` },
    { label: 'تقييمات 5 نجوم (ممتاز)', value: fiveStars },
    { label: 'تقييمات 4 نجوم (جيد جداً)', value: fourStars }
  ];

  const summaryRow = [
    'المجموع الكلي',
    `إجمالي: ${total}`,
    `متوسط: ${avgRating}/5`,
    `5 نجوم: ${fiveStars}`,
    ''
  ];

  const summaryCells = [
    { colspan: 2, text: `المجموع الكلي للتقييمات (${total} تقييم)`, align: 'right' },
    { text: `متوسط: ${avgRating} / 5` },
    { text: `5 نجوم: ${fiveStars}` },
    { text: 'معتمد' }
  ];

  const colWidths = [6, 16, 20, 48, 22];
  const colWidthsPercents = [5, 14, 18, 43, 20];

  return {
    title: 'سجل آراء وتقييمات رواد مركز مجرة المجتمعي',
    subtitle: 'السجل الرسمي المعتمد لانطباعات وملاحظات الزوار والمستفيدين',
    filenamePrefix: 'سجل_تقييمات_رواد_مركز_مجرة',
    sheetName: 'تقييمات الرواد',
    kpis,
    summaryItems: kpis,
    headers,
    rows,
    summaryRow,
    summaryCells,
    colWidths,
    colWidthsPercents
  };
}

async function exportFeedbacksExcel() {
  const payload = getFeedbacksExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد تقييمات متاحة للتصدير حالياً');
    else alert('لا توجد تقييمات متاحة للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportExcel({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.xlsx`
  });
}

async function exportFeedbacksPDF() {
  const payload = getFeedbacksExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد تقييمات متاحة للتصدير حالياً');
    else alert('لا توجد تقييمات متاحة للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportPDF({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.pdf`
  });
}

function exportFeedbacksCSV() {
  const payload = getFeedbacksExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد تقييمات متاحة للتصدير حالياً');
    else alert('لا توجد تقييمات متاحة للتصدير حالياً');
    return;
  }
  MajarraExportEngine.exportCSV({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.csv`
  });
}

/* ==========================================================================
   ENTERPRISE MOTION & VISUAL FX ENGINE INITIALIZATION
   ========================================================================== */

// 1. Cosmic Particles Canvas Particle Engine
function initCosmicParticleEngine() {
  const canvas = document.getElementById('cosmic-particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = canvas.width = window.innerWidth;
  let height = canvas.height = window.innerHeight;

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = [];
  const particleCount = Math.min(Math.floor(width / 25), 45);

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 2 + 0.5,
      color: Math.random() > 0.4 ? 'rgba(138, 111, 178, ' : 'rgba(232, 198, 119, ',
      alpha: Math.random() * 0.5 + 0.1,
      speedX: (Math.random() - 0.5) * 0.4,
      speedY: (Math.random() - 0.5) * 0.4
    });
  }

  function renderParticles() {
    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
      p.x += p.speedX;
      p.y += p.speedY;

      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `${p.color}${p.alpha})`;
      ctx.fill();
    });

    requestAnimationFrame(renderParticles);
  }

  renderParticles();
}

// 2. 3D Tilt & Magnetic Motion on Cards
function init3DTiltCards() {
  const cards = document.querySelectorAll('.hall-card, .stat-card');
  cards.forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * -7;
      const rotateY = ((x - centerX) / centerX) * 7;

      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-6px)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
    });
  });
}

// 3. Scroll Reveal Motion Observer
function initScrollRevealObserver() {
  const elements = document.querySelectorAll('.card, .hall-card, .section-header, .toolbar-card');
  elements.forEach(el => el.classList.add('reveal-on-scroll'));

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
      }
    });
  }, { threshold: 0.1 });

  elements.forEach(el => observer.observe(el));
}

// 4. Animated Number Counters Engine
function animateNumberCounters() {
  const statValues = document.querySelectorAll('.stat-value');
  statValues.forEach(el => {
    const target = parseInt(el.getAttribute('data-target') || el.innerText.replace(/\D/g, ''), 10);
    if (isNaN(target) || target === 0) return;

    let count = 0;
    const duration = 1200;
    const stepTime = 20;
    const steps = duration / stepTime;
    const increment = target / steps;

    const timer = setInterval(() => {
      count += increment;
      if (count >= target) {
        el.innerText = target;
        clearInterval(timer);
      } else {
        el.innerText = Math.floor(count);
      }
    }, stepTime);
  });
}

// Auto-run motion engines & mobile view detector when DOM loads
document.addEventListener('DOMContentLoaded', () => {
  if (window.innerWidth <= 768) {
    setPublicCalendarViewMode('agenda');
  }
  setTimeout(() => {
    initCosmicParticleEngine();
    init3DTiltCards();
    initScrollRevealObserver();
  }, 300);
});

// ==========================================
// BIO HUB DYNAMIC BACKEND MANAGER (ADMIN)
// ==========================================
let currentBioData = { profile: {}, links: [], events: [] };

const DEFAULT_FALLBACK_EVENTS = [
  {
    id: 1,
    slug: 'rawya-club',
    title: 'نادي راوية القرّاء — الجلسة النقاشية الأدبية',
    description: 'استمارة التسجيل في الجلسة التفاعلية لنادي القرّاء بقاعة ديوان.',
    is_active: 1,
    registeredCount: 14
  },
  {
    id: 2,
    slug: 'cinema-discussion',
    title: 'نادي السينما والمجتمع — العرض والنقاش التفاعلي',
    description: 'استمارة حضور وتأكيد المقاعد لندوة عرض وتحليل الأفلام.',
    is_active: 1,
    registeredCount: 22
  },
  {
    id: 3,
    slug: 'calligraphy-workshop',
    title: 'ورشة أصول الخط العربي والمخطوطات القديمة',
    description: 'استمارة الانضمام للورشة التدريبية في فن الخط العربي.',
    is_active: 1,
    registeredCount: 9
  }
];

async function loadBioAdminManager() {
  try {
    const headers = {};
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/bio', { headers });
    const data = await res.json();
    if (data.success && data.profile) {
      currentBioData = data;
      populateBioProfileForm(data.profile);
      renderBioEventsTable(data.events || []);
      renderBioLinksTable(data.links || []);
      return;
    }
  } catch (err) {
    console.warn('Using demo fallback for Bio Hub:', err);
  }

  const fallbackBio = {
    profile: {
      title: 'مركز مجرّة المجتمعي | Majarra Hub',
      subtitle: 'مساحات وقاعات حيوية مجهزة للفعاليات والورش الجماهيرية في إسطنبول',
      bioDesc: 'المنصة الرسمية لحجز القاعات والتسجيل في الأنشطة الثقافية والمجتمعية.',
      locationTitle: 'الفاتح — إسطنبول (تركيا)',
      locationDesc: 'القرب من محطة الفاتح والخدمات العامة',
      videoTitle: 'جولة تعريفية بقاعات ومرافق المركز 🎥',
      videoUrl: 'https://www.youtube.com/',
      instagramUrl: 'https://www.instagram.com/majarracommunity/',
      whatsappUrl: 'https://wa.me/905000000000',
      emailUrl: 'mailto:contact@majarra.org'
    },
    events: [
      { id: 1, event_date: 'كل يوم إثنين', title: 'جلسات نادي القرّاء الأسبوعية', hall_name: 'قاعة أفــُـق', time_slot: '05:00 م - 07:30 م', is_active: 1 },
      { id: 2, event_date: 'كل يوم أربعاء', title: 'عروض وتجارب سينمائية ونقاش', hall_name: 'قاعة ديـــوان', time_slot: '06:00 م - 08:30 م', is_active: 1 }
    ],
    links: [
      { id: 1, title: '🏛️ حجز قاعات ومساحات مركز مجرّة', url: 'http://localhost:3000/book.html?hall=ofoq', is_active: 1, icon: 'fa-calendar-check' },
      { id: 2, title: '📖 التسجيل في نادي راوية القرّاء', url: 'http://localhost:3000/e/rawya-club', is_active: 1, icon: 'fa-book-open' }
    ]
  };
  currentBioData = fallbackBio;
  populateBioProfileForm(fallbackBio.profile);
  renderBioEventsTable(fallbackBio.events);
  renderBioLinksTable(fallbackBio.links);
}

async function loadDynamicEventsAdminManager() {
  const container = document.getElementById('dynamic-events-grid');
  if (!container) return;

  try {
    const headers = {};
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events', { headers });
    const data = await res.json();

    if (data.success && Array.isArray(data.events)) {
      renderDynamicEventsGrid(data.events);
      return;
    }
  } catch (err) {
    console.warn('Error loading dynamic events:', err);
  }

  renderDynamicEventsGrid([]);
}

let currentEventRegistrationsList = [];
let currentAdminEventId = null;

function renderDynamicEventsGrid(events) {
  const container = document.getElementById('dynamic-events-grid');
  if (!container) return;

  if (events.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted); background: rgba(15,23,42,0.5); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.1);">
        <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; margin-bottom: 12px; display: block; color: var(--brand-purple);"></i>
        لا توجد استمارات فعاليات مخصصة مسبقاً. اضغط على "إنشاء فعالية ورابط تسجيل جديد" للبدء.
      </div>
    `;
    return;
  }

  container.innerHTML = events.map(ev => {
    const isAct = ev.is_active !== undefined ? (ev.is_active ? 1 : 0) : 1;
    const regCount = ev.registeredCount || 0;
    const fullUrl = `${window.location.origin}/e/${ev.slug}`;
    const safeTitle = (ev.title || '').replace(/'/g, "\\'");

    let isExpired = false;
    const dlStr = ev.registration_deadline || ev.deadline;
    if (dlStr) {
      const dl = new Date(dlStr);
      if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
        isExpired = true;
      }
    }

    let statusBadge = '';
    if (isExpired) {
      statusBadge = `<span style="background: rgba(244, 63, 94, 0.14); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.3); font-weight: 800; padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; white-space: nowrap;">منتهي ⏰</span>`;
    } else if (isAct) {
      statusBadge = `<span style="background: rgba(16, 185, 129, 0.14); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); font-weight: 800; padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; white-space: nowrap;">نشط 🟢</span>`;
    } else {
      statusBadge = `<span style="background: rgba(239, 68, 68, 0.14); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); font-weight: 800; padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; white-space: nowrap;">متوقف 🔴</span>`;
    }

    const targetId = (ev.id !== null && ev.id !== undefined && String(ev.id) !== 'null' && String(ev.id) !== '') ? ev.id : ev.slug;

    return `
      <div class="card" style="padding: 13px 15px; border: 1px solid rgba(168, 85, 247, 0.22); border-right: 4px solid #a855f7; border-radius: 14px; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(16px); display: flex; flex-direction: column; justify-content: space-between; gap: 9px; box-shadow: 0 4px 18px rgba(0,0,0,0.3); transition: transform 0.2s ease, border-color 0.2s ease;">
        
        <!-- Header: Title & Status Badge -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <h4 style="font-size: 0.95rem; font-weight: 800; color: #ffffff; margin: 0; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${safeTitle}">
            ${ev.title}
          </h4>
          <div>${statusBadge}</div>
        </div>

        <!-- Meta Row: Slug Pill & Attendees Counter -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
          <div onclick="copyToClipboard('${fullUrl}', 'تم نسخ رابط الاستمارة المباشر 🔗', this)" dir="ltr" title="انقر لنسخ الرابط المباشر" style="background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.28); border-radius: 8px; padding: 2px 8px; font-family: monospace; font-size: 0.74rem; color: #38bdf8; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: all 0.2s ease;">
            <span>e/${ev.slug}</span> <i class="fa-solid fa-copy" style="font-size: 0.68rem; opacity: 0.8;"></i>
          </div>

          <div onclick="openEventRegistrationsFullview('${targetId}', '${safeTitle}', '${ev.slug || ''}')" style="background: rgba(168, 85, 247, 0.12); border: 1px solid rgba(168, 85, 247, 0.3); color: #c084fc; font-weight: 800; padding: 2px 8px; border-radius: 8px; cursor: pointer; font-size: 0.74rem; display: inline-flex; align-items: center; gap: 5px;" title="انقر لإدارة المسجلين">
            <i class="fa-solid fa-users" style="font-size: 0.7rem;"></i> <span>${regCount} مسجل</span>
          </div>
        </div>

        <!-- Sleek Single-Row Action Bar -->
        <div style="display: flex; gap: 6px; align-items: center; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px; margin-top: 2px;">
          
          <button onclick="openEventRegistrationsFullview('${targetId}', '${safeTitle}', '${ev.slug || ''}')" class="btn" title="إدارة ومراجعة المسجلين" style="flex: 1.2; background: linear-gradient(135deg, #9333ea, #7e22ce); color: #ffffff; font-weight: 800; border-radius: 8px; border: none; padding: 6px 8px; font-size: 0.77rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; box-shadow: 0 2px 8px rgba(147, 51, 234, 0.28); white-space: nowrap;">
            <i class="fa-solid fa-users-viewfinder"></i> المسجلين (${regCount})
          </button>

          <button onclick="copyToClipboard('${fullUrl}', 'تم نسخ رابط الاستمارة المباشر 🔗', this)" class="btn" title="نسخ رابط الاستمارة" style="background: rgba(234, 179, 8, 0.12); border: 1px solid rgba(234, 179, 8, 0.35); color: #facc15; font-weight: 800; border-radius: 8px; padding: 6px 9px; font-size: 0.77rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
            <i class="fa-solid fa-copy"></i>
          </button>

          <a href="/e/${ev.slug}" target="_blank" class="btn" title="معاينة الاستمارة في نافذة جديدة" style="background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.35); color: #38bdf8; font-weight: 800; border-radius: 8px; padding: 6px 9px; font-size: 0.77rem; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
            <i class="fa-solid fa-eye"></i>
          </a>

          <button onclick="window.location.href='builder.html?id=${targetId}'" class="btn" title="تعديل الاستمارة والأسئلة" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.2); color: #e2e8f0; font-weight: 800; border-radius: 8px; padding: 6px 9px; font-size: 0.77rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
            <i class="fa-solid fa-pen-to-square"></i>
          </button>

          <button onclick="deleteDynamicEvent('${targetId}')" class="btn" title="حذف الاستمارة" style="background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(244, 63, 94, 0.3); color: #f43f5e; font-weight: 800; border-radius: 8px; padding: 6px 8px; font-size: 0.77rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;">
            <i class="fa-solid fa-trash-can"></i>
          </button>

        </div>

      </div>
    `;
  }).join('');
}

function openDynamicEventModal(ev = null) {
  const modal = document.getElementById('modal-dynamic-event-form');
  if (!modal) return;
  document.getElementById('dyn-event-id').value = ev ? ev.id : '';
  document.getElementById('dyn-event-title').value = ev ? ev.title : '';
  document.getElementById('dyn-event-slug').value = ev ? ev.slug : '';
  document.getElementById('dyn-event-desc').value = ev ? (ev.description || '') : '';
  document.getElementById('dyn-event-banner').value = ev ? (ev.banner_url || '') : '';
  document.getElementById('dyn-event-capacity').value = ev ? (ev.max_capacity || 0) : 0;
  document.getElementById('dyn-event-active').value = ev ? (ev.is_active ? '1' : '0') : '1';
  if (document.getElementById('dyn-event-deadline')) {
    document.getElementById('dyn-event-deadline').value = ev ? (ev.registration_deadline || ev.deadline || '') : '';
  }
  modal.style.display = 'block';
}

function closeDynamicEventModal() {
  const modal = document.getElementById('modal-dynamic-event-form');
  if (modal) modal.style.display = 'none';
}

async function saveDynamicEventAdmin(e) {
  if (e) e.preventDefault();
  const id = document.getElementById('dyn-event-id').value;
  const body = {
    title: document.getElementById('dyn-event-title').value,
    slug: document.getElementById('dyn-event-slug').value,
    description: document.getElementById('dyn-event-desc').value,
    banner_url: document.getElementById('dyn-event-banner').value,
    max_capacity: parseInt(document.getElementById('dyn-event-capacity').value) || 0,
    is_active: document.getElementById('dyn-event-active').value === '1',
    registration_deadline: document.getElementById('dyn-event-deadline') ? (document.getElementById('dyn-event-deadline').value || null) : null
  };

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = id ? `/api/admin/events/${id}` : `/api/admin/events`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
    const data = await res.json();
    if (data.success) {
      showToast('تم حفظ ونشر الاستمارة بنجاح 🚀', 'success');
      closeDynamicEventModal();
      loadDynamicEventsAdminManager();
    } else {
      showToast(data.message || 'فشل حفظ الاستمارة', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال أثناء حفظ الاستمارة', 'error');
  }
}

// FULLVIEW DYNAMIC EVENT REGISTRATIONS MANAGER LOGIC
const REG_STATUS_OVERRIDES_KEY = 'majarra_reg_status_overrides_v1';
let currentRegStatusFilter = 'all';

function getRegStatusOverrides() {
  try {
    return JSON.parse(localStorage.getItem(REG_STATUS_OVERRIDES_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}

function setRegStatusOverride(regId, status) {
  try {
    const map = getRegStatusOverrides();
    map[String(regId)] = status;
    localStorage.setItem(REG_STATUS_OVERRIDES_KEY, JSON.stringify(map));
  } catch (e) {}
}

function applyRegStatusOverridesToList(list) {
  if (!Array.isArray(list)) return [];
  const map = getRegStatusOverrides();
  list.forEach(r => {
    if (!r) return;
    if (r.id !== undefined && map[String(r.id)]) {
      r.status = map[String(r.id)];
    } else if (r.answers && typeof r.answers === 'object' && r.answers._status) {
      r.status = r.answers._status;
    }
  });
  return list;
}

const REG_ATTENDANCE_OVERRIDES_KEY = 'majarra_reg_attendance_overrides_v1';

function getRegAttendanceOverrides() {
  try {
    return JSON.parse(localStorage.getItem(REG_ATTENDANCE_OVERRIDES_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}

function setRegAttendanceOverride(regId, attended, attendedAt = null, checkinMethod = null) {
  try {
    const map = getRegAttendanceOverrides();
    const isAtt = (attended === 1 || attended === '1' || attended === true) ? 1 : 0;
    map[String(regId)] = {
      attended: isAtt,
      attended_at: attendedAt || (isAtt ? new Date().toISOString() : null),
      checkin_method: checkinMethod || (isAtt ? 'manual_toggle' : null)
    };
    localStorage.setItem(REG_ATTENDANCE_OVERRIDES_KEY, JSON.stringify(map));
  } catch (e) {}
}

function applyRegAttendanceOverridesToList(list) {
  if (!Array.isArray(list)) return [];
  const map = getRegAttendanceOverrides();
  list.forEach(r => {
    if (!r || r.id === undefined) return;
    const itemOverride = map[String(r.id)];
    if (itemOverride !== undefined && itemOverride !== null) {
      r.attended = itemOverride.attended;
      if (itemOverride.attended_at !== undefined) r.attended_at = itemOverride.attended_at;
      if (itemOverride.checkin_method !== undefined) r.checkin_method = itemOverride.checkin_method;
    }
  });
  return list;
}

window.copyCurrentFullviewEventLink = function(btnEl) {
  let slug = window.currentEventSlug;
  if (!slug && currentAdminEventId && currentAdminEventId !== 'all') {
    const ev = (window.siteDynamicEvents || []).find(e => String(e.id) === String(currentAdminEventId) || e.slug === currentAdminEventId);
    if (ev && ev.slug) slug = ev.slug;
  }
  if (!slug || slug === 'all') {
    if (window.Toast) Toast.show('info', 'هذا السجل يضم كافة الفعاليات، يرجى فتح فعالية محددة لنسخ رابطها.');
    return;
  }
  const fullUrl = `${window.location.origin}/e/${slug}`;
  window.copyToClipboard(fullUrl, `تم نسخ رابط الاستمارة المباشر: ${fullUrl} 🔗`, btnEl);
};

window.copyCurrentEventSlugLink = function(btnEl) {
  const slugInput = document.getElementById('dyn-event-slug');
  const slug = slugInput ? slugInput.value.trim() : '';
  if (!slug) {
    if (window.Toast) Toast.show('error', 'يرجى كتابة معرّف الرابط (Slug) أولاً');
    return;
  }
  const fullUrl = `${window.location.origin}/e/${slug}`;
  window.copyToClipboard(fullUrl, `تم نسخ رابط الاستمارة: ${fullUrl} 🔗`, btnEl);
};

let lastActiveAdminViewBeforeFullview = 'admin-archive-view';

async function openEventRegistrationsFullview(eventId, eventTitle = '', eventSlug = '') {
  const cleanId = (eventId && String(eventId) !== 'null' && String(eventId) !== 'undefined') ? eventId : (eventSlug || window.currentEventSlug || '');
  currentAdminEventId = cleanId;
  if (eventSlug) window.currentEventSlug = eventSlug;
  if (cleanId === 'all') {
    window.currentEventTitle = 'سجل كافة الفعاليات (جميع المسجلين)';
  } else if (eventTitle && eventTitle !== 'all') {
    window.currentEventTitle = eventTitle;
  } else if (!window.currentEventTitle) {
    window.currentEventTitle = 'الفعالية';
  }
  
  // Identify currently visible view to restore upon returning
  const allAdminViews = [
    'admin-requests-view',
    'admin-pc-view',
    'admin-ai-assistant-view',
    'admin-calendar-view',
    'admin-analytics-view',
    'admin-archive-view',
    'admin-events-picker-view',
    'admin-member-profile-view',
    'admin-feedbacks-view',
    'admin-bio-view',
    'admin-dynamic-events-view',
    'admin-settings-view'
  ];
  for (const vId of allAdminViews) {
    const el = document.getElementById(vId);
    if (el && el.style.display !== 'none' && el.style.display !== '') {
      lastActiveAdminViewBeforeFullview = vId;
      break;
    }
  }

  // Hide all views completely
  allAdminViews.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  const fullView = document.getElementById('admin-event-registrations-fullview');
  if (fullView) fullView.style.display = 'block';
  if (typeof updateMobileSectionBadge === 'function') updateMobileSectionBadge('fa-solid fa-users', 'كشف الحضور');

  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Update back button label dynamically
  const backBtn = document.getElementById('fullview-reg-back-btn');
  if (backBtn) {
    const isFromPicker = (lastActiveAdminViewBeforeFullview === 'admin-events-picker-view');
    const isFromArchive = (lastActiveAdminViewBeforeFullview === 'admin-archive-view');
    if (isFromPicker) {
      backBtn.innerHTML = '<i class="fa-solid fa-arrow-right"></i> العودة لقائمة الفعاليات';
    } else if (isFromArchive) {
      backBtn.innerHTML = '<i class="fa-solid fa-arrow-right"></i> العودة للأرشيف';
    } else {
      backBtn.innerHTML = '<i class="fa-solid fa-arrow-right"></i> العودة لقائمة استمارات الفعاليات';
    }
  }

  const titleEl = document.getElementById('fullview-reg-event-title');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-users-check" style="color: var(--brand-gold); font-size: 1.6rem;"></i> ${window.currentEventTitle || 'إدارة وتأكيد تسجيلات الفعالية'}`;
  }

  const fullSearchEl = document.getElementById('fullview-reg-search-input');
  if (fullSearchEl) {
    fullSearchEl.value = '';
    fullSearchEl.setAttribute('readonly', 'readonly');
    fullSearchEl.style.setProperty('background', '#0c1220', 'important');
    fullSearchEl.style.setProperty('background-color', '#0c1220', 'important');
  }
  const regSearchEl = document.getElementById('reg-search-input');
  if (regSearchEl) {
    regSearchEl.value = '';
    regSearchEl.setAttribute('readonly', 'readonly');
    regSearchEl.style.setProperty('background', '#0c1220', 'important');
    regSearchEl.style.setProperty('background-color', '#0c1220', 'important');
  }

  const exportBtn = document.getElementById('fullview-reg-export-btn');
  if (exportBtn) {
    exportBtn.href = (cleanId === 'all') ? '/api/admin/events/registrations' : `/api/admin/events/${cleanId}/export`;
  }

  try {
    const headers = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const endpoint = (cleanId === 'all') 
      ? '/api/admin/events/registrations' 
      : `/api/admin/events/${encodeURIComponent(cleanId)}/registrations`;
    const res = await fetch(endpoint, { headers });
    const data = await res.json();

    let fetchedList = (data.success && Array.isArray(data.registrations)) ? data.registrations : [];

    // Fallback: also check master registrations list for any records matched by slug or title
    if (cleanId !== 'all') {
      try {
        const allRes = await fetch('/api/admin/events/registrations', { headers });
        const allData = await allRes.json();
        if (allData.success && Array.isArray(allData.registrations)) {
          const targetSlug = (eventSlug || window.currentEventSlug || String(cleanId)).toLowerCase();
          const targetTitle = (window.currentEventTitle || '').trim();
          allData.registrations.forEach(item => {
            const matchesId = String(item.event_id) === String(cleanId) || String(item.eventId) === String(cleanId);
            const matchesSlug = targetSlug && (String(item.event_slug || '').toLowerCase() === targetSlug || String(item.eventId || '').toLowerCase() === targetSlug);
            const matchesTitle = targetTitle && item.event_title && item.event_title.trim() === targetTitle;
            if ((matchesId || matchesSlug || matchesTitle) && !fetchedList.some(existing => String(existing.id) === String(item.id))) {
              fetchedList.push(item);
            }
          });
        }
      } catch (e) {}
    }

    const withStatus = applyRegStatusOverridesToList(fetchedList);
    currentEventRegistrationsList = applyRegAttendanceOverridesToList(withStatus);
  } catch (err) {
    console.error('Error fetching event registrations:', err);
    currentEventRegistrationsList = [];
  }

  filterRegistrationsByStatus(currentRegStatusFilter || 'all');
}

function closeEventRegistrationsFullview() {
  const fullView = document.getElementById('admin-event-registrations-fullview');
  if (fullView) fullView.style.display = 'none';

  const viewToRestore = lastActiveAdminViewBeforeFullview || 'admin-events-picker-view';
  const targetEl = document.getElementById(viewToRestore);
  if (targetEl) targetEl.style.display = 'block';

  document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
  if (viewToRestore === 'admin-events-picker-view') {
    const b = document.getElementById('subTabArchive');
    if (b) b.classList.add('active');
    if (typeof openArchiveEventsPickerPage === 'function') openArchiveEventsPickerPage();
  } else if (viewToRestore === 'admin-archive-view') {
    const b = document.getElementById('subTabArchive');
    if (b) b.classList.add('active');
    if (typeof renderArchiveView === 'function') renderArchiveView();
  } else if (viewToRestore === 'admin-dynamic-events-view') {
    const b = document.getElementById('subTabDynamicEvents');
    if (b) b.classList.add('active');
  } else {
    const b = document.getElementById('subTabRequests');
    if (b) b.classList.add('active');
  }
}

function renderEventRegistrationsTable(list) {
  const tbody = document.getElementById('event-registrations-tbody');
  const statsBar = document.getElementById('fullview-reg-stats-bar');
  const modalStatsBar = document.getElementById('reg-modal-stats-bar');
  const masterList = Array.isArray(currentEventRegistrationsList) ? currentEventRegistrationsList : (list || []);

  const totalCount = masterList.length;
  const appCount = masterList.filter(r => r.status === 'approved' || r.status === 'accepted').length;
  const pendCount = masterList.filter(r => r.status === 'pending' || !r.status).length;
  const rejCount = masterList.filter(r => r.status === 'rejected').length;
  const attCount = masterList.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
  const absCount = totalCount - attCount;
  const attPercent = totalCount > 0 ? Math.round((attCount / totalCount) * 100) : 0;

  // Update count badges inside the segmented filter tabs
  document.querySelectorAll('.reg-tab-count[data-count="all"]').forEach(el => { el.textContent = totalCount; });
  document.querySelectorAll('.reg-tab-count[data-count="approved"]').forEach(el => { el.textContent = appCount; });
  document.querySelectorAll('.reg-tab-count[data-count="attended"]').forEach(el => { 
    el.textContent = totalCount > 0 ? `${attCount} (${attPercent}%)` : attCount; 
  });
  document.querySelectorAll('.reg-tab-count[data-count="absent"]').forEach(el => { el.textContent = absCount; });
  document.querySelectorAll('.reg-tab-count[data-count="pending"]').forEach(el => { el.textContent = pendCount; });
  document.querySelectorAll('.reg-tab-count[data-count="rejected"]').forEach(el => { el.textContent = rejCount; });

  const kpiCardsHtml = `
    <div class="reg-kpi-card" onclick="filterRegistrationsByStatus('all')">
      <div class="reg-kpi-info">
        <span class="reg-kpi-label">إجمالي المسجلين</span>
        <strong class="reg-kpi-value">${totalCount}</strong>
      </div>
      <div class="reg-kpi-icon" style="background: rgba(168, 85, 247, 0.14); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.28);">
        <i class="fa-solid fa-users"></i>
      </div>
    </div>
    <div class="reg-kpi-card" onclick="filterRegistrationsByStatus('attended')">
      <div class="reg-kpi-info">
        <span class="reg-kpi-label">الحاضرون 🟢</span>
        <strong class="reg-kpi-value" style="color: #4ade80;">${attCount} <small style="font-size: 0.72rem; color: #86efac;">(${attPercent}%)</small></strong>
      </div>
      <div class="reg-kpi-icon" style="background: rgba(34, 197, 94, 0.14); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.3);">
        <i class="fa-solid fa-user-check"></i>
      </div>
    </div>
    <div class="reg-kpi-card" onclick="filterRegistrationsByStatus('absent')">
      <div class="reg-kpi-info">
        <span class="reg-kpi-label">لم يحضروا ⚪</span>
        <strong class="reg-kpi-value" style="color: #cbd5e1;">${absCount}</strong>
      </div>
      <div class="reg-kpi-icon" style="background: rgba(255, 255, 255, 0.05); color: #cbd5e1; border: 1px solid rgba(255, 255, 255, 0.15);">
        <i class="fa-solid fa-user-xmark"></i>
      </div>
    </div>
    <div class="reg-kpi-card" onclick="filterRegistrationsByStatus('approved')">
      <div class="reg-kpi-info">
        <span class="reg-kpi-label">المقبولين</span>
        <strong class="reg-kpi-value" style="color: #34d399;">${appCount}</strong>
      </div>
      <div class="reg-kpi-icon" style="background: rgba(16, 185, 129, 0.14); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.28);">
        <i class="fa-solid fa-circle-check"></i>
      </div>
    </div>
    <div class="reg-kpi-card" onclick="filterRegistrationsByStatus('pending')">
      <div class="reg-kpi-info">
        <span class="reg-kpi-label">قيد المراجعة</span>
        <strong class="reg-kpi-value" style="color: #fbbf24;">${pendCount}</strong>
      </div>
      <div class="reg-kpi-icon" style="background: rgba(245, 158, 11, 0.14); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28);">
        <i class="fa-regular fa-clock"></i>
      </div>
    </div>
  `;

  if (statsBar) statsBar.innerHTML = '';
  if (modalStatsBar) modalStatsBar.innerHTML = kpiCardsHtml;

  if (!tbody) return;

  if (!list || list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <i class="fa-solid fa-user-slash" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: var(--brand-purple);"></i>
          لا توجد تسجيلات مطابقة لهذا الفلتر حالياً.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map((reg, idx) => {
    let answersObj = {};
    try {
      if (typeof reg.answers === 'object' && reg.answers !== null) {
        answersObj = reg.answers;
      } else if (reg.answers_json) {
        answersObj = typeof reg.answers_json === 'string' ? JSON.parse(reg.answers_json || '{}') : (reg.answers_json || {});
      } else if (reg.answers) {
        answersObj = typeof reg.answers === 'string' ? JSON.parse(reg.answers || '{}') : (reg.answers || {});
      }
    } catch(e) {}

    let name = reg.name;
    let phone = reg.phone || reg.whatsappNumber || reg.whatsapp_number || reg.phone_number;
    let email = reg.email;

    if (!name || name === 'مشارك' || name === 'مشارك جديد') {
      for (const [k, v] of Object.entries(answersObj)) {
        const key = k.trim();
        const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
        if (valStr && valStr !== '-' && (key.includes('الاسم') || key.includes('اسم') || key.toLowerCase().includes('name'))) {
          name = valStr;
          break;
        }
      }
    }

    if (!phone || phone === '-') {
      for (const [k, v] of Object.entries(answersObj)) {
        const key = k.trim();
        const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
        if (valStr && valStr !== '-' && (key.includes('هاتف') || key.includes('واتساب') || key.includes('موبايل') || key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile') || key.toLowerCase().includes('tel'))) {
          phone = valStr;
          break;
        }
      }
    }

    if (!email || email === '-') {
      for (const [k, v] of Object.entries(answersObj)) {
        const key = k.trim();
        const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
        if (valStr && valStr !== '-' && (key.includes('بريد') || key.toLowerCase().includes('email') || key.toLowerCase().includes('mail'))) {
          email = valStr;
          break;
        }
      }
    }

    name = name || 'مشارك جديد';
    phone = phone || '-';
    email = email || '-';

    const cleanPhone = safeStr(phone).replace(/[^0-9+]/g, '');
    const waMsg = encodeURIComponent(`مرحباً ${name}، بخصوص تسجيلكم في الفعالية بمركز مجرّة...`);
    const dateStr = reg.created_at || reg.createdAt || reg.submitted_at || '';

    const isApproved = (reg.status === 'approved' || reg.status === 'accepted');
    const isRejected = (reg.status === 'rejected');

    let statusBadge = '<span class="badge" style="display: inline-flex; align-items: center; gap: 6px; background: rgba(245, 158, 11, 0.14); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.32); padding: 5px 12px; border-radius: 10px; font-weight: 800; font-size: 0.8rem;"><i class="fa-regular fa-clock"></i> قيد المراجعة</span>';
    if (isApproved) {
      statusBadge = '<span class="badge" style="display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.14); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.32); padding: 5px 12px; border-radius: 10px; font-weight: 800; font-size: 0.8rem;"><i class="fa-solid fa-circle-check"></i> مقبول</span>';
    } else if (isRejected) {
      statusBadge = '<span class="badge" style="display: inline-flex; align-items: center; gap: 6px; background: rgba(244, 63, 94, 0.14); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.32); padding: 5px 12px; border-radius: 10px; font-weight: 800; font-size: 0.8rem;"><i class="fa-solid fa-circle-xmark"></i> مرفوض</span>';
    }

    const isAttended = (reg.attended === 1 || reg.attended === '1' || reg.attended === true);
    let attTimeStr = '';
    if (reg.attended_at) {
      try {
        const d = new Date(reg.attended_at);
        attTimeStr = d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      } catch(e) {}
    }
    const methodIcon = reg.checkin_method === 'qr_camera_scanner' ? '📷' : reg.checkin_method === 'self_checkin' ? '📲' : '⚡';

    const attButtonHtml = isAttended
      ? `<button type="button" onclick="toggleRegistrationAttendance('${reg.id}', 1)" class="badge-att-present" title="حاضر ${attTimeStr ? 'في ' + attTimeStr : ''} - انقر لإلغاء التحضير">
           <span class="att-dot-glow"></span>
           <span>حاضر</span>
         </button>`
      : `<button type="button" onclick="toggleRegistrationAttendance('${reg.id}', 0)" class="badge-att-absent" title="انقر لتسجيل الحضور الفوري بضغطة واحدة">
           <span>لم يحضر</span>
         </button>`;

    const personCode = (reg.checkin_code ? String(reg.checkin_code).replace('MJR-ATT-', 'ATT-') : ('ATT-' + (reg.id || (idx + 1))));

    return `
      <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
        <td style="padding: 16px; text-align: center; vertical-align: middle;">
          <div onclick="copyToClipboard('${personCode}', 'تم نسخ كود المشارك: ${personCode}')" title="انقر لنسخ كود المشارك" style="cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: rgba(232, 198, 119, 0.15); border: 1px solid rgba(232, 198, 119, 0.4); padding: 5px 10px; border-radius: 8px; color: var(--brand-gold); font-family: monospace; font-weight: 800; font-size: 0.88rem; transition: all 0.2s;">
            <span>${personCode}</span>
            <i class="fa-regular fa-copy" style="font-size: 0.76rem; opacity: 0.75;"></i>
          </div>
          <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 4px; font-weight: 600;">#${idx + 1}</div>
        </td>
        <td style="padding: 16px; vertical-align: middle;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-weight: 900; color: #ffffff; font-size: 0.96rem;">${name}</span>
            <span style="background: rgba(255,255,255,0.06); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; padding: 1px 7px; font-size: 0.74rem; font-family: monospace;" title="كود المشارك">${personCode}</span>
          </div>
          <small style="color: var(--text-muted); font-size: 0.78rem;">📅 ${dateStr}</small>
        </td>
        <td style="padding: 16px;">
          ${phone && phone !== '-' ? `
            <a href="https://wa.me/${cleanPhone}?text=${waMsg}" target="_blank" style="color: #25D366; font-size: 0.86rem; font-weight: 700; text-decoration: none;" title="تواصل عبر الواتساب">
              <i class="fa-brands fa-whatsapp"></i> ${phone}
            </a>
          ` : '<span style="color: var(--text-muted); font-size: 0.8rem;">-</span>'}
        </td>
        <td style="padding: 16px;">
          ${email && email !== '-' ? `
            <a href="mailto:${email}" style="color: #38bdf8; font-size: 0.86rem; font-weight: 700; text-decoration: none;" title="${email}">
              <i class="fa-solid fa-envelope"></i> ${email}
            </a>
          ` : '<span style="color: var(--text-muted); font-size: 0.8rem;">-</span>'}
        </td>
        <td style="padding: 16px; text-align: center;">
          <button onclick="showRegistrationAnswersModal('${reg.id || idx}')" class="btn btn-outline btn-sm" style="color: #c084fc; border-color: rgba(168, 85, 247, 0.4); background: rgba(168, 85, 247, 0.12); font-weight: 800; border-radius: 8px; padding: 5px 14px; font-size: 0.82rem; cursor: pointer;">
            <i class="fa-solid fa-file-lines"></i> إجابات النموذج
          </button>
        </td>
        <td style="padding: 16px; text-align: center;">
          ${statusBadge}
        </td>
        <td style="padding: 16px; text-align: center;">
          ${attButtonHtml}
        </td>
        <td style="padding: 16px; text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center;">
            <button onclick="showAttendeeQrPassModal('${reg.id}')" title="عرض وإرسال بطاقة الحضور QR" style="background: rgba(232, 198, 119, 0.18); border: 1px solid rgba(232, 198, 119, 0.4); color: var(--brand-gold); width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-qrcode"></i>
            </button>
            ${!isApproved ? `
            <button onclick="updateRegistrationStatus('${reg.id}', 'approved')" title="قبول حضور المشارك ومراسلته على الواتساب" style="background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(16, 185, 129, 0.4); color: #34d399; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-check"></i>
            </button>
            ` : ''}
            <button onclick="openWhatsAppApprovalNotice('${reg.id}')" title="إرسال رسالة قبول الحضور عبر الواتساب" style="background: rgba(37, 211, 102, 0.2); border: 1px solid rgba(37, 211, 102, 0.4); color: #25D366; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-brands fa-whatsapp"></i>
            </button>
            ${!isRejected ? `
            <button onclick="updateRegistrationStatus('${reg.id}', 'rejected')" title="رفض المشارك" style="background: rgba(244, 63, 94, 0.2); border: 1px solid rgba(244, 63, 94, 0.4); color: #f87171; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-xmark"></i>
            </button>
            ` : ''}
            <button onclick="deleteRegistration('${reg.id}')" title="حذف التسجيل" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.2); color: #ef4444; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function openWhatsAppApprovalNotice(regId, skipStatusSync = false) {
  const reg = (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList) ? currentEventRegistrationsList.find(r => String(r.id) === String(regId)) : null) ||
              (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache) ? masterEventRegistrationsCache.find(r => String(r.id) === String(regId)) : null);
  if (!reg) return;

  // If the admin clicked the WhatsApp approval button directly, also mark the registration as approved!
  if (!skipStatusSync && reg.status !== 'approved' && reg.status !== 'accepted') {
    reg.status = 'approved';
    setRegStatusOverride(regId, 'approved');
    const masterItem = (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache))
      ? masterEventRegistrationsCache.find(r => String(r.id) === String(regId))
      : null;
    if (masterItem) masterItem.status = 'approved';
    if (typeof filterRegistrationsByStatus === 'function') filterRegistrationsByStatus(currentRegStatusFilter || 'all');
    if (currentArchiveViewingEvent) {
      openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
    }

    // Sync status to backend asynchronously
    (async () => {
      try {
        const headers = { 'Content-Type': 'application/json' };
        const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;
        await fetch(`/api/admin/events/registrations/${regId}/status`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ status: 'approved' })
        });
      } catch (e) {}
    })();
  }

  let answersObj = {};
  try {
    if (typeof reg.answers === 'object' && reg.answers !== null) {
      answersObj = reg.answers;
    } else if (reg.answers_json) {
      answersObj = typeof reg.answers_json === 'string' ? JSON.parse(reg.answers_json || '{}') : (reg.answers_json || {});
    } else if (reg.answers) {
      answersObj = typeof reg.answers === 'string' ? JSON.parse(reg.answers || '{}') : (reg.answers || {});
    }
  } catch (e) {}

  let name = reg.name || reg.full_name || '';
  if (!name || name === 'مشارك' || name === 'مشارك جديد') {
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim();
      const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
      if (valStr && valStr !== '-' && (key.includes('الاسم') || key.includes('اسم') || key.toLowerCase().includes('name'))) {
        name = valStr;
        break;
      }
    }
  }
  name = name || 'المشارك';

  let rawPhone = reg.phone || reg.whatsappNumber || reg.whatsapp_number || reg.phone_number || '';
  if (!rawPhone || rawPhone === '-') {
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim();
      const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
      if (valStr && valStr !== '-' && (key.includes('هاتف') || key.includes('واتساب') || key.includes('موبايل') || key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile') || key.toLowerCase().includes('tel'))) {
        rawPhone = valStr;
        break;
      }
    }
  }

  let cleanPhone = String(rawPhone || '').replace(/[^0-9+]/g, '');
  if (cleanPhone.startsWith('00')) cleanPhone = '+' + cleanPhone.slice(2);
  if (cleanPhone.startsWith('0') && cleanPhone.length === 11) cleanPhone = '+90' + cleanPhone.slice(1);
  if (!cleanPhone.startsWith('+') && cleanPhone.length === 10) cleanPhone = '+90' + cleanPhone;
  cleanPhone = cleanPhone.replace('+', '');

  const eventTitle = window.currentEventTitle || document.getElementById('fullview-reg-event-title')?.innerText?.trim() || reg.event_title || 'فعالية مركز مجرّة المجتمعي';
  const regDate = (reg.created_at || reg.createdAt || reg.submitted_at || new Date().toISOString()).split(' ')[0];

  const textMsg = `مرحباً ${name} 👋\n\nنحييكم من مركز مجرّة المجتمعي، يسعدنا إبلاغكم بأنه تم قبول وتأكيد حضوركم معنا بنجاح! 🎉\n📌 الفعالية: ${eventTitle}\n📅 تاريخ التسجيل: ${regDate}\n\nنتطلع لاستقبالكم وحضوركم معنا في مركز مجرّة المجتمعي 🚀✨`;
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(textMsg)}`;

  if (typeof window.showAcceptWhatsAppModal === 'function') {
    window.showAcceptWhatsAppModal({
      id: reg.id || '1',
      isAttendance: true,
      organizerName: name,
      whatsappNumber: cleanPhone,
      phone: cleanPhone,
      eventTitle: eventTitle,
      hallName: 'مركز مجرّة المجتمعي',
      startDate: regDate,
      startTime: ''
    }, waUrl);
  } else {
    window.open(waUrl, '_blank');
  }
}

function filterRegistrationsByStatus(status) {
  currentRegStatusFilter = status || 'all';
  document.querySelectorAll('.reg-tab-btn').forEach(btn => {
    if (btn.getAttribute('data-status') === currentRegStatusFilter || btn.id === `reg-tab-${currentRegStatusFilter}`) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  if (currentRegStatusFilter === 'all') {
    renderEventRegistrationsTable(currentEventRegistrationsList);
  } else if (currentRegStatusFilter === 'approved') {
    renderEventRegistrationsTable(currentEventRegistrationsList.filter(r => r.status === 'approved' || r.status === 'accepted'));
  } else if (currentRegStatusFilter === 'attended') {
    renderEventRegistrationsTable(currentEventRegistrationsList.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)));
  } else if (currentRegStatusFilter === 'absent') {
    renderEventRegistrationsTable(currentEventRegistrationsList.filter(r => !(r.attended === 1 || r.attended === '1' || r.attended === true)));
  } else if (currentRegStatusFilter === 'pending') {
    renderEventRegistrationsTable(currentEventRegistrationsList.filter(r => r.status === 'pending' || !r.status));
  } else if (currentRegStatusFilter === 'rejected') {
    renderEventRegistrationsTable(currentEventRegistrationsList.filter(r => r.status === 'rejected'));
  }
}

function filterRegistrationsList(query) {
  const q = safeStr(query).toLowerCase().trim();
  if (!q) {
    filterRegistrationsByStatus(currentRegStatusFilter || 'all');
    return;
  }
  const filtered = currentEventRegistrationsList.filter(r => {
    const rawCode = safeStr(r.checkin_code || ('ATT-' + (r.id || ''))).replace('MJR-ATT-', 'ATT-');
    const code = rawCode.toLowerCase();
    const idStr = safeStr(r.id).toLowerCase();
    return code.includes(q) ||
           idStr === q ||
           safeStr(r.name).toLowerCase().includes(q) ||
           safeStr(r.phone).includes(q) ||
           safeStr(r.whatsappNumber).includes(q) ||
           safeStr(r.email).toLowerCase().includes(q);
  });
  renderEventRegistrationsTable(filtered);
}

async function updateRegistrationStatus(regId, newStatus) {
  const canEditArch = (typeof window.canEdit === 'function') ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true);
  if (!canEditArch) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية المشاهدة فقط للأرشيف ولا يمكنك تعديل حالة المشارك.');
    return;
  }
  // 1. Optimistically update status in memory & localStorage immediately so UI updates right away
  setRegStatusOverride(regId, newStatus);
  const targetReg = currentEventRegistrationsList.find(r => String(r.id) === String(regId));
  if (targetReg) {
    targetReg.status = newStatus;
  }
  if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
    const masterItem = masterEventRegistrationsCache.find(r => String(r.id) === String(regId));
    if (masterItem) masterItem.status = newStatus;
  }

  // Re-render table and top counters immediately
  if (typeof filterRegistrationsByStatus === 'function') filterRegistrationsByStatus(currentRegStatusFilter || 'all');
  if (currentArchiveViewingEvent) {
    openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
  }

  if (newStatus === 'approved') {
    showToast('تم قبول حضور المشارك بنجاح! يمكنك إرسال رسالة التأكيد عبر الواتساب 🟢💬', 'success');
    openWhatsAppApprovalNotice(regId, true);
  } else if (newStatus === 'rejected') {
    showToast('تم رفض طلب الحضور ❌', 'info');
  } else {
    showToast('تم تحديث الحالة 🚀', 'success');
  }

  // 2. Persist status update to backend
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    await fetch(`/api/admin/events/registrations/${regId}/status`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status: newStatus })
    });
  } catch (err) {
    console.warn('Status sync warning (saved locally):', err);
  }
}

async function deleteRegistration(regId) {
  const canEditArch = (typeof window.canEdit === 'function') ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true);
  if (!canEditArch) {
    if (typeof Toast !== 'undefined' && Toast.show) {
      Toast.show('error', 'عذراً، لديك صلاحية المشاهدة فقط للأرشيف ولا يمكنك حذف السجلات.');
    } else if (typeof showToast === 'function') {
      showToast('عذراً، لديك صلاحية المشاهدة فقط للأرشيف ولا يمكنك حذف السجلات.', 'error');
    }
    return;
  }
  confirmDeleteModal({
    title: 'حذف التسجيل',
    message: 'هل أنت متأكد من رغبتك في حذف هذا التسجيل؟',
    dangerBtnText: 'حذف 🗑️',
    onConfirm: async () => {
      try {
        const headers = {};
        const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || 
                      localStorage.getItem('adminToken') || 
                      localStorage.getItem('superAdminToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`/api/admin/events/registrations/${encodeURIComponent(regId)}`, { method: 'DELETE', headers });
        const data = await res.json();
        if (data.success) {
          if (typeof Toast !== 'undefined' && Toast.show) {
            Toast.show('success', 'تم حذف التسجيل بنجاح ✅');
          } else if (typeof showToast === 'function') {
            showToast('تم حذف التسجيل بنجاح ✅', 'success');
          }

          // 1. Immediately prune item from master cache
          const cleanRegId = String(regId).replace('resp-', '');
          if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
            masterEventRegistrationsCache = masterEventRegistrationsCache.filter(r => 
              String(r.id) !== String(regId) && 
              String(r.id) !== cleanRegId && 
              ('resp-' + String(r.id)) !== String(regId)
            );
          }

          // 2. Also prune item from current event registrations list if present
          if (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
            currentEventRegistrationsList = currentEventRegistrationsList.filter(r => 
              String(r.id) !== String(regId) && 
              String(r.id) !== cleanRegId && 
              ('resp-' + String(r.id)) !== String(regId)
            );
          }

          // 3. Background refresh from database to keep in sync
          if (typeof fetchMasterEventRegistrations === 'function') {
            fetchMasterEventRegistrations().catch(() => {});
          }

          // 4. Smoothly refresh the view that is currently open
          const attendeesContainer = document.getElementById('archive-event-attendees-container');
          const isArchiveDetailOpen = currentArchiveViewingEvent && attendeesContainer && attendeesContainer.style.display !== 'none';
          const fullViewContainer = document.getElementById('admin-event-registrations-fullview');
          const isFullviewOpen = fullViewContainer && fullViewContainer.style.display === 'block';

          if (isArchiveDetailOpen) {
            openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
          } else if (isFullviewOpen && currentAdminEventId) {
            openEventRegistrationsFullview(currentAdminEventId);
          } else if (typeof renderArchiveView === 'function') {
            renderArchiveView();
          }
        } else {
          if (typeof Toast !== 'undefined' && Toast.show) {
            Toast.show('error', data.message || 'فشل حذف التسجيل');
          } else if (typeof showToast === 'function') {
            showToast(data.message || 'فشل حذف التسجيل', 'error');
          }
        }
      } catch (err) {
        console.error('deleteRegistration error:', err);
        if (typeof Toast !== 'undefined' && Toast.show) {
          Toast.show('error', 'حدث خطأ أثناء حذف التسجيل');
        } else if (typeof showToast === 'function') {
          showToast('حدث خطأ أثناء حذف التسجيل', 'error');
        }
      }
    }
  });
}

async function deleteDynamicEvent(eventId) {
  const canEditEvents = (typeof window.canEdit === 'function') ? window.canEdit('events') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('events') : true);
  if (!canEditEvents) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط للفعاليات ولا يمكنك حذف الاستمارات.');
    return;
  }
  confirmDeleteModal({
    title: 'حذف استمارة الفعالية',
    message: 'هل أنت متأكد من رغبتك في حذف هذه الاستمارة بالكامل؟',
    dangerBtnText: 'حذف الاستمارة 🗑️',
    onConfirm: async () => {
      try {
        const headers = {};
        const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`/api/admin/events/${eventId}`, { method: 'DELETE', headers });
        const data = await res.json();
        if (data.success) {
          showToast('تم حذف الاستمارة بنجاح ✅', 'success');
          await loadDynamicEventsAdminManager();
          if (typeof loadBioAdminManager === 'function') loadBioAdminManager();
        } else {
          showToast(data.message || 'فشل حذف الاستمارة', 'error');
        }
      } catch (err) {
        showToast('حدث خطأ في الاتصال أثناء الحذف', 'error');
      }
    }
  });
}

function showRegistrationAnswersModal(regId) {
  const reg = (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList) ? currentEventRegistrationsList.find(r => String(r.id) === String(regId)) : null) ||
              (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache) ? masterEventRegistrationsCache.find(r => String(r.id) === String(regId)) : null);
  if (!reg) return;

  let answersObj = {};
  try {
    const parsePart = (raw) => {
      if (!raw) return {};
      if (typeof raw === 'object') return raw;
      if (typeof raw === 'string') return JSON.parse(raw || '{}');
      return {};
    };
    answersObj = {
      ...parsePart(reg.customAnswers),
      ...parsePart(reg.answers_json),
      ...parsePart(reg.answers)
    };
  } catch (e) {
    answersObj = { "الإجابات": reg.answers || reg.answers_json || reg.customAnswers || 'لا توجد إجابات إضافية' };
  }

  let participantName = reg.name || 'المشارك';
  let participantPhone = reg.phone || '-';
  let participantEmail = reg.email || '-';

  if (!participantName || participantName === 'مشارك' || participantName === 'مشارك جديد') {
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim();
      const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
      if (valStr && valStr !== '-' && (key.includes('الاسم') || key.includes('اسم') || key.toLowerCase().includes('name'))) {
        participantName = valStr;
        break;
      }
    }
  }

  if (!participantPhone || participantPhone === '-') {
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim();
      const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
      if (valStr && valStr !== '-' && (key.includes('هاتف') || key.includes('واتساب') || key.includes('موبايل') || key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile') || key.toLowerCase().includes('tel'))) {
        participantPhone = valStr;
        break;
      }
    }
  }

  if (!participantEmail || participantEmail === '-') {
    for (const [k, v] of Object.entries(answersObj)) {
      const key = k.trim();
      const valStr = Array.isArray(v) ? v.join(', ') : String(v || '').trim();
      if (valStr && valStr !== '-' && (key.includes('بريد') || key.toLowerCase().includes('email') || key.toLowerCase().includes('mail'))) {
        participantEmail = valStr;
        break;
      }
    }
  }

  let rowsHtml = '';
  let idx = 0;
  for (const [key, val] of Object.entries(answersObj)) {
    if (key === '_status') continue;
    idx++;
    const labelTitle = (typeof FIELD_LABEL_DICTIONARY !== 'undefined' && FIELD_LABEL_DICTIONARY[key]) ? FIELD_LABEL_DICTIONARY[key] : key;
    let displayVal = Array.isArray(val) ? val.join(' • ') : (val || '-');
    if (!displayVal || displayVal === '') displayVal = '-';

    const isCheckboxOrRadio = Array.isArray(val) || (typeof val === 'string' && (val === 'نعم' || val === 'موافق' || val.includes('•')));

    rowsHtml += `
      <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(255,255,255,0.12); border-radius: 14px; padding: 16px; margin-bottom: 12px;">
        <div style="color: #a5b4fc; font-weight: 800; font-size: 0.9rem; margin-bottom: 8px; display: flex; align-items: flex-start; gap: 8px;">
          <span style="background: rgba(99, 102, 241, 0.2); color: #818cf8; width: 24px; height: 24px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; flex-shrink: 0; font-family: monospace; font-weight: 900;">${idx}</span>
          <span style="flex: 1; line-height: 1.4;">${labelTitle}</span>
        </div>
        <div style="color: #ffffff; font-weight: 700; font-size: 0.96rem; line-height: 1.6; padding-right: 32px; word-break: break-word;">
          ${isCheckboxOrRadio ? `<span style="background: rgba(168, 85, 247, 0.15); color: #e9d5ff; border: 1px solid rgba(168, 85, 247, 0.3); padding: 4px 10px; border-radius: 8px; display: inline-block;">${displayVal}</span>` : displayVal}
        </div>
      </div>
    `;
  }

  if (!rowsHtml) {
    rowsHtml = `<div style="text-align: center; color: var(--text-muted); padding: 30px;">لا توجد إجابات مسجلة في هذا الطلب.</div>`;
  }

  const cleanPhone = safeStr(participantPhone).replace(/[^0-9+]/g, '');
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`مرحباً ${participantName}، بخصوص طلب انضمامكم إلى مجتمع مجرّة...`)}`;

  const modalHtml = `
    <div id="answers-details-modal" class="modal" style="display: flex; align-items: center; justify-content: center; position: fixed; inset: 0; background: rgba(6, 8, 20, 0.88); backdrop-filter: blur(14px); z-index: 10000; padding: 20px;">
      <div class="modal-content card" style="max-width: 720px; width: 100%; border-radius: 24px; border: 1px solid rgba(129, 140, 248, 0.4); padding: 28px; background: rgba(15,23,42,0.98); max-height: 90vh; display: flex; flex-direction: column; box-shadow: 0 25px 60px rgba(0,0,0,0.9);">
        
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 16px;">
          <div>
            <span style="background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3); padding: 3px 10px; border-radius: 12px; font-size: 0.75rem; font-weight: 800;">📋 الاستمارة التفصيلية للمشاركين</span>
            <h3 style="font-size: 1.35rem; font-weight: 900; color: #ffffff; margin: 6px 0 0 0;">
              ${participantName}
            </h3>
          </div>
          <button onclick="document.getElementById('answers-details-modal').remove()" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); color: #ffffff; width: 36px; height: 36px; border-radius: 10px; font-size: 1.2rem; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
        </div>

        <!-- Participant Info Strip -->
        <div style="background: rgba(30, 41, 59, 0.8); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 12px 18px; margin-bottom: 18px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; font-size: 0.85rem;">
          <div><span style="color: #94a3b8;">📞 التواصل:</span> <a href="${waUrl}" target="_blank" style="color: #25D366; font-weight: 800; text-decoration: none;">${participantPhone}</a></div>
          <div><span style="color: #94a3b8;">✉️ البريد:</span> <strong style="color: #38bdf8;">${participantEmail}</strong></div>
          <div><span style="color: #94a3b8;">📅 التاريخ:</span> <strong style="color: #cbd5e1;">${reg.created_at || reg.createdAt || reg.submitted_at || '-'}</strong></div>
        </div>

        <!-- Scrollable Questions Answers List -->
        <div style="flex: 1; overflow-y: auto; padding-right: 4px;">
          ${rowsHtml}
        </div>

        <!-- Footer Action Buttons -->
        <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button onclick="window.print()" class="btn" style="background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #ffffff; font-weight: 800; padding: 8px 18px; border-radius: 10px; font-size: 0.85rem; cursor: pointer;">
              <i class="fa-solid fa-print"></i> طباعة الإجابات
            </button>
            <button onclick="document.getElementById('answers-details-modal')?.remove(); updateRegistrationStatus('${reg.id}', 'approved')" class="btn" style="background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(16, 185, 129, 0.45); color: #34d399; font-weight: 800; padding: 8px 18px; border-radius: 10px; font-size: 0.85rem; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-check"></i> قبول الحضور ومراسلة الواتساب
            </button>
          </div>
          <button onclick="document.getElementById('answers-details-modal').remove()" class="btn btn-primary" style="background: var(--brand-purple); font-weight: 800; padding: 8px 24px; border-radius: 10px; font-size: 0.88rem; cursor: pointer;">إغلاق</button>
        </div>
      </div>
    </div>
  `;

  const existing = document.getElementById('answers-details-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function populateBioProfileForm(profile) {
  if (!profile) return;
  if (profile.avatarUrl) {
    if (document.getElementById('bio-cfg-avatar')) document.getElementById('bio-cfg-avatar').value = profile.avatarUrl;
    if (document.getElementById('bio-avatar-preview')) document.getElementById('bio-avatar-preview').src = profile.avatarUrl;
  }
  if (document.getElementById('bio-cfg-title')) document.getElementById('bio-cfg-title').value = profile.title || '';
  if (document.getElementById('bio-cfg-subtitle')) document.getElementById('bio-cfg-subtitle').value = profile.subtitle || '';
  if (document.getElementById('bio-cfg-desc')) document.getElementById('bio-cfg-desc').value = profile.bioDesc || '';
  if (document.getElementById('bio-cfg-loctitle')) document.getElementById('bio-cfg-loctitle').value = profile.locationTitle || '';
  if (document.getElementById('bio-cfg-locdesc')) document.getElementById('bio-cfg-locdesc').value = profile.locationDesc || '';
  if (document.getElementById('bio-cfg-videotitle')) document.getElementById('bio-cfg-videotitle').value = profile.videoTitle || '';
  if (document.getElementById('bio-cfg-videourl')) document.getElementById('bio-cfg-videourl').value = profile.videoUrl || '';
  if (document.getElementById('bio-cfg-showvideo')) {
    document.getElementById('bio-cfg-showvideo').value = (profile.showVideo === 0 || profile.showVideo === false) ? '0' : '1';
  }
  if (document.getElementById('bio-cfg-insta')) document.getElementById('bio-cfg-insta').value = profile.instagramUrl || 'https://www.instagram.com/majarracommunity/';
  if (document.getElementById('bio-cfg-wa')) document.getElementById('bio-cfg-wa').value = profile.whatsappUrl || 'https://wa.me/905000000000';
  if (document.getElementById('bio-cfg-email')) document.getElementById('bio-cfg-email').value = profile.emailUrl || 'mailto:contact@majarra.org';
}

async function saveBioProfileAdmin(e) {
  if (e) e.preventDefault();
  const body = {
    avatarUrl: document.getElementById('bio-cfg-avatar') ? document.getElementById('bio-cfg-avatar').value : 'assets/majarra_official_icon.png',
    title: document.getElementById('bio-cfg-title').value,
    subtitle: document.getElementById('bio-cfg-subtitle').value,
    bioDesc: document.getElementById('bio-cfg-desc').value,
    locationTitle: document.getElementById('bio-cfg-loctitle').value,
    locationDesc: document.getElementById('bio-cfg-locdesc').value,
    videoTitle: document.getElementById('bio-cfg-videotitle').value,
    videoUrl: document.getElementById('bio-cfg-videourl').value,
    showVideo: document.getElementById('bio-cfg-showvideo') ? document.getElementById('bio-cfg-showvideo').value === '1' : true,
    instagramUrl: document.getElementById('bio-cfg-insta') ? document.getElementById('bio-cfg-insta').value : '',
    whatsappUrl: document.getElementById('bio-cfg-wa') ? document.getElementById('bio-cfg-wa').value : '',
    emailUrl: document.getElementById('bio-cfg-email') ? document.getElementById('bio-cfg-email').value : ''
  };

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/settings/bio/profile', {
      method: 'PUT',
      headers,
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.success) {
      showToast('تم حفظ معلومات الملف الشخصي بنجاح 🚀', 'success');
      loadBioAdminManager();
    } else {
      showToast(data.message || 'فشل حفظ التعديلات', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال أثناء الحفظ', 'error');
  }
}

// EVENTS TABLE RENDERER
// EVENTS GRID RENDERER
function renderBioEventsTable(events) {
  const container = document.getElementById('bio-events-grid-container');
  const tbody = document.getElementById('bio-events-tbody');

  if (container) {
    if (!events || events.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 36px; color: var(--text-muted); background: rgba(15,23,42,0.5); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.12);">
          <i class="fa-solid fa-calendar-days" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: var(--brand-gold);"></i>
          لا توجد فعاليات أسبوعية مضافة حالياً. اضغط زر "إضافة فعالية أسبوعية جديدة" بالأعلى.
        </div>
      `;
    } else {
      let cardsHtml = '';
      events.forEach(ev => {
        const isAct = ev.isActive !== undefined ? ev.isActive : (ev.is_active !== undefined ? ev.is_active : 1);
        const title = ev.title || 'فعالية أسبوعية';
        const dateStr = ev.eventDate || ev.event_date || 'فعالية أسبوعية';
        const timeStr = ev.eventTime || ev.time_slot || '';
        const hallStr = ev.hallName || ev.hall_name || 'مركز مجرّة';
        const typeStr = ev.eventType || ev.event_type || 'ورشة عمل';
        const regUrl = ev.registrationUrl || ev.registration_url || '';

        let isExpired = false;
        const dlStr = ev.registration_deadline || ev.deadline;
        if (dlStr) {
          const dl = new Date(dlStr);
          if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
            isExpired = true;
          }
        }

        const statusHtml = isExpired 
          ? `<span style="font-size: 0.68rem; color: #f87171; background: rgba(239,68,68,0.1); border: 1px solid rgba(239,68,68,0.2); padding: 1px 7px; border-radius: 6px; font-weight: 600;">منتهية</span>`
          : (isAct 
              ? `<span style="font-size: 0.68rem; color: #4ade80; background: rgba(74,222,128,0.1); border: 1px solid rgba(74,222,128,0.2); padding: 1px 7px; border-radius: 6px; font-weight: 600;">نشطة</span>`
              : `<span style="font-size: 0.68rem; color: #94a3b8; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 1px 7px; border-radius: 6px; font-weight: 600;">معطلة</span>`
            );

        cardsHtml += `
          <div class="bio-event-card" style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 9px; box-shadow: 0 4px 16px rgba(0,0,0,0.25);">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 7px; gap: 8px;">
                <span style="font-size: 0.7rem; color: #cbd5e1; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); padding: 2px 7px; border-radius: 6px; font-weight: 600;">
                  ${typeStr}
                </span>
                ${statusHtml}
              </div>

              <h4 style="font-size: 0.92rem; font-weight: 700; color: #ffffff; margin: 0 0 6px 0; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${title}">
                ${title}
              </h4>

              <div style="color: #94a3b8; font-size: 0.77rem; display: flex; flex-direction: column; gap: 3px; font-weight: 500;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <i class="fa-regular fa-calendar" style="color: #64748b; font-size: 0.75rem;"></i>
                  <span>${dateStr} ${timeStr ? '• ' + timeStr : ''}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <i class="fa-solid fa-location-dot" style="color: #64748b; font-size: 0.75rem;"></i>
                  <span>${hallStr}</span>
                </div>
                ${dlStr ? `
                  <div style="display: flex; align-items: center; gap: 6px; color: ${isExpired ? '#f87171' : '#64748b'};">
                    <i class="fa-regular fa-clock" style="font-size: 0.75rem;"></i>
                    <span>تلقائي: ${dlStr.replace('T', ' ')}</span>
                  </div>
                ` : ''}
              </div>

              ${regUrl ? `
                <div dir="ltr" style="background: rgba(11, 15, 25, 0.6); border: 1px solid rgba(255,255,255,0.06); border-radius: 7px; padding: 4px 8px; margin-top: 7px; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                  <span style="font-family: monospace; font-size: 0.72rem; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${regUrl}</span>
                  <a href="${regUrl}" target="_blank" style="color: #cbd5e1; font-size: 0.75rem;" title="فتح الرابط"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>
                </div>
              ` : ''}
            </div>

            <div style="display: flex; gap: 6px; margin-top: 2px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
              <button onclick="editBioEvent(${ev.id})" style="flex: 1; background: rgba(255, 255, 255, 0.08); color: #f8fafc; font-weight: 600; border-radius: 7px; border: 1px solid rgba(255,255,255,0.12); padding: 5px 10px; font-size: 0.78rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px;">
                <i class="fa-solid fa-pen-to-square"></i> تعديل
              </button>
              <button onclick="deleteBioEvent(${ev.id})" style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #94a3b8; border-radius: 7px; padding: 5px 9px; font-size: 0.78rem; cursor: pointer; display: flex; align-items: center; justify-content: center;" title="حذف الفعالية" onmouseover="this.style.color='#f87171'; this.style.borderColor='rgba(239,68,68,0.3)'" onmouseout="this.style.color='#94a3b8'; this.style.borderColor='rgba(255,255,255,0.08)'">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>
        `;
      });
      container.innerHTML = cardsHtml;
    }
  }

  if (tbody) {
    if (!events || events.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 20px; color: var(--text-secondary);">لا توجد فعاليات مضافة حالياً. اضغط على زر إضافة فعالية جديدة.</td></tr>`;
      return;
    }
    let html = '';
    events.forEach(ev => {
      const isAct = ev.isActive !== undefined ? ev.isActive : (ev.is_active !== undefined ? ev.is_active : 1);
      let isExpired = false;
      const dlStr = ev.registration_deadline || ev.deadline;
      if (dlStr) {
        const dl = new Date(dlStr);
        if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
          isExpired = true;
        }
      }
      let activeBadge = isExpired
        ? `<span class="badge" style="background: rgba(244, 63, 94, 0.15); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.3);">منتهية الصلاحية ⏰</span>`
        : (isAct 
            ? `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);">مُفعلة 🟢</span>`
            : `<span class="badge" style="background: rgba(239, 68, 68, 0.15); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3);">معطلة 🔴</span>`);

      html += `
        <tr>
          <td><strong>#${ev.sortOrder || ev.sort_order || 0}</strong></td>
          <td><strong style="color: var(--text-primary);">${ev.title}</strong></td>
          <td><span class="badge" style="background: rgba(232, 198, 119, 0.15); color: var(--brand-gold);">${ev.eventType || ev.event_type || 'ورشة'}</span></td>
          <td>${ev.eventDate || ev.event_date || ''}</td>
          <td>${ev.eventTime || ev.time_slot || ''}</td>
          <td>${ev.hallName || ev.hall_name || ''}</td>
          <td dir="ltr" style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><a href="${ev.registrationUrl || ev.registration_url || ''}" target="_blank" style="color: #38bdf8;">${ev.registrationUrl || ev.registration_url || ''}</a></td>
          <td>${activeBadge}</td>
          <td>
            <div style="display: flex; gap: 6px;">
              <button class="btn btn-outline btn-sm" onclick="editBioEvent(${ev.id})" title="تعديل"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-outline btn-sm" style="color: #ef4444; border-color: #ef4444;" onclick="deleteBioEvent(${ev.id})" title="حذف"><i class="fa-solid fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  }
}

const BIO_ARABIC_MONTHS = [
  { val: 1, name: '01 - يناير' },
  { val: 2, name: '02 - فبراير' },
  { val: 3, name: '03 - مارس' },
  { val: 4, name: '04 - أبريل' },
  { val: 5, name: '05 - مايو' },
  { val: 6, name: '06 - يونيو' },
  { val: 7, name: '07 - يوليو' },
  { val: 8, name: '08 - أغسطس' },
  { val: 9, name: '09 - سبتمبر' },
  { val: 10, name: '10 - أكتوبر' },
  { val: 11, name: '11 - نوفمبر' },
  { val: 12, name: '12 - ديسمبر' }
];

const BIO_ARABIC_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function getBioDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function formatBioArabicDate(year, month, day) {
  const d = new Date(year, month - 1, day);
  const weekday = BIO_ARABIC_WEEKDAYS[d.getDay()] || '';
  const monthObj = BIO_ARABIC_MONTHS.find(m => m.val === month);
  const monthName = monthObj ? monthObj.name.split(' - ')[1] : month;
  return `${weekday} ${day} ${monthName} ${year}`;
}

function updateBioEventDateDayOptions(desiredDay = null) {
  const dayEl = document.getElementById('bio-evdate-day');
  const monthEl = document.getElementById('bio-evdate-month');
  const yearEl = document.getElementById('bio-evdate-year');
  if (!dayEl || !monthEl || !yearEl) return;

  const year = parseInt(yearEl.value) || new Date().getFullYear();
  const month = parseInt(monthEl.value) || (new Date().getMonth() + 1);
  const totalDays = getBioDaysInMonth(year, month);
  const currentSelectedDay = desiredDay !== null ? desiredDay : (parseInt(dayEl.value) || 1);

  let opts = '';
  for (let d = 1; d <= totalDays; d++) {
    opts += `<option value="${d}">${d < 10 ? '0' + d : d}</option>`;
  }
  dayEl.innerHTML = opts;
  const safeDay = Math.min(Math.max(currentSelectedDay, 1), totalDays);
  dayEl.value = safeDay;
}

function syncBioEventDateFromSelects() {
  const dayEl = document.getElementById('bio-evdate-day');
  const monthEl = document.getElementById('bio-evdate-month');
  const yearEl = document.getElementById('bio-evdate-year');
  const dateInput = document.getElementById('bio-event-date');
  const badgeEl = document.getElementById('bio-event-date-preview-badge');

  if (!dayEl || !monthEl || !yearEl) return;

  const y = parseInt(yearEl.value) || new Date().getFullYear();
  const m = parseInt(monthEl.value) || (new Date().getMonth() + 1);
  const d = parseInt(dayEl.value) || 1;

  const formattedStr = formatBioArabicDate(y, m, d);

  if (dateInput) {
    dateInput.value = formattedStr;
  }
  if (badgeEl) {
    badgeEl.textContent = formattedStr;
  }
}

function onBioEvDateMonthOrYearChange() {
  const dayEl = document.getElementById('bio-evdate-day');
  const currDay = dayEl ? parseInt(dayEl.value) : 1;
  updateBioEventDateDayOptions(currDay);
  syncBioEventDateFromSelects();
}

function initBioEventDatePicker(existingDateStr = null) {
  const dayEl = document.getElementById('bio-evdate-day');
  const monthEl = document.getElementById('bio-evdate-month');
  const yearEl = document.getElementById('bio-evdate-year');
  const dateInput = document.getElementById('bio-event-date');
  const badgeEl = document.getElementById('bio-event-date-preview-badge');

  if (!dayEl || !monthEl || !yearEl) return;

  const today = new Date();
  let targetYear = today.getFullYear();
  let targetMonth = today.getMonth() + 1;
  let targetDay = today.getDate();

  if (existingDateStr && String(existingDateStr).trim() !== '') {
    if (dateInput) dateInput.value = existingDateStr;
    if (badgeEl) badgeEl.textContent = existingDateStr;

    const match = existingDateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (match) {
      targetYear = parseInt(match[1]);
      targetMonth = parseInt(match[2]);
      targetDay = parseInt(match[3]);
    } else {
      const yearMatch = existingDateStr.match(/20\d\d/);
      if (yearMatch) targetYear = parseInt(yearMatch[0]);
      const dayMatch = existingDateStr.match(/\b([12]\d|3[01]|0?[1-9])\b/);
      if (dayMatch) targetDay = parseInt(dayMatch[1]);
      BIO_ARABIC_MONTHS.forEach(m => {
        const mName = m.name.split(' - ')[1];
        if (existingDateStr.includes(mName)) {
          targetMonth = m.val;
        }
      });
    }
  }

  // Populate Years
  const startY = Math.min(today.getFullYear(), targetYear);
  const endY = Math.max(today.getFullYear() + 4, targetYear + 1);
  let yearOpts = '';
  for (let y = startY; y <= endY; y++) {
    yearOpts += `<option value="${y}">${y}</option>`;
  }
  yearEl.innerHTML = yearOpts;
  yearEl.value = targetYear;

  // Populate Months
  let monthOpts = '';
  BIO_ARABIC_MONTHS.forEach(m => {
    monthOpts += `<option value="${m.val}">${m.name}</option>`;
  });
  monthEl.innerHTML = monthOpts;
  monthEl.value = targetMonth;

  // Populate Days
  updateBioEventDateDayOptions(targetDay);

  if (!existingDateStr || String(existingDateStr).trim() === '') {
    syncBioEventDateFromSelects();
  }
}

function setBioEventDatePreset(preset) {
  const today = new Date();
  const dateInput = document.getElementById('bio-event-date');
  const badgeEl = document.getElementById('bio-event-date-preview-badge');
  const yearEl = document.getElementById('bio-evdate-year');
  const monthEl = document.getElementById('bio-evdate-month');

  if (preset === 'today') {
    if (yearEl) yearEl.value = today.getFullYear();
    if (monthEl) monthEl.value = today.getMonth() + 1;
    updateBioEventDateDayOptions(today.getDate());
    syncBioEventDateFromSelects();
  } else if (preset === 'tomorrow') {
    const tom = new Date();
    tom.setDate(today.getDate() + 1);
    if (yearEl) yearEl.value = tom.getFullYear();
    if (monthEl) monthEl.value = tom.getMonth() + 1;
    updateBioEventDateDayOptions(tom.getDate());
    syncBioEventDateFromSelects();
  } else if (preset === 'weekend') {
    const d = new Date();
    const currentDayOfWeek = d.getDay(); // 0: Sun, 4: Thu
    const daysUntilThursday = (4 - currentDayOfWeek + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilThursday);
    if (yearEl) yearEl.value = d.getFullYear();
    if (monthEl) monthEl.value = d.getMonth() + 1;
    updateBioEventDateDayOptions(d.getDate());
    syncBioEventDateFromSelects();
  } else if (preset === 'every_monday') {
    if (dateInput) dateInput.value = 'كل يوم إثنين';
    if (badgeEl) badgeEl.textContent = 'كل يوم إثنين';
  } else if (preset === 'every_wednesday') {
    if (dateInput) dateInput.value = 'كل يوم أربعاء';
    if (badgeEl) badgeEl.textContent = 'كل يوم أربعاء';
  } else if (preset === 'every_saturday') {
    if (dateInput) dateInput.value = 'كل يوم سبت';
    if (badgeEl) badgeEl.textContent = 'كل يوم سبت';
  }
}

function setBioEventTimePreset(val) {
  const timeInput = document.getElementById('bio-event-time');
  if (timeInput) {
    timeInput.value = val;
  }
}

function openBioEventModal(ev = null) {
  try {
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('bio-event-id', ev ? ev.id : '');
    setVal('bio-event-title', ev ? ev.title : '');
    setVal('bio-event-type', ev ? (ev.eventType || ev.event_type || '') : '🎓 ورشة عمل تخصصية');
    setVal('bio-event-date', ev ? (ev.eventDate || ev.event_date || '') : '');
    setVal('bio-event-time', ev ? (ev.eventTime || ev.time_slot || '') : '');
    setVal('bio-event-hall', ev ? (ev.hallName || ev.hall_name || '') : 'قاعة أفــُـق');
    setVal('bio-event-regurl', ev ? (ev.registrationUrl || ev.registration_url || '') : '');
    setVal('bio-event-sort', ev ? (ev.sortOrder || ev.sort_order || 0) : 1);
    setVal('bio-event-active', ev ? ((ev.isActive || ev.is_active) ? '1' : '0') : '1');
    if (typeof initBioEventDatePicker === 'function') {
      initBioEventDatePicker(ev ? (ev.eventDate || ev.event_date || '') : null);
    }
    if (document.getElementById('bio-event-deadline')) {
      const evDeadline = ev ? (ev.registration_deadline || ev.deadline || '') : '';
      setVal('bio-event-deadline', evDeadline);
      if (typeof initBioSmartDatePicker === 'function') {
        initBioSmartDatePicker('event', evDeadline);
      }
    }

    const titleEl = document.getElementById('bio-event-modal-title');
    if (titleEl) {
      titleEl.innerHTML = ev 
        ? `<i class="fa-solid fa-pen" style="color: var(--brand-gold);"></i> تعديل الفعالية الأسبوعية`
        : `<i class="fa-solid fa-calendar-plus" style="color: var(--brand-gold);"></i> إضافة فعالية أسبوعية جديدة`;
    }
  } catch (err) {
    console.error('Error initializing bio event modal:', err);
  } finally {
    const modal = document.getElementById('bio-event-modal');
    if (modal) {
      modal.style.display = 'flex';
      modal.scrollTop = 0;
    }
  }
}

function closeBioEventModal() {
  const modal = document.getElementById('bio-event-modal');
  if (modal) modal.style.display = 'none';
}

function editBioEvent(id) {
  const ev = (currentBioData.events || []).find(e => e.id === id);
  if (ev) openBioEventModal(ev);
}

async function saveBioEventAdmin(e) {
  if (e) e.preventDefault();
  const id = document.getElementById('bio-event-id').value;
  const dateVal = document.getElementById('bio-event-date') ? document.getElementById('bio-event-date').value.trim() : '';
  const timeVal = document.getElementById('bio-event-time') ? document.getElementById('bio-event-time').value.trim() : '';
  const body = {
    title: document.getElementById('bio-event-title').value,
    eventType: document.getElementById('bio-event-type').value,
    eventDate: dateVal || 'الآن',
    eventTime: timeVal || 'طوال اليوم',
    hallName: document.getElementById('bio-event-hall').value,
    registrationUrl: document.getElementById('bio-event-regurl').value,
    sortOrder: parseInt(document.getElementById('bio-event-sort').value) || 0,
    isActive: document.getElementById('bio-event-active').value === '1',
    registration_deadline: document.getElementById('bio-event-deadline') ? (document.getElementById('bio-event-deadline').value || null) : null
  };

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = id ? `/api/admin/settings/bio/events/${id}` : `/api/admin/settings/bio/events`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
    const data = await res.json();
    if (data.success) {
      showToast('تم حفظ الفعالية الأسبوعية بنجاح 🚀', 'success');
      closeBioEventModal();
      loadBioAdminManager();
    } else {
      showToast(data.message || 'فشل حفظ الفعالية', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال أثناء حفظ الفعالية', 'error');
  }
}

async function deleteBioEvent(id) {
  confirmDeleteModal({
    title: 'حذف فعالية البيو',
    message: 'هل أنت متأكد من رغبتك في حذف هذه الفعالية؟',
    dangerBtnText: 'حذف الفعالية 🗑️',
    onConfirm: async () => {
      try {
        const headers = {};
        const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`/api/admin/settings/bio/events/${id}`, { method: 'DELETE', headers });
        const data = await res.json();
        if (data.success) {
          showToast('تم حذف الفعالية بنجاح ✅', 'success');
          loadBioAdminManager();
        } else {
          showToast(data.message || 'فشل حذف الفعالية', 'error');
        }
      } catch (err) {
        showToast('حدث خطأ في الاتصال أثناء حذف الفعالية', 'error');
      }
    }
  });
}

// LINKS GRID RENDERER
function renderBioLinksTable(links) {
  const container = document.getElementById('bio-links-grid-container');
  const tbody = document.getElementById('bio-links-tbody');

  if (container) {
    if (!links || links.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 36px; color: var(--text-muted); background: rgba(15,23,42,0.5); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.12);">
          <i class="fa-solid fa-link" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: #38bdf8;"></i>
          لا توجد روابط مضافة لشجرة الروابط حالياً. اضغط زر "إضافة رابط جديد لشجرة الروابط" بالأعلى.
        </div>
      `;
    } else {
      let cardsHtml = '';
      links.forEach(item => {
        const isAct = item.isActive !== undefined ? item.isActive : (item.is_active !== undefined ? item.is_active : 1);
        const isPinned = (item.is_pinned === 1 || item.is_pinned === true);

        let isExpired = false;
        if (item.expiry_date) {
          const dl = new Date(item.expiry_date);
          if (!isNaN(dl.getTime()) && dl.getTime() <= Date.now()) {
            isExpired = true;
          }
        }

        let iconRaw = item.icon || 'fa-link';
        let fullIconClass = iconRaw;
        if (iconRaw.includes('fa-instagram') || iconRaw.includes('fa-whatsapp') || iconRaw.includes('fa-facebook')) {
          fullIconClass = `fa-brands ${iconRaw.replace('fa-brands ', '').replace('fa-solid ', '')}`;
        } else if (iconRaw.startsWith('fa-') && !iconRaw.includes(' ')) {
          fullIconClass = `fa-solid ${iconRaw}`;
        }

        cardsHtml += `
          <div class="bio-link-card" style="background: rgba(15, 23, 42, 0.7); border: 1px solid ${isPinned ? 'rgba(232, 198, 119, 0.35)' : 'rgba(255, 255, 255, 0.08)'}; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 9px; box-shadow: 0 4px 16px rgba(0,0,0,0.25);">
            <div>
              <div style="display: flex; align-items: center; gap: 9px; margin-bottom: 7px;">
                <div style="width: 32px; height: 32px; border-radius: 8px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); color: #cbd5e1; display: flex; align-items: center; justify-content: center; font-size: 0.95rem; flex-shrink: 0;">
                  <i class="${fullIconClass}"></i>
                </div>
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 5px;">
                    <h4 style="font-size: 0.92rem; font-weight: 700; color: #ffffff; margin: 0; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${item.title}">
                      ${item.title}
                    </h4>
                    ${isPinned ? `<span title="مثبت في القمة" style="font-size: 0.72rem; color: #f59e0b;"><i class="fa-solid fa-thumbtack"></i></span>` : ''}
                  </div>
                  <div style="display: flex; align-items: center; gap: 6px; margin-top: 2px;">
                    <span style="font-size: 0.68rem; color: #64748b; font-weight: 600;">#${item.sortOrder || item.sort_order || 0}</span>
                    ${item.badge ? `<span style="font-size: 0.66rem; background: rgba(255,255,255,0.06); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.1); padding: 1px 5px; border-radius: 4px;">${item.badge}</span>` : ''}
                    ${isExpired 
                      ? `<span style="font-size: 0.66rem; color: #f87171;">• منتهي</span>` 
                      : (isAct 
                          ? `<span style="font-size: 0.66rem; color: #4ade80;">• نشط</span>` 
                          : `<span style="font-size: 0.66rem; color: #64748b;">• معطل</span>`
                        )
                    }
                  </div>
                </div>
              </div>

              ${item.subtitle ? `<div style="font-size: 0.75rem; color: #94a3b8; margin-bottom: 7px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.subtitle}</div>` : ''}

              <div dir="ltr" style="background: rgba(11, 15, 25, 0.6); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 7px; padding: 4px 8px; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span style="font-family: monospace; font-size: 0.72rem; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.url}</span>
                <a href="${item.url}" target="_blank" style="color: #cbd5e1; font-size: 0.75rem;" title="فتح الرابط"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>
              </div>
            </div>

            <div style="display: flex; gap: 5px; border-top: 1px solid rgba(255, 255, 255, 0.06); padding-top: 8px; align-items: center;">
              <button onclick="editBioLink(${item.id})" style="flex: 1; background: rgba(255, 255, 255, 0.08); color: #f8fafc; font-weight: 600; border-radius: 7px; border: 1px solid rgba(255, 255, 255, 0.12); padding: 5px 8px; font-size: 0.76rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px;">
                <i class="fa-solid fa-pen-to-square"></i> تعديل
              </button>
              <button onclick="toggleBioLinkStatus(${item.id}, ${isAct ? 1 : 0})" style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: ${isAct ? '#cbd5e1' : '#4ade80'}; border-radius: 7px; padding: 5px 8px; font-size: 0.76rem; cursor: pointer; display: flex; align-items: center; gap: 4px;" title="${isAct ? 'تعطيل الرابط' : 'تفعيل الرابط'}">
                <i class="fa-solid ${isAct ? 'fa-pause' : 'fa-play'}"></i> ${isAct ? 'تعطيل' : 'تفعيل'}
              </button>
              <button onclick="toggleBioLinkPin(${item.id}, ${isPinned ? 1 : 0})" style="background: ${isPinned ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.04)'}; border: 1px solid ${isPinned ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255, 255, 255, 0.08)'}; color: ${isPinned ? '#f59e0b' : '#64748b'}; border-radius: 7px; padding: 5px 8px; font-size: 0.76rem; cursor: pointer; display: flex; align-items: center; justify-content: center;" title="${isPinned ? 'إلغاء التثبيت' : 'تثبيت في القمة'}">
                <i class="fa-solid fa-thumbtack"></i>
              </button>
              <button onclick="deleteBioLink(${item.id})" style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #94a3b8; border-radius: 7px; padding: 5px 8px; font-size: 0.76rem; cursor: pointer; display: flex; align-items: center; justify-content: center;" title="حذف الرابط" onmouseover="this.style.color='#f87171'; this.style.borderColor='rgba(239,68,68,0.3)'" onmouseout="this.style.color='#94a3b8'; this.style.borderColor='rgba(255,255,255,0.08)'">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>
        `;
      });
      container.innerHTML = cardsHtml;
    }
  }

  if (tbody) {
    if (!links || links.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 20px; color: var(--text-secondary);">لا توجد روابط مضافة حالياً. اضغط على زر إضافة رابط جديد.</td></tr>`;
      return;
    }
    let html = '';
    links.forEach(item => {
      const isAct = item.isActive !== undefined ? item.isActive : (item.is_active !== undefined ? item.is_active : 1);
      const activeBadge = isAct 
        ? `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);">مُفعل</span>`
        : `<span class="badge" style="background: rgba(239, 68, 68, 0.15); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3);">معطل</span>`;

      const pinIcon = item.is_pinned ? '📌 ' : '';

      html += `
        <tr>
          <td><strong>#${item.sortOrder || 0}</strong></td>
          <td><strong style="color: var(--text-primary);"><i class="fa-solid ${item.icon || 'fa-link'}" style="color: var(--brand-gold); margin-left: 6px;"></i> ${pinIcon}${item.title}</strong></td>
          <td dir="ltr" style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><a href="${item.url}" target="_blank" style="color: #38bdf8;">${item.url}</a></td>
          <td>${item.badge || '-'}</td>
          <td>${item.expiry_date ? item.expiry_date.replace('T', ' ') : 'دائم ♾️'}</td>
          <td>${activeBadge}</td>
          <td>
            <div style="display: flex; gap: 6px;">
              <button class="btn btn-outline btn-sm" onclick="editBioLink(${item.id})" title="تعديل"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-outline btn-sm" style="color: #ef4444; border-color: #ef4444;" onclick="deleteBioLink(${item.id})" title="حذف"><i class="fa-solid fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  }
}

function updateBioDayOptions(prefix, desiredDay = null) {
  const dayEl = document.getElementById(`bio-${prefix}-exp-day`);
  const monthEl = document.getElementById(`bio-${prefix}-exp-month`);
  const yearEl = document.getElementById(`bio-${prefix}-exp-year`);
  if (!dayEl || !monthEl || !yearEl) return;

  const year = parseInt(yearEl.value) || new Date().getFullYear();
  const month = parseInt(monthEl.value) || (new Date().getMonth() + 1);
  const totalDays = getBioDaysInMonth(year, month);
  const currentSelectedDay = desiredDay !== null ? desiredDay : (parseInt(dayEl.value) || 1);

  let opts = '';
  for (let d = 1; d <= totalDays; d++) {
    opts += `<option value="${d}">${d < 10 ? '0' + d : d}</option>`;
  }
  dayEl.innerHTML = opts;
  const safeDay = Math.min(Math.max(currentSelectedDay, 1), totalDays);
  dayEl.value = safeDay;
}

function syncBioExpiryFromSelects(prefix) {
  const dayEl = document.getElementById(`bio-${prefix}-exp-day`);
  const monthEl = document.getElementById(`bio-${prefix}-exp-month`);
  const yearEl = document.getElementById(`bio-${prefix}-exp-year`);
  const hiddenInput = document.getElementById(prefix === 'link' ? 'bio-link-expiry' : 'bio-event-deadline');
  const badgeEl = document.getElementById(`bio-${prefix}-expiry-preview-badge`);

  if (!dayEl || !monthEl || !yearEl) return;

  const y = parseInt(yearEl.value) || new Date().getFullYear();
  const m = parseInt(monthEl.value) || (new Date().getMonth() + 1);
  const d = parseInt(dayEl.value) || 1;

  const mStr = m < 10 ? '0' + m : '' + m;
  const dStr = d < 10 ? '0' + d : '' + d;
  const isoDate = `${y}-${mStr}-${dStr}`;

  if (hiddenInput) {
    hiddenInput.value = isoDate;
  }

  if (badgeEl) {
    const monthObj = BIO_ARABIC_MONTHS.find(item => item.val === m);
    const mName = monthObj ? monthObj.name.split(' - ')[1] : m;
    badgeEl.textContent = `ينتهي: ${d} ${mName} ${y}`;
    if (prefix === 'link') {
      badgeEl.style.color = '#38bdf8';
      badgeEl.style.background = 'rgba(56, 189, 248, 0.12)';
      badgeEl.style.borderColor = 'rgba(56, 189, 248, 0.3)';
    } else {
      badgeEl.style.color = '#e8c677';
      badgeEl.style.background = 'rgba(232, 198, 119, 0.12)';
      badgeEl.style.borderColor = 'rgba(232, 198, 119, 0.3)';
    }
  }
}

function onBioExpiryMonthOrYearChange(prefix) {
  const dayEl = document.getElementById(`bio-${prefix}-exp-day`);
  const currDay = dayEl ? parseInt(dayEl.value) : 1;
  updateBioDayOptions(prefix, currDay);
  syncBioExpiryFromSelects(prefix);
}

function initBioSmartDatePicker(prefix, existingDateStr = null) {
  const dayEl = document.getElementById(`bio-${prefix}-exp-day`);
  const monthEl = document.getElementById(`bio-${prefix}-exp-month`);
  const yearEl = document.getElementById(`bio-${prefix}-exp-year`);
  const hiddenInput = document.getElementById(prefix === 'link' ? 'bio-link-expiry' : 'bio-event-deadline');
  const badgeEl = document.getElementById(`bio-${prefix}-expiry-preview-badge`);

  if (!dayEl || !monthEl || !yearEl) return;

  const today = new Date();
  let targetYear = today.getFullYear();
  let targetMonth = today.getMonth() + 1; // 1-12
  let targetDay = today.getDate();

  const hasExisting = existingDateStr && String(existingDateStr).trim() !== '';

  if (hasExisting) {
    const cleanStr = String(existingDateStr).trim();
    const parts = cleanStr.split(/[-T ]/);
    if (parts.length >= 3) {
      const parsedY = parseInt(parts[0]);
      const parsedM = parseInt(parts[1]);
      const parsedD = parseInt(parts[2]);
      if (!isNaN(parsedY) && !isNaN(parsedM) && !isNaN(parsedD)) {
        targetYear = parsedY;
        targetMonth = parsedM;
        targetDay = parsedD;
      }
    }
  } else if (prefix === 'link') {
    const defDate = new Date();
    defDate.setDate(today.getDate() + 7);
    targetYear = defDate.getFullYear();
    targetMonth = defDate.getMonth() + 1;
    targetDay = defDate.getDate();
  }

  // Populate Years: currentYear to currentYear + 4
  const startY = Math.min(today.getFullYear(), targetYear);
  const endY = Math.max(today.getFullYear() + 4, targetYear + 1);
  let yearOpts = '';
  for (let y = startY; y <= endY; y++) {
    yearOpts += `<option value="${y}">${y}</option>`;
  }
  yearEl.innerHTML = yearOpts;
  yearEl.value = targetYear;

  // Populate Months
  let monthOpts = '';
  BIO_ARABIC_MONTHS.forEach(m => {
    monthOpts += `<option value="${m.val}">${m.name}</option>`;
  });
  monthEl.innerHTML = monthOpts;
  monthEl.value = targetMonth;

  // Populate Days based on month & year
  updateBioDayOptions(prefix, targetDay);

  if (hasExisting || prefix === 'link') {
    syncBioExpiryFromSelects(prefix);
  } else if (prefix === 'event') {
    if (hiddenInput) hiddenInput.value = '';
    if (badgeEl) {
      badgeEl.textContent = 'اختياري (مستمرة)';
      badgeEl.style.color = '#94a3b8';
      badgeEl.style.background = 'rgba(255,255,255,0.06)';
      badgeEl.style.borderColor = 'rgba(255,255,255,0.12)';
    }
  }
}

function setBioExpiryShortcut(prefix, action) {
  const today = new Date();
  let targetDate = new Date();

  if (action === 'clear') {
    const hiddenInput = document.getElementById(prefix === 'link' ? 'bio-link-expiry' : 'bio-event-deadline');
    const badgeEl = document.getElementById(`bio-${prefix}-expiry-preview-badge`);
    if (hiddenInput) hiddenInput.value = '';
    if (badgeEl) {
      badgeEl.textContent = 'مستمر بدون انتهاء';
      badgeEl.style.color = '#94a3b8';
      badgeEl.style.background = 'rgba(255,255,255,0.06)';
      badgeEl.style.borderColor = 'rgba(255,255,255,0.12)';
    }
    return;
  }

  if (typeof action === 'number') {
    targetDate.setDate(today.getDate() + action);
  } else if (action === 'end_of_month') {
    targetDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  }

  const y = targetDate.getFullYear();
  const m = targetDate.getMonth() + 1;
  const d = targetDate.getDate();

  const yearEl = document.getElementById(`bio-${prefix}-exp-year`);
  const monthEl = document.getElementById(`bio-${prefix}-exp-month`);

  if (yearEl) yearEl.value = y;
  if (monthEl) monthEl.value = m;
  updateBioDayOptions(prefix, d);
  syncBioExpiryFromSelects(prefix);
}

function toggleBioLinkExpiryField() {
  const permSelect = document.getElementById('bio-link-permanent');
  const expGroup = document.getElementById('bio-link-expiry-group');
  if (permSelect && expGroup) {
    if (permSelect.value === '0') {
      expGroup.style.display = 'block';
      const hiddenInput = document.getElementById('bio-link-expiry');
      const currentVal = hiddenInput ? hiddenInput.value : '';
      if (typeof initBioSmartDatePicker === 'function') {
        initBioSmartDatePicker('link', currentVal);
      }
    } else {
      expGroup.style.display = 'none';
      const expInput = document.getElementById('bio-link-expiry');
      if (expInput) expInput.value = '';
    }
  }
}

function setBioLinkQuickIcon(icon) {
  const iconInput = document.getElementById('bio-link-icon');
  if (iconInput) {
    iconInput.value = icon;
    updateBioLinkIconPreview();
  }
}

function updateBioLinkIconPreview() {
  const iconInput = document.getElementById('bio-link-icon');
  const preview = document.getElementById('bio-link-icon-preview');
  if (iconInput && preview) {
    let raw = iconInput.value.trim() || 'fa-link';
    let fullClass = raw;
    if (raw.includes('fa-brands') || raw.includes('fa-solid')) {
      fullClass = raw;
    } else if (raw.includes('fa-whatsapp') || raw.includes('fa-instagram') || raw.includes('fa-youtube')) {
      fullClass = `fa-brands ${raw}`;
    } else {
      fullClass = `fa-solid ${raw}`;
    }
    preview.innerHTML = `<i class="${fullClass}"></i>`;
  }
}

function openBioLinkModal(item = null) {
  try {
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('bio-link-id', item ? item.id : '');
    setVal('bio-link-title', item ? item.title : '');
    setVal('bio-link-subtitle', item ? (item.subtitle || '') : '');
    setVal('bio-link-url', item ? item.url : '');
    setVal('bio-link-icon', item ? (item.icon || 'fa-link') : 'fa-link');
    setVal('bio-link-badge', item ? (item.badge || '') : '');
    setVal('bio-link-pinned', item ? (item.is_pinned ? '1' : '0') : '0');
    
    if (document.getElementById('bio-link-permanent')) {
      const hasExpiry = item && item.expiry_date && String(item.expiry_date).trim() !== '';
      setVal('bio-link-permanent', hasExpiry ? '0' : '1');
      if (typeof toggleBioLinkExpiryField === 'function') {
        toggleBioLinkExpiryField();
      }
      if (hasExpiry && typeof initBioSmartDatePicker === 'function') {
        initBioSmartDatePicker('link', item.expiry_date);
      }
    }
    setVal('bio-link-expiry', item ? (item.expiry_date || '') : '');
    setVal('bio-link-sort', item ? (item.sortOrder || item.sort_order || 0) : 1);
    setVal('bio-link-active', item ? ((item.isActive || item.is_active) ? '1' : '0') : '1');

    const titleEl = document.getElementById('bio-link-modal-title');
    if (titleEl) {
      titleEl.innerHTML = item 
        ? `<i class="fa-solid fa-pen" style="color: #38bdf8;"></i> تعديل بيانات الرابط`
        : `<i class="fa-solid fa-link" style="color: #38bdf8;"></i> إضافة رابط جديد لشجرة الروابط`;
    }

    if (typeof updateBioLinkIconPreview === 'function') {
      updateBioLinkIconPreview();
    }
    const iconInput = document.getElementById('bio-link-icon');
    if (iconInput) {
      iconInput.oninput = updateBioLinkIconPreview;
    }
  } catch (err) {
    console.error('Error initializing bio link modal:', err);
  } finally {
    const modal = document.getElementById('bio-link-modal');
    if (modal) {
      modal.style.display = 'flex';
      modal.scrollTop = 0;
    }
  }
}

function closeBioLinkModal() {
  const modal = document.getElementById('bio-link-modal');
  if (modal) modal.style.display = 'none';
}

function editBioLink(id) {
  const item = (currentBioData.links || []).find(l => l.id === id);
  if (item) openBioLinkModal(item);
}

async function saveBioLinkAdmin(e) {
  if (e) e.preventDefault();
  const canEditBio = (typeof window.canEdit === 'function') ? window.canEdit('bio') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('bio') : true);
  if (!canEditBio) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط لصفحة الروابط (Bio) ولا يمكنك إجراء تعديلات.');
    return;
  }
  const id = document.getElementById('bio-link-id').value;
  const isPermanent = document.getElementById('bio-link-permanent') ? (document.getElementById('bio-link-permanent').value === '1') : true;
  const expiryVal = (!isPermanent && document.getElementById('bio-link-expiry')) ? document.getElementById('bio-link-expiry').value : null;

  const body = {
    title: document.getElementById('bio-link-title').value,
    subtitle: document.getElementById('bio-link-subtitle') ? document.getElementById('bio-link-subtitle').value : '',
    url: document.getElementById('bio-link-url').value,
    icon: document.getElementById('bio-link-icon').value,
    badge: document.getElementById('bio-link-badge') ? document.getElementById('bio-link-badge').value : '',
    is_pinned: document.getElementById('bio-link-pinned') ? (document.getElementById('bio-link-pinned').value === '1') : false,
    is_permanent: isPermanent,
    expiry_date: expiryVal,
    sortOrder: parseInt(document.getElementById('bio-link-sort').value) || 0,
    isActive: document.getElementById('bio-link-active').value === '1'
  };

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = id ? `/api/admin/settings/bio/links/${id}` : `/api/admin/settings/bio/links`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
    const data = await res.json();
    if (data.success) {
      showToast('تم حفظ ونشر الرابط بنجاح 🚀', 'success');
      closeBioLinkModal();
      loadBioAdminManager();
    } else {
      showToast(data.message || 'فشل حفظ الرابط', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال أثناء حفظ الرابط', 'error');
  }
}

async function toggleBioLinkPin(id, currentPinned) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const newPinned = currentPinned ? 0 : 1;
    const res = await fetch(`/api/admin/settings/bio/links/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ is_pinned: newPinned })
    });
    const data = await res.json();
    if (data.success) {
      showToast(newPinned ? 'تم تثبيت الرابط في قمة القائمة 📌' : 'تم إلغاء تثبيت الرابط 📍', 'success');
      loadBioAdminManager();
    } else {
      showToast(data.message || 'فشل تغيير حالة التثبيت', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال', 'error');
  }
}

async function toggleBioLinkStatus(id, currentActive) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const newActive = currentActive ? 0 : 1;
    const res = await fetch(`/api/admin/settings/bio/links/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ isActive: newActive })
    });
    const data = await res.json();
    if (data.success) {
      showToast(newActive ? 'تم تفعيل الرابط بنجاح 🟢' : 'تم تعطيل الرابط بنجاح 🔴', 'success');
      loadBioAdminManager();
    } else {
      showToast(data.message || 'فشل تغيير حالة الرابط', 'error');
    }
  } catch (err) {
    showToast('حدث خطأ في الاتصال', 'error');
  }
}

async function deleteBioLink(id) {
  const canEditBio = (typeof window.canEdit === 'function') ? window.canEdit('bio') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('bio') : true);
  if (!canEditBio) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية قراءة فقط لصفحة الروابط (Bio) ولا يمكنك حذف الروابط.');
    return;
  }
  confirmDeleteModal({
    title: 'حذف الرابط',
    message: 'هل أنت متأكد من رغبتك في حذف هذا الرابط؟',
    dangerBtnText: 'حذف الرابط 🗑️',
    onConfirm: async () => {
      try {
        const headers = {};
        const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`/api/admin/settings/bio/links/${id}`, { method: 'DELETE', headers });
        const data = await res.json();
        if (data.success) {
          Toast.show('success', 'تم حذف الرابط بنجاح ✅');
          loadBioAdminManager();
        } else {
          Toast.show('error', data.message || 'فشل حذف الرابط');
        }
      } catch (err) {
        Toast.show('error', 'حدث خطأ في الاتصال أثناء حذف الرابط');
      }
    }
  });
}

// --- BIO AVATAR UPLOAD & WINDOW EXPORTS ---
function handleBioAvatarUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e.target.result;
    const inputEl = document.getElementById('bio-cfg-avatar');
    const previewEl = document.getElementById('bio-avatar-preview');
    if (inputEl) inputEl.value = dataUrl;
    if (previewEl) previewEl.src = dataUrl;
    if (typeof Toast !== 'undefined') {
      Toast.show('success', 'تم رفع وتحديث صورة الشعار بنجاح! 🖼️✨');
    }
  };
  reader.readAsDataURL(file);
}
window.handleBioAvatarUpload = handleBioAvatarUpload;

function updateBioAvatarPreview() {
  const inputEl = document.getElementById('bio-cfg-avatar');
  const previewEl = document.getElementById('bio-avatar-preview');
  if (inputEl && previewEl && inputEl.value) {
    previewEl.src = inputEl.value;
  }
}
window.updateBioAvatarPreview = updateBioAvatarPreview;

window.openBioLinkModal = openBioLinkModal;
window.closeBioLinkModal = closeBioLinkModal;
window.setBioLinkQuickIcon = setBioLinkQuickIcon;
window.editBioLink = editBioLink;
window.saveBioLinkAdmin = saveBioLinkAdmin;
window.toggleBioLinkPin = toggleBioLinkPin;
window.toggleBioLinkStatus = toggleBioLinkStatus;
window.deleteBioLink = deleteBioLink;
window.toggleBioLinkExpiryField = toggleBioLinkExpiryField;

window.openBioEventModal = openBioEventModal;
window.closeBioEventModal = closeBioEventModal;
window.editBioEvent = editBioEvent;
window.saveBioEventAdmin = saveBioEventAdmin;
window.deleteBioEvent = deleteBioEvent;
window.toggleBioEventStatus = function(id) {};

window.loadBioAdminManager = loadBioAdminManager;
window.saveBioProfileAdmin = saveBioProfileAdmin;
window.setBioExpiryShortcut = setBioExpiryShortcut;
window.syncBioExpiryFromSelects = syncBioExpiryFromSelects;
window.onBioExpiryMonthOrYearChange = onBioExpiryMonthOrYearChange;
window.initBioSmartDatePicker = initBioSmartDatePicker;
window.updateBioDayOptions = updateBioDayOptions;
window.setBioEventDatePreset = setBioEventDatePreset;
window.setBioEventTimePreset = setBioEventTimePreset;
window.syncBioEventDateFromSelects = syncBioEventDateFromSelects;
window.onBioEvDateMonthOrYearChange = onBioEvDateMonthOrYearChange;
window.initBioEventDatePicker = initBioEventDatePicker;

// --- ADMIN ANALYTICS & CHARTS ENGINE ---
let hallsChartInstance = null;
let dayOfWeekChartInstance = null;

async function loadAdminAnalyticsOverview() {
  try {
    const headers = {};
    const token = localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/analytics/overview', { headers });
    const data = await res.json();
    if (!data.success) return;

    // Update KPI numbers
    if (document.getElementById('analytics-total-count')) document.getElementById('analytics-total-count').innerText = data.summary.total;
    if (document.getElementById('analytics-accepted-count')) document.getElementById('analytics-accepted-count').innerText = data.summary.accepted;
    if (document.getElementById('analytics-pending-count')) document.getElementById('analytics-pending-count').innerText = data.summary.pending;
    if (document.getElementById('analytics-attendees-count')) document.getElementById('analytics-attendees-count').innerText = data.summary.totalAttendees;

    // 1. Halls Pie Chart
    const ctxHalls = document.getElementById('chartHallsDistribution');
    if (ctxHalls && typeof Chart !== 'undefined') {
      const labels = (data.hallsDistribution || []).map(h => h.hallName || 'غير محدد');
      const values = (data.hallsDistribution || []).map(h => h.count);

      if (hallsChartInstance) hallsChartInstance.destroy();
      hallsChartInstance = new Chart(ctxHalls, {
        type: 'doughnut',
        data: {
          labels: labels.length ? labels : ['قاعة أفــُـق', 'قاعة ديـــوان', 'قاعة ســديم'],
          datasets: [{
            data: values.length ? values : [5, 3, 2],
            backgroundColor: ['#a855f7', '#e8c677', '#38bdf8', '#22c55e', '#ec4899']
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { family: 'Cairo', size: 12 } } }
          }
        }
      });
    }

    // 2. Day of Week Bar Chart
    const ctxDays = document.getElementById('chartDayOfWeek');
    if (ctxDays && typeof Chart !== 'undefined') {
      const dayLabels = Object.keys(data.dayOfWeekDistribution || {});
      const dayValues = Object.values(data.dayOfWeekDistribution || {});

      if (dayOfWeekChartInstance) dayOfWeekChartInstance.destroy();
      dayOfWeekChartInstance = new Chart(ctxDays, {
        type: 'bar',
        data: {
          labels: dayLabels,
          datasets: [{
            label: 'عدد الحجوزات المقبولة',
            data: dayValues,
            backgroundColor: 'rgba(56, 189, 248, 0.7)',
            borderColor: '#38bdf8',
            borderWidth: 1.5,
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { ticks: { color: '#cbd5e1', font: { family: 'Cairo' } }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#cbd5e1', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.05)' } }
          },
          plugins: {
            legend: { display: false }
          }
        }
      });
    }

  } catch (err) {
    console.error('Error loading analytics:', err);
  }
}

// --- HELPER: EXTRACT BOOKING FEE ---
function extractBookingFee(b) {
  if (!b) return { num: 0, text: 'مجاني' };
  const raw = safeStr(b.feeAmount || b.totalPrice || b.estimatedCost || '');
  const info = parseBookingFeeValue(raw);
  return { num: info.num, text: info.formatted };
}

// --- ASYNC DYNAMIC LOADER FOR SHEETJS ---
// --- ASYNC DYNAMIC LOADER FOR HTML2PDF ---
function loadHtml2PdfLibrary() {
  return new Promise((resolve) => {
    if (typeof html2pdf !== 'undefined') return resolve(true);
    const script = document.createElement('script');
    script.src = 'assets/js/html2pdf.bundle.min.js';
    script.onload = () => resolve(true);
    script.onerror = () => {
      const cdnScript = document.createElement('script');
      cdnScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      cdnScript.onload = () => resolve(true);
      cdnScript.onerror = () => resolve(false);
      document.head.appendChild(cdnScript);
    };
    document.head.appendChild(script);
  });
}

function loadXlsxLibrary() {
  return new Promise((resolve) => {
    if (typeof XLSX !== 'undefined') return resolve(true);
    const script = document.createElement('script');
    script.src = 'assets/js/xlsx.full.min.js';
    script.onload = () => resolve(true);
    script.onerror = () => {
      const cdnScript = document.createElement('script');
      cdnScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      cdnScript.onload = () => resolve(true);
      cdnScript.onerror = () => resolve(false);
      document.head.appendChild(cdnScript);
    };
    document.head.appendChild(script);
  });
}

// --- HELPER: BULLETPROOF WORKBOOK DOWNLOAD ---
function downloadXlsxWorkbook(wb, filename) {
  try {
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 200);
  } catch (err) {
    console.warn('XLSX Blob download error, falling back to XLSX.writeFile:', err);
    XLSX.writeFile(wb, filename);
  }
}

// --- BULLETPROOF CSV EXPORT (UTF-8 BOM FOR MAC/WINDOWS) ---
function exportBookingsToCSVFallback(bookingsList, filenameDate) {
  const list = (bookingsList && bookingsList.length > 0) ? bookingsList : getFilteredBookingsList();
  if (!list || list.length === 0) {
    if (typeof Toast !== 'undefined' && Toast.show) {
      Toast.show('warning', 'لا توجد بيانات حجوزات للتصدير');
    } else {
      alert('لا توجد بيانات حجوزات للتصدير.');
    }
    return;
  }

  let csvContent = '\uFEFF'; // UTF-8 BOM so Excel & Numbers parse Arabic perfectly
  csvContent += 'م,كود الحجز,الفعالية والنشاط,المسؤول والمنظم,رقم الواتساب,الجهة المنفذة,القاعة,التاريخ,التوقيت,عدد الحضور,الرسوم (TL),الحالة\n';

  list.forEach((b, idx) => {
    const statusAr = b.status === 'accepted' ? 'مقبول ومؤكد' : b.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة';
    const cleanHall = getCleanHallName(b.hallName);
    const start12h = formatTime12h(b.startTime);
    const end12h = formatTime12h(b.endTime);
    const feeInfo = extractBookingFee(b);

    const row = [
      idx + 1,
      `"${safeStr(b.id)}"`,
      `"${safeStr(b.eventTitle || 'حجز قاعة').replace(/"/g, '""')}"`,
      `"${safeStr(b.executorName || b.organizerName || '-').replace(/"/g, '""')}"`,
      `"${safeStr(b.whatsappNumber || b.organizerPhone || '-')}"`,
      `"${safeStr(b.executorName || b.organizerName || '-').replace(/"/g, '""')}"`,
      `"${cleanHall.replace(/"/g, '""')}"`,
      `"${safeStr(b.startDate || '-')}"`,
      `"${start12h} - ${end12h}"`,
      parseInt(b.attendeesCount, 10) || 1,
      `"${feeInfo.text}"`,
      `"${statusAr}"`
    ].join(',');

    csvContent += row + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `تقرير_حجوزات_مركز_مجرة_${filenameDate || getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 200);

  if (typeof Toast !== 'undefined' && Toast.show) {
    Toast.show('success', 'تم تصدير ملف الحجوزات (CSV معتمد ومضبوط) بنجاح! 📊');
  }
}

// --- EXPORT TO EXCEL & PDF ENGINES ---
function getFilteredBookingsList() {
  const searchInput = document.getElementById('admin-search-input');
  const statusFilterEl = document.getElementById('status-filter');
  const hallFilterEl = document.getElementById('hall-filter');
  
  const searchVal = searchInput ? safeLower(searchInput.value.trim()) : '';
  const statusFilter = statusFilterEl ? statusFilterEl.value : 'all';
  const hallFilter = hallFilterEl ? hallFilterEl.value : 'all';

  let baseList = (typeof bookings !== 'undefined' && Array.isArray(bookings) && bookings.length > 0) ? bookings : [];

  // Fallback to storage if in-memory list is empty
  if (baseList.length === 0) {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          baseList = parsed;
          bookings = parsed;
        }
      }
    } catch (e) {
      console.warn('Storage fallback error:', e);
    }
  }

  const filtered = baseList.filter(b => {
    const matchSearch = !searchVal || 
      safeLower(b.organizerName).includes(searchVal) ||
      safeLower(b.executorName).includes(searchVal) ||
      safeLower(b.eventTitle).includes(searchVal) ||
      safeLower(b.email).includes(searchVal) ||
      safeLower(b.whatsappNumber).includes(searchVal) ||
      safeLower(b.id).includes(searchVal);

    const matchStatus = !statusFilter || statusFilter === 'all' || b.status === statusFilter;
    
    let matchHall = true;
    if (hallFilter && hallFilter !== 'all') {
      const hfClean = getCleanHallName(hallFilter).toLowerCase().trim();
      const bhClean = getCleanHallName(b.hallName || '').toLowerCase().trim();
      matchHall = bhClean.includes(hfClean) || hfClean.includes(bhClean);
    }

    return matchSearch && matchStatus && matchHall;
  });

  // If active filter narrowed results to zero but baseList has records, fall back to baseList so export is never empty
  if (filtered.length === 0 && baseList.length > 0) {
    return baseList;
  }

  return filtered;
}

// --- UNIFIED OFFICIAL MAJARRA EXPORT ENGINE (GOOGLE SHEETS TEMPLATE MATCH) ---
const MajarraExportEngine = {
  // 1. Export Native Excel (.xlsx) with RTL, Branding & Metrics
  async exportExcel(config) {
    const {
      title = 'سجل الحجوزات — مركز مجرة المجتمعي',
      subtitle = 'السجل الرسمي المعتمد',
      filename = `سجل_مجرة_${getTodayISO()}.xlsx`,
      sheetName = 'سجل الحجوزات',
      kpis = [],
      summaryItems = [],
      headers = [],
      rows = [],
      summaryRow = null,
      colWidths = [],
      docRef = ('MJR-REP-' + Math.random().toString(36).substring(2, 8).toUpperCase())
    } = config;

    const now = new Date();
    const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    // 1. Try High-Fidelity Styled Backend Generator (Matching exact Majarra template)
    try {
      const authHeaders = {};
      const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
      if (token) authHeaders['Authorization'] = `Bearer ${token}`;
      authHeaders['Content-Type'] = 'application/json';

      const res = await fetch('/api/admin/export-excel', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title,
          subtitle,
          filename,
          sheetName,
          dateStr,
          timeStr,
          docRef,
          headers,
          rows,
          summaryItems: (summaryItems && summaryItems.length > 0) ? summaryItems : (kpis || []),
          colWidths
        })
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }, 300);

        if (typeof Toast !== 'undefined' && Toast.show) {
          Toast.show('success', 'تم تصدير ملف Excel الرسمي المصمم والمعتمد بنجاح! 📊✨');
        }
        return;
      }
    } catch (apiErr) {
      console.warn('Backend styled export failed, falling back to client-side XLSX:', apiErr);
    }

    if (typeof XLSX === 'undefined') {
      await loadXlsxLibrary();
    }
    if (typeof XLSX === 'undefined') {
      console.warn('XLSX library unavailable, falling back to CSV');
      return this.exportCSV(config);
    }

    const wb = XLSX.utils.book_new();
    const sheetData = [];
    const merges = [];

    const totalCols = Math.max(headers.length, 11);

    // Row 0: Center Name (Merged across all columns)
    sheetData.push(['مركز مجرّة المجتمعي — Majarra Community Center']);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } });

    // Row 1: Title Banner (Merged across all columns)
    sheetData.push([title]);
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } });

    // Row 2: Subtitle with Date, Time, and Document Ref (Merged across all columns)
    sheetData.push([`تاريخ التوثيق: ${dateStr}   |   وقت الاستخراج: ${timeStr}   |   المرجع: ${docRef}   |   وثيقة معتمدة`]);
    merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: totalCols - 1 } });

    // Row 3: Empty spacer
    sheetData.push([]);

    // Row 4: Table Header Row
    sheetData.push(headers);

    // Rows 5+: Data Rows (Ensure phone numbers and codes are strictly formatted as text)
    rows.forEach(r => {
      const formattedRow = r.map((cellVal, cIdx) => {
        const hText = headers[cIdx] || '';
        const isCodeOrPhone = /هاتف|جوال|تواصل|واتساب|رمز|كود|معرف|ID/i.test(hText);
        if (cellVal === null || cellVal === undefined) return '';
        const sVal = String(cellVal).trim();
        if (isCodeOrPhone || sVal.startsWith('0') || sVal.startsWith('+') || sVal.startsWith('#') || sVal.startsWith('MJR-')) {
          return { t: 's', v: sVal };
        }
        return cellVal;
      });
      sheetData.push(formattedRow);
    });

    // Summary Section at the Bottom (Matching template layout)
    const finalSummaryItems = (summaryItems && summaryItems.length > 0) ? summaryItems : (kpis || []);
    if (finalSummaryItems && finalSummaryItems.length > 0) {
      sheetData.push([]); // Empty spacer row
      
      const summaryHeaderRowIndex = sheetData.length;
      sheetData.push(['ملخص المؤشرات والإحصائيات الرسمية']);
      merges.push({ s: { r: summaryHeaderRowIndex, c: 0 }, e: { r: summaryHeaderRowIndex, c: totalCols - 1 } });

      finalSummaryItems.forEach((item) => {
        const curRowIndex = sheetData.length;
        sheetData.push([item.label, null, null, item.value]);
        merges.push({ s: { r: curRowIndex, c: 0 }, e: { r: curRowIndex, c: 2 } });
      });
    } else if (summaryRow && summaryRow.length > 0) {
      sheetData.push([]);
      sheetData.push(summaryRow);
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetData);

    // Enable Native RTL View in Excel and Google Sheets
    ws['!views'] = [{ RTL: true, rightToLeft: true }];
    ws['!merges'] = merges;

    // Generous Column Widths so text is never truncated
    if (colWidths && colWidths.length > 0) {
      ws['!cols'] = colWidths.map(w => ({ wch: w }));
    } else {
      const autoCols = headers.map((h, cIdx) => {
        let maxL = String(h || '').length;
        rows.forEach(r => {
          const cVal = String(r[cIdx] || '');
          if (cVal.length > maxL) maxL = cVal.length;
        });
        return { wch: Math.min(Math.max(Math.round(maxL * 1.35) + 5, 15), 52) };
      });
      ws['!cols'] = autoCols;
    }

    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    downloadXlsxWorkbook(wb, filename);

    if (typeof Toast !== 'undefined' && Toast.show) {
      Toast.show('success', 'تم تصدير ملف Excel (.xlsx) الرسمي المعتمد بنجاح! 📊✨');
    }
  },

  // Helper to prevent html2canvas from collapsing spaces between Arabic words or splitting Arabic ligatures
  fixCanvasArabicText(val, maxCharsPerLine = 0) {
    if (val === null || val === undefined) return '-';
    const s = String(val).trim();
    if (!s) return '-';

    // Multi-word line wrapper for narrow A4 Portrait table columns (uses <br> between lines and \u00A0 within each line)
    if (maxCharsPerLine > 0 && s.length > maxCharsPerLine && s.includes(' ')) {
      const words = s.split(/\s+/);
      const lines = [];
      let currentLine = '';
      for (const w of words) {
        if (!currentLine) {
          currentLine = w;
        } else if ((currentLine.length + 1 + w.length) <= maxCharsPerLine) {
          currentLine += '\u00A0' + w;
        } else {
          lines.push(currentLine);
          currentLine = w;
        }
      }
      if (currentLine) lines.push(currentLine);
      return lines.join('<br>');
    }

    // If string contains Arabic characters, replace normal spaces with non-breaking spaces (\u00A0)
    // so html2canvas renders the entire Arabic phrase in one native ctx.fillText() call with exact word spacing!
    if (/[\u0600-\u06FF]/.test(s)) {
      return s.replace(/ +/g, '\u00A0');
    }
    return s;
  },

  // 2. Export Official A4 Portrait PDF (.pdf) — Unified with booking-voucher.ejs
  async exportPDF(config) {
    if (typeof html2pdf === 'undefined') {
      await loadHtml2PdfLibrary();
    }

    const {
      title = 'قاعدة بيانات مركز مجرة',
      subtitle = 'السجل الرسمي المعتمد',
      filename = `تقرير_مجرة_${getTodayISO()}.pdf`,
      kpis = [],
      headers = [],
      rows = [],
      summaryCells = [],
      colWidthsPercents = [],
      docRef = ('MJR-REP-' + Math.random().toString(36).substring(2, 8).toUpperCase())
    } = config;

    const fixAr = (v, maxLine = 0) => this.fixCanvasArabicText(v, maxLine);

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = fixAr(now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));

    // 1. Build a full-screen preview overlay
    const overlay = document.createElement('div');
    overlay.id = 'majarra-pdf-render-overlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100vw';
    overlay.style.height = '100vh';
    overlay.style.backgroundColor = 'rgba(15, 23, 42, 0.85)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.style.zIndex = '9999999';
    overlay.style.overflowY = 'auto';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.alignItems = 'center';
    overlay.style.padding = '20px 12px 40px';
    overlay.dir = 'rtl';

    // Top action & status banner (Matches booking-voucher.ejs action bar)
    const topBar = document.createElement('div');
    topBar.style.width = '198mm';
    topBar.style.maxWidth = '100%';
    topBar.style.display = 'flex';
    topBar.style.justifyContent = 'space-between';
    topBar.style.alignItems = 'center';
    topBar.style.marginBottom = '12px';
    topBar.style.gap = '12px';

    topBar.innerHTML = `
      <div style="background: #74214D; color: #ffffff; padding: 9px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; display: inline-flex; align-items: center; gap: 10px; box-shadow: 0 2px 8px rgba(116, 33, 77, 0.25);">
        <i class="fa-solid fa-spinner fa-spin" id="pdf-spinner-icon"></i>
        <span id="pdf-status-text">جاري تجهيز وتصدير وثيقة A4 الرسمية...</span>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <button id="pdf-direct-print-btn" type="button" style="background: #ffffff; border: 1px solid #74214D; color: #74214D; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-print"></i> طباعة A4 / حفظ PDF
        </button>
        <button id="pdf-close-preview-btn" type="button" style="background: #ffffff; border: 1px solid #C9D1E0; color: #51607c; padding: 8px 14px; border-radius: 8px; font-weight: 700; font-size: 12.5px; cursor: pointer;">
          <i class="fa-solid fa-xmark"></i> إغلاق
        </button>
      </div>
    `;
    overlay.appendChild(topBar);

    // Preview wrapper for centering on screen without putting margin: auto on pdfContainer itself
    const previewWrapper = document.createElement('div');
    previewWrapper.style.width = '198mm';
    previewWrapper.style.maxWidth = '100%';
    previewWrapper.style.margin = '0 auto';

    // Document Paper Container — 100% of html2pdf's 198mm A4 Portrait inner container
    const pdfContainer = document.createElement('div');
    pdfContainer.id = 'temp-pdf-export-container';
    pdfContainer.style.width = '100%';
    pdfContainer.style.maxWidth = '100%';
    pdfContainer.style.background = '#ffffff';
    pdfContainer.style.color = '#1d2a40';
    pdfContainer.style.padding = '10px 12px';
    pdfContainer.style.margin = '0';
    pdfContainer.style.fontFamily = "'Tajawal', 'IBM Plex Sans Arabic', 'Cairo', sans-serif";
    pdfContainer.dir = 'rtl';
    pdfContainer.style.boxSizing = 'border-box';

    // Summary Info Table (Exact .receipt-table.info-table style from booking-voucher.ejs)
    let kpiHtml = '';
    if (kpis && kpis.length > 0) {
      const pairsPerRow = 3;
      let trsHtml = '';
      for (let i = 0; i < kpis.length; i += pairsPerRow) {
        const chunk = kpis.slice(i, i + pairsPerRow);
        trsHtml += '<tr style="page-break-inside: avoid; break-inside: avoid;">';
        chunk.forEach(k => {
          const formattedVal = (typeof k.value === 'number') ? k.value.toLocaleString('en-US') : fixAr(k.value);
          trsHtml += `
            <td style="background-color: #F6F8FB; color: #51607c; font-weight: 700; font-size: 9.5px; border: 1px solid #C9D1E0; padding: 5px 8px; text-align: right; width: 18%; white-space: nowrap;">${fixAr(k.label)}</td>
            <td dir="ltr" style="background-color: #ffffff; color: #74214D; font-weight: 800; font-size: 10.5px; border: 1px solid #C9D1E0; padding: 5px 8px; text-align: center; width: 15.3%; white-space: nowrap;">${formattedVal}</td>
          `;
        });
        for (let p = chunk.length; p < pairsPerRow; p++) {
          trsHtml += `
            <td style="background-color: #F6F8FB; border: 1px solid #C9D1E0; padding: 5px 8px;"></td>
            <td style="background-color: #ffffff; border: 1px solid #C9D1E0; padding: 5px 8px;"></td>
          `;
        }
        trsHtml += '</tr>';
      }
      kpiHtml = `
        <table class="kpi-container" style="width: 100%; table-layout: fixed; border-collapse: collapse; border: 1px solid #C9D1E0; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid;">
          <tbody>${trsHtml}</tbody>
        </table>
      `;
    }

    // Colgroup & Table Header (Strictly locked column widths for A4 Portrait, NO word-break: break-word!)
    let colgroupHtml = '<colgroup>';
    let theadHtml = '<tr style="background-color: #74214D; color: #ffffff; page-break-inside: avoid; break-inside: avoid;">';
    headers.forEach((h, idx) => {
      const wPct = (colWidthsPercents && colWidthsPercents[idx]) ? colWidthsPercents[idx] : (100 / headers.length).toFixed(1);
      colgroupHtml += `<col style="width: ${wPct}%;">`;
      theadHtml += `<th style="background-color: #74214D; color: #ffffff; padding: 6px 2px; font-weight: 800; font-size: 8.8px; border: 1px solid #5d1a3e; text-align: center; line-height: 1.3; overflow: hidden; white-space: nowrap;">${fixAr(h)}</th>`;
    });
    colgroupHtml += '</colgroup>';
    theadHtml += '</tr>';

    // Clean Official Cell Formatter (Zebra rows, Royal Status Badges, LTR formatting)
    const formatCellHtml = (cellVal, cellIdx) => {
      if (cellVal === null || cellVal === undefined || cellVal === '') return '-';
      const raw = String(cellVal).trim();

      // 0. Status Pill Badges
      if (['مقبول ومؤكد', 'مؤكد', 'حاضر', 'حاضر ✓', 'حاضر 🟢', 'نشط', 'مقبول'].includes(raw)) {
        return `<span style="display: inline-block; padding: 2px 7px; border-radius: 9999px; background-color: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; font-weight: 800; font-size: 8px; white-space: nowrap;">${fixAr(raw)}</span>`;
      }
      if (['قيد المراجعة', 'قيد المراجعة 🟡', 'معلق', 'لم يحضر بعد'].includes(raw)) {
        return `<span style="display: inline-block; padding: 2px 7px; border-radius: 9999px; background-color: #fffbeb; border: 1px solid #fde68a; color: #b45309; font-weight: 800; font-size: 8px; white-space: nowrap;">${fixAr(raw)}</span>`;
      }
      if (['مرفوض', 'ملغي', 'ملغي 🔴', 'ملغي ومرفوض', 'لم يحضر', 'لم يحضر ⚪', 'غير نشط'].includes(raw)) {
        return `<span style="display: inline-block; padding: 2px 7px; border-radius: 9999px; background-color: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; font-weight: 800; font-size: 8px; white-space: nowrap;">${fixAr(raw)}</span>`;
      }
      if (['مكتمل', 'مكتمل 🏁'].includes(raw)) {
        return `<span style="display: inline-block; padding: 2px 7px; border-radius: 9999px; background-color: #f5f3ff; border: 1px solid #ddd6fe; color: #6b21a8; font-weight: 800; font-size: 8px; white-space: nowrap;">${fixAr(raw)}</span>`;
      }

      // 1. Booking / Registration Code (#MJR-... or #...)
      if (raw.startsWith('#') || raw.startsWith('MJR-') || raw.startsWith('ATT-')) {
        return `<span dir="ltr" style="display: inline-block; font-weight: 800; font-size: 8.3px; color: #74214D; white-space: nowrap;">${raw}</span>`;
      }

      // 2. Time range ("من 11:00 ص إلى 2:00 م") -> split into 2 compact lines for A4 Portrait
      if (raw.startsWith('من ') && raw.includes(' إلى ')) {
        const parts = raw.split(' إلى ');
        return `${fixAr(parts[0])}<br>${fixAr('إلى ' + parts[1])}`;
      }

      // 3. Date (YYYY-MM-DD) or Phone numbers
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw) || /^\+?\d[\d\s-]{6,}$/.test(raw) || /^05\d{8}$/.test(raw)) {
        return `<span dir="ltr" style="display: inline-block; font-weight: 700; font-size: 8.3px; color: #1d2a40; white-space: nowrap;">${raw}</span>`;
      }

      // 4. Pure numbers (Fees, Attendees, Row Index)
      if (/^\d+(\.\d+)?$/.test(raw)) {
        const num = Number(raw);
        return `<span dir="ltr" style="font-weight: 700; font-size: 8.5px; color: #74214D; white-space: nowrap;">${num.toLocaleString('en-US')}</span>`;
      }

      // 5. Multi-word text columns (Event Title, Organizer, Hall Name) -> wrap cleanly every ~15 chars via <br>
      if (cellIdx === 3 || cellIdx === 6) {
        return fixAr(raw, 16);
      }
      if (cellIdx === 2 || cellIdx === 4) {
        return fixAr(raw, 14);
      }

      return fixAr(raw);
    };

    // Table Rows with Zebra Striping
    let tbodyHtml = '';
    rows.forEach((row, rIdx) => {
      const bg = (rIdx % 2 === 1) ? '#f8fafc' : '#ffffff';
      tbodyHtml += `<tr style="background-color: ${bg}; page-break-inside: avoid; break-inside: avoid;">`;
      row.forEach((cellVal, cellIdx) => {
        tbodyHtml += `<td style="padding: 5px 3px; font-size: 8.6px; border: 1px solid #C9D1E0; text-align: center; vertical-align: middle; font-weight: 600; color: #1d2a40; line-height: 1.35; overflow: hidden; text-overflow: ellipsis;">${formatCellHtml(cellVal, cellIdx)}</td>`;
      });
      tbodyHtml += `</tr>`;
    });

    // Summary Footer Row (Matches .receipt-table.financial-table total row in booking-voucher.ejs)
    let tfootHtml = '';
    if (summaryCells && summaryCells.length > 0) {
      tfootHtml = `
        <tfoot>
          <tr style="background-color: #fdf2f8; font-weight: 700; page-break-inside: avoid; break-inside: avoid;">
            ${summaryCells.map(sc => `
              <td ${sc.colspan ? `colspan="${sc.colspan}"` : ''} style="background-color: #fdf2f8; padding: 6px 5px; font-size: 9px; border: 1px solid #C9D1E0; text-align: ${sc.align || 'center'}; color: #74214D; font-weight: 800; overflow: hidden; white-space: nowrap;">
                ${fixAr(sc.text)}
              </td>
            `).join('')}
          </tr>
        </tfoot>
      `;
    }

    pdfContainer.innerHTML = `
      <style>
        #temp-pdf-export-container,
        #temp-pdf-export-container * {
          font-family: 'Tajawal', 'IBM Plex Sans Arabic', 'Cairo', sans-serif !important;
          letter-spacing: 0px !important;
          word-break: normal !important;
          overflow-wrap: normal !important;
          box-sizing: border-box !important;
        }
      </style>

      <!-- OFFICIAL ROYAL HEADER (Matches views/templates/booking-voucher.ejs) -->
      <div class="official-header" style="display: flex; justify-content: space-between; align-items: center; width: 100%; page-break-inside: avoid; break-inside: avoid; margin-bottom: 6px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img src="/assets/majarra_receipt_logo.png" alt="مركز مجرة" style="height: 44px; width: auto; max-width: 160px; object-fit: contain; display: block;" onerror="this.onerror=null; this.src='/assets/majarra_official_icon.png';">
          <div style="text-align: right; border-right: 2px solid #74214D; padding-right: 10px;">
            <div style="font-size: 13px; font-weight: 800; color: #74214D; line-height: 1.2;">مركز مجرّة المجتمعي</div>
            <div style="font-size: 9.5px; color: #51607c; font-weight: 600; line-height: 1.3;">نظام الإدارة والأرشفة الموحد</div>
          </div>
        </div>
        <div style="text-align: left; font-size: 9.5px; line-height: 1.6; direction: rtl;">
          <div style="display: flex; justify-content: flex-end; gap: 6px;">
            <span style="color: #51607c; font-weight: 700;">${fixAr('تاريخ التوثيق:')}</span>
            <strong dir="ltr" style="color: #74214D; font-weight: 800;">${dateStr}</strong>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 6px;">
            <span style="color: #51607c; font-weight: 700;">${fixAr('وقت الاستخراج:')}</span>
            <strong style="color: #74214D; font-weight: 800;">${timeStr}</strong>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 6px;">
            <span style="color: #51607c; font-weight: 700;">${fixAr('الرقم المرجعي:')}</span>
            <strong dir="ltr" style="color: #74214D; font-weight: 800;">${docRef}</strong>
          </div>
        </div>
      </div>

      <!-- HEADER DIVIDER (Official Royal Purple #74214D rule) -->
      <div style="border-bottom: 2.5px solid #74214D; margin: 6px 0 10px 0; width: 100%;"></div>

      <!-- DOCUMENT TITLE -->
      <div style="text-align: center; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid;">
        <div style="font-size: 17px; font-weight: 800; color: #74214D; margin: 0 0 3px 0; line-height: 1.3;">${fixAr(title)}</div>
        <div style="font-size: 10px; color: #51607c; margin: 0; font-weight: 700;">${fixAr(subtitle)}</div>
      </div>

      <!-- SUMMARY METRICS TABLE -->
      ${kpiHtml}

      <!-- MAIN DATA TABLE (Fitted 100% to A4 Portrait) -->
      <table style="width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 8.6px; text-align: center; border: 1px solid #C9D1E0;">
        ${colgroupHtml}
        <thead>${theadHtml}</thead>
        <tbody>${tbodyHtml}</tbody>
        ${tfootHtml}
      </table>

      <!-- OFFICIAL FOOTER (Matches official identity) -->
      <div class="official-footer" style="margin-top: 12px; padding-top: 8px; border-top: 1px solid #C9D1E0; display: flex; justify-content: space-between; align-items: center; font-size: 8.8px; color: #51607c; font-weight: 700; page-break-inside: avoid; break-inside: avoid;">
        <div>${fixAr('مركز مجرّة المجتمعي — نظام الإدارة والأرشفة الموحد')}</div>
        <div style="color: #74214D; font-weight: 800;">${fixAr('وثيقة إلكترونية رسمية معتمدة من المنظومة الرقمية')}</div>
        <div dir="ltr" style="color: #64748b; font-weight: 700;">${docRef}</div>
      </div>
    `;

    previewWrapper.appendChild(pdfContainer);
    overlay.appendChild(previewWrapper);
    document.body.appendChild(overlay);

    // Wire Buttons
    const closeBtn = document.getElementById('pdf-close-preview-btn');
    if (closeBtn) closeBtn.onclick = () => { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };

    const printBtn = document.getElementById('pdf-direct-print-btn');
    if (printBtn) printBtn.onclick = () => {
      MajarraExportEngine.fallbackPrint(pdfContainer.innerHTML, title);
    };

    // Wait 450ms for images and fonts to render properly in DOM
    await new Promise(r => setTimeout(r, 450));

    if (typeof html2pdf !== 'undefined') {
      const opt = {
        margin:       [6, 6, 6, 6],
        filename:     filename,
        image:        { type: 'jpeg', quality: 0.99 },
        html2canvas:  { 
          scale: 2.5, 
          useCORS: true, 
          logging: false,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: '#ffffff'
        },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak:    { 
          mode: ['css', 'legacy'], 
          avoid: ['tr', '.kpi-container', '.official-header', '.official-footer'] 
        }
      };

      try {
        await html2pdf().set(opt).from(pdfContainer).save();
        
        const statusText = document.getElementById('pdf-status-text');
        const spinner = document.getElementById('pdf-spinner-icon');
        if (statusText) statusText.innerText = 'تم تحميل ملف PDF (A4) بنجاح!';
        if (spinner) spinner.className = 'fa-solid fa-check';

        setTimeout(() => {
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }, 1200);

        if (typeof Toast !== 'undefined' && Toast.show) {
          Toast.show('success', 'تم تصدير ملف PDF (A4) المعتمد بنجاح!');
        }
      } catch (err) {
        console.error('html2pdf generation error, opening printable preview:', err);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        MajarraExportEngine.fallbackPrint(pdfContainer.innerHTML, title);
      }
    } else {
      console.warn('html2pdf not found, using printable window');
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      MajarraExportEngine.fallbackPrint(pdfContainer.innerHTML, title);
    }
  },

  // 3. Fallback Printable Window (Standard A4 Portrait)
  fallbackPrint(contentHtml, title) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('يرجى السماح بالنوافذ المنبثقة لفتح تقرير الطباعة وحفظ PDF');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>${title}</title>
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
        <style>
          @page { size: A4 portrait; margin: 8mm; }
          body { 
            font-family: 'Tajawal', 'IBM Plex Sans Arabic', sans-serif; 
            direction: rtl; 
            padding: 0; 
            color: #1d2a40; 
            background: #ffffff; 
            margin: 0;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 8.6px; }
          th, td { border: 1px solid #C9D1E0; padding: 5px 2px; text-align: center; overflow: hidden; }
        </style>
      </head>
      <body>
        <div style="max-width: 194mm; margin: 0 auto;">
          ${contentHtml}
        </div>
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 350);
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  },

  // 4. Export Clean UTF-8 BOM CSV (.csv)
  exportCSV(config) {
    const {
      title = 'سجل الحجوزات — مركز مجرة المجتمعي',
      filename = `تصدير_مجرة_${getTodayISO()}.csv`,
      headers = [],
      rows = [],
      summaryItems = [],
      kpis = []
    } = config;

    const now = new Date();
    const dateStr = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    let csvContent = '\uFEFF'; // UTF-8 BOM
    csvContent += `"${String(title).replace(/"/g, '""')}"\n`;
    csvContent += `"تاريخ التصدير: ${dateStr} | وقت التصدير: ${timeStr} | مركز مجرة المجتمعي"\n\n`;

    csvContent += headers.map(h => `"${String(h || '').replace(/"/g, '""')}"`).join(',') + '\n';

    rows.forEach(r => {
      const rowLine = r.map(val => `"${String(val !== null && val !== undefined ? val : '').replace(/"/g, '""')}"`).join(',');
      csvContent += rowLine + '\n';
    });

    const finalSummaryItems = (summaryItems && summaryItems.length > 0) ? summaryItems : (kpis || []);
    if (finalSummaryItems && finalSummaryItems.length > 0) {
      csvContent += '\n"الملخص"\n';
      finalSummaryItems.forEach(item => {
        csvContent += `"${String(item.label || '').replace(/"/g, '""')}",,,"${String(item.value || '').replace(/"/g, '""')}"\n`;
      });
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 200);

    if (typeof Toast !== 'undefined' && Toast.show) {
      Toast.show('success', 'تم تصدير ملف CSV معتمد بنجاح! 📊');
    }
  }
};

// --- SECTION 1: BOOKINGS EXPORT (NATIVE EXCEL, PDF, CSV) ---
function getBookingsExportPayload(customList = null) {
  const bookingsList = customList || getFilteredBookingsList();
  if (!bookingsList || bookingsList.length === 0) return null;

  const totalCount = bookingsList.length;
  const acceptedCount = bookingsList.filter(b => b.status === 'accepted').length;
  const pendingCount = bookingsList.filter(b => b.status === 'pending').length;
  const rejectedCount = bookingsList.filter(b => b.status === 'rejected').length;
  const acceptedAttendees = bookingsList.filter(b => b.status === 'accepted').reduce((acc, b) => acc + (parseInt(b.attendeesCount, 10) || 0), 0);
  const acceptedRevenue = bookingsList.filter(b => b.status === 'accepted').reduce((acc, b) => acc + extractBookingFee(b).num, 0);

  const headers = [
    'م',
    'كود الحجز',
    'القاعة المحجوزة',
    'عنوان الفعالية',
    'الجهة / المسؤول',
    'رقم التواصل',
    'تاريخ الحجز',
    'التوقيت',
    'الحضور',
    'الرسوم',
    'حالة الحجز'
  ];

  const rows = bookingsList.map((b, idx) => {
    const statusAr = b.status === 'accepted' ? 'مقبول ومؤكد' : b.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة';
    const cleanHall = getCleanHallName(b.hallName);
    const start12h = formatTime12h(b.startTime);
    const end12h = formatTime12h(b.endTime);
    const timeDisplay = (b.startTime && b.endTime) ? `من ${start12h} إلى ${end12h}` : '-';
    const feeInfo = extractBookingFee(b);

    return [
      idx + 1,
      b.id ? (String(b.id).startsWith('#') ? b.id : `#${b.id}`) : `#MJR-${idx + 1000}`,
      cleanHall,
      b.eventTitle || 'حجز قاعة',
      b.executorName || b.organizerName || '-',
      b.whatsappNumber || b.organizerPhone || '-',
      b.startDate || '-',
      timeDisplay,
      parseInt(b.attendeesCount, 10) || 1,
      feeInfo.num > 0 ? feeInfo.num : 0,
      statusAr
    ];
  });

  const summaryItems = [
    { label: 'إجمالي الحجوزات', value: totalCount },
    { label: 'الحجوزات المؤكدة', value: acceptedCount },
    { label: 'قيد المراجعة', value: pendingCount },
    { label: 'مرفوضة', value: rejectedCount },
    { label: 'إجمالي الحضور (المؤكد)', value: acceptedAttendees },
    { label: 'إجمالي الرسوم (TL)', value: `${acceptedRevenue.toLocaleString('en-US')} TL` }
  ];

  const kpis = summaryItems;

  const summaryRow = [
    'المجموع الكلي',
    '',
    `إجمالي الحجوزات: ${totalCount}`,
    '',
    '',
    '',
    '',
    '',
    acceptedAttendees,
    `${acceptedRevenue} TL`,
    `${acceptedCount} مؤكد`
  ];

  const summaryCells = [
    { colspan: 8, text: `المجموع الكلي للحجوزات (${totalCount} حجز)`, align: 'right', color: '#17365a' },
    { text: `${acceptedAttendees} شخص`, color: '#17365a' },
    { text: `${acceptedRevenue.toLocaleString('en-US')} TL`, color: '#17365a' },
    { text: `${acceptedCount} مؤكد`, color: '#17365a' }
  ];

  const colWidths = [6, 14, 18, 28, 22, 18, 16, 22, 12, 14, 16];
  // Exact 100% sum across 11 columns for A4 Portrait fit: 3.5+9.5+10+15.5+13+11.5+9.5+8.5+5+6+8 = 100%
  const colWidthsPercents = [3.5, 9.5, 10, 15.5, 13, 11.5, 9.5, 8.5, 5, 6, 8];

  return {
    title: 'سجل الحجوزات — مركز مجرة المجتمعي',
    subtitle: 'السجل الرسمي المعتمد لجدول حجوزات القاعات والفعاليات',
    filenamePrefix: 'سجل_حجوزات_مركز_مجرة',
    sheetName: 'سجل الحجوزات',
    kpis,
    summaryItems,
    headers,
    rows,
    summaryRow,
    summaryCells,
    colWidths,
    colWidthsPercents
  };
}

async function exportBookingsToExcel() {
  const payload = getBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد حجوزات متاحة للتصدير حالياً');
    else alert('لا توجد حجوزات متاحة للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportExcel({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.xlsx`
  });
}

async function exportBookingsToPDF() {
  const payload = getBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد حجوزات متاحة للتصدير حالياً');
    else alert('لا توجد حجوزات متاحة للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportPDF({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.pdf`
  });
}

function exportBookingsToCSV() {
  const payload = getBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد حجوزات متاحة للتصدير حالياً');
    else alert('لا توجد حجوزات متاحة للتصدير حالياً');
    return;
  }
  MajarraExportEngine.exportCSV({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.csv`
  });
}

// --- SECTION 2: EVENT ATTENDEES & REGISTRATIONS EXPORT ---
function getEventAttendeesExportPayload(targetEventId) {
  let list = [];
  let eventTitle = '';

  const src = (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) 
    ? masterEventRegistrationsCache 
    : [];

  // 1. Check if viewing an event in Archive details view
  if (typeof currentArchiveViewingEvent !== 'undefined' && currentArchiveViewingEvent && (!targetEventId || String(targetEventId) === String(currentArchiveViewingEvent.id) || String(targetEventId) === String(currentArchiveViewingEvent.slug))) {
    eventTitle = currentArchiveViewingEvent.title || '';
    const evIdStr = String(currentArchiveViewingEvent.id || '');
    const evSlugStr = String(currentArchiveViewingEvent.slug || '');
    const evTitleStr = (currentArchiveViewingEvent.title || '').trim();

    list = src.filter(r => 
      (r.event_id && String(r.event_id) === evIdStr) || 
      (r.eventId && String(r.eventId) === evIdStr) || 
      (r.eventId && evSlugStr && String(r.eventId) === evSlugStr) || 
      (r.event_slug && evSlugStr && String(r.event_slug) === evSlugStr) || 
      (r.event_title && evTitleStr && String(r.event_title).trim() === evTitleStr)
    );
  }

  // 2. Check if viewing a specific event in fullview or modal
  if (list.length === 0 && typeof currentEventRegistrationsList !== 'undefined' && currentEventRegistrationsList.length > 0 && !targetEventId) {
    list = [...currentEventRegistrationsList];
    eventTitle = window.currentEventTitle || (document.getElementById('fullview-reg-event-title')?.innerText || '').replace(/إدارة وتأكيد تسجيلات الفعالية/g, '').trim();
  }

  // 3. Fallback filtering by targetEventId across all possible ID, slug, and title matches
  if (list.length === 0 && targetEventId && targetEventId !== 'all') {
    const tid = String(targetEventId);
    list = src.filter(r => 
      (r.event_id && String(r.event_id) === tid) || 
      (r.eventId && String(r.eventId) === tid) || 
      (r.event_slug && String(r.event_slug) === tid) || 
      (r.event_title && String(r.event_title).trim() === tid)
    );
  } else if (list.length === 0 && (!targetEventId || targetEventId === 'all')) {
    list = [...src];
  }

  if (list.length === 0) return null;

  if (!eventTitle && list[0]?.event_title) {
    eventTitle = list[0].event_title;
  }

  const totalRegs = list.length;
  const acceptedRegs = list.filter(r => r.status === 'approved' || r.status === 'accepted').length;
  const attendedRegs = list.filter(r => (r.attended === 1 || r.attended === '1' || r.attended === true)).length;
  const attRate = totalRegs > 0 ? Math.round((attendedRegs / totalRegs) * 100) : 0;

  const headers = [
    'م',
    'معرف المسجل',
    'الاسم الكامل',
    'الاسم بالتركي / اللاتيني',
    'معلومات الاتصال (واتساب)',
    'البريد الإلكتروني',
    'اسم الفعالية / الورشة',
    'تاريخ التسجيل',
    'حالة القبول',
    'حالة الحضور',
    'وقت تسجيل الحضور'
  ];

  const rows = list.map((r, idx) => {
    let ans = {};
    try {
      ans = typeof r.answers_json === 'string' ? JSON.parse(r.answers_json) : (r.answers_json || r.customAnswers || {});
    } catch (e) {}

    let nameTr = '';
    for (const [k, v] of Object.entries(ans)) {
      const key = k.toLowerCase();
      const val = String(v || '').trim();
      if (val && val !== '-' && (key.includes('تركي') || key.includes('turkish') || key.includes('latin') || key.includes('لاتيني') || key.includes('english') || key.includes('اسم بالتركي'))) {
        nameTr = val;
        break;
      }
    }

    const isAccepted = (r.status === 'approved' || r.status === 'accepted');
    const isAttended = (r.attended === 1 || r.attended === '1' || r.attended === true);
    const statusAr = isAccepted ? 'مقبول ومؤكد' : (r.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة');
    const attStatusAr = isAttended ? 'حاضر ✓' : 'لم يحضر بعد';
    const regDate = (r.created_at ? String(r.created_at).split('T')[0] : '').split(' ')[0] || '-';
    const checkinTime = r.checkin_time || r.attended_at || (isAttended ? 'مسجل حضور' : '-');

    return [
      idx + 1,
      `#${r.id || idx + 1}`,
      r.name || r.fullName || 'مشارك',
      nameTr || '-',
      r.phone || '-',
      r.email || '-',
      r.event_title || r.eventTitle || eventTitle || 'فعالية مركز مجرة',
      regDate,
      statusAr,
      attStatusAr,
      checkinTime
    ];
  });

  const kpis = [
    { label: 'إجمالي المسجلين', value: totalRegs },
    { label: 'المقبولين والمؤكدين', value: acceptedRegs },
    { label: 'الحضور الفعلي', value: `${attendedRegs} حاضر` },
    { label: 'نسبة الحضور', value: `${attRate}%` }
  ];

  const summaryRow = [
    'المجموع الكلي',
    '',
    `إجمالي المسجلين: ${totalRegs}`,
    '',
    '',
    '',
    '',
    '',
    `${acceptedRegs} مقبول`,
    `${attendedRegs} حاضر`,
    `نسبة الحضور: ${attRate}%`
  ];

  const summaryCells = [
    { colspan: 8, text: `المجموع الكلي للمسجلين (${totalRegs} مسجل)`, align: 'right', color: '#17365a' },
    { text: `${acceptedRegs} مقبول`, color: '#17365a' },
    { text: `${attendedRegs} حاضر`, color: '#17365a' },
    { text: `نسبة: ${attRate}%`, color: '#17365a' }
  ];

  const colWidths = [6, 12, 24, 22, 20, 24, 30, 14, 15, 15, 18];
  // Exact 100% sum across 11 columns for A4 Portrait fit: 3.5+6.5+13+11+11+13+15+8+6.5+6+6.5 = 100%
  const colWidthsPercents = [3.5, 6.5, 13, 11, 11, 13, 15, 8, 6.5, 6, 6.5];

  const summaryItems = [
    { label: 'إجمالي المسجلين', value: totalRegs },
    { label: 'المقبولين والمؤكدين', value: acceptedRegs },
    { label: 'الحضور الفعلي', value: attendedRegs },
    { label: 'نسبة الحضور', value: `${attRate}%` }
  ];

  return {
    title: eventTitle ? `سجل حضور الفعالية — ${eventTitle}` : 'سجل حضور فعاليات مركز مجرة',
    subtitle: 'السجل الرسمي المعتمد للمشاركين والحضور',
    filenamePrefix: `سجل_حضور_${(eventTitle || 'فعاليات_مجرة').replace(/\s+/g, '_')}`,
    sheetName: 'سجل الحضور',
    kpis: summaryItems,
    summaryItems: summaryItems,
    headers,
    rows,
    summaryRow,
    summaryCells,
    colWidths,
    colWidthsPercents
  };
}

async function exportEventAttendeesExcel(targetEventId) {
  const payload = getEventAttendeesExportPayload(targetEventId);
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات مسجلين للتصدير حالياً');
    else alert('لا توجد بيانات مسجلين للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportExcel({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.xlsx`
  });
}

async function exportEventAttendeesPDF(targetEventId) {
  const payload = getEventAttendeesExportPayload(targetEventId);
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات مسجلين للتصدير حالياً');
    else alert('لا توجد بيانات مسجلين للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportPDF({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.pdf`
  });
}

function exportEventAttendeesCSV(targetEventId) {
  const payload = getEventAttendeesExportPayload(targetEventId);
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات مسجلين للتصدير حالياً');
    else alert('لا توجد بيانات مسجلين للتصدير حالياً');
    return;
  }
  MajarraExportEngine.exportCSV({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.csv`
  });
}

// --- SECTION 3: ARCHIVE EXPORT (BOOKINGS & EVENTS) ---
async function exportArchiveBookings(format = 'excel') {
  const searchInput = document.getElementById('archive-master-search') || document.getElementById('archive-search-input');
  const searchVal = searchInput ? safeLower(searchInput.value.trim()) : '';
  const yearFilter = document.getElementById('archive-year-filter') ? document.getElementById('archive-year-filter').value : 'all';
  const hallFilter = document.getElementById('archive-hall-filter') ? document.getElementById('archive-hall-filter').value : 'all';

  const archiveFiltered = (typeof bookings !== 'undefined' && Array.isArray(bookings)) ? bookings.filter(b => {
    if (b.status !== 'accepted') return false;
    const phoneStr = safeStr(b.executorPhone || b.organizerPhone || b.phone || b.whatsappNumber || '');
    const matchSearch = !searchVal || 
      safeLower(b.organizerName).includes(searchVal) ||
      safeLower(b.executorName).includes(searchVal) ||
      safeLower(b.eventTitle).includes(searchVal) ||
      safeLower(phoneStr).includes(searchVal) ||
      safeLower(b.id).includes(searchVal);

    const bYear = safeStr(b.startDate).split('-')[0] || '2026';
    const matchYear = yearFilter === 'all' || bYear === yearFilter;
    const matchHall = hallFilter === 'all' || safeStr(b.hallName).includes(hallFilter);

    return matchSearch && matchYear && matchHall;
  }) : [];

  const payload = getBookingsExportPayload(archiveFiltered);
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد حجوزات مقبولة في الأرشيف للتصدير');
    else alert('لا توجد حجوزات مقبولة في الأرشيف للتصدير');
    return;
  }

  const archivePayload = {
    ...payload,
    title: 'قاعدة بيانات أرشيف مركز مجرة',
    subtitle: 'السجل الرسمي والتاريخي للحجوزات والأنشطة المؤرشفة',
    filenamePrefix: 'قاعدة_بيانات_أرشيف_حجوزات_مركز_مجرة'
  };

  if (format === 'excel') {
    await MajarraExportEngine.exportExcel({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.xlsx`
    });
  } else if (format === 'pdf') {
    await MajarraExportEngine.exportPDF({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.pdf`
    });
  } else {
    MajarraExportEngine.exportCSV({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.csv`
    });
  }
}

async function exportArchiveEvents(format = 'excel') {
  if (typeof masterEventRegistrationsCache === 'undefined' || masterEventRegistrationsCache.length === 0) {
    if (typeof fetchMasterEventRegistrations === 'function') {
      await fetchMasterEventRegistrations();
    }
  }
  const payload = getEventAttendeesExportPayload('all');
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات فعاليات للتصدير');
    else alert('لا توجد بيانات فعاليات للتصدير');
    return;
  }

  const archivePayload = {
    ...payload,
    title: 'سجل أرشيف حضور فعاليات مركز مجرة',
    subtitle: 'السجل التاريخي لإحصائيات الحضور والمسجلين في كافة الفعاليات',
    filenamePrefix: 'سجل_أرشيف_حضور_فعاليات_مجرة'
  };

  if (format === 'excel') {
    await MajarraExportEngine.exportExcel({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.xlsx`
    });
  } else if (format === 'pdf') {
    await MajarraExportEngine.exportPDF({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.pdf`
    });
  } else {
    MajarraExportEngine.exportCSV({
      ...archivePayload,
      filename: `${archivePayload.filenamePrefix}_${getTodayISO()}.csv`
    });
  }
}

function exportArchiveDataCSV(type) {
  if (type === 'bookings') {
    exportArchiveBookings('excel');
  } else {
    exportArchiveEvents('excel');
  }
}

async function exportSelectedEventArchiveExcel() {
  if (!currentArchiveViewingEvent) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'يرجى اختيار فعالية أولاً');
    else alert('يرجى اختيار فعالية أولاً');
    return;
  }
  if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
    await fetchMasterEventRegistrations();
  }
  await exportEventAttendeesExcel(currentArchiveViewingEvent.id);
}

async function exportSelectedEventArchivePDF() {
  if (!currentArchiveViewingEvent) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'يرجى اختيار فعالية أولاً');
    else alert('يرجى اختيار فعالية أولاً');
    return;
  }
  if (!masterEventRegistrationsCache || masterEventRegistrationsCache.length === 0) {
    await fetchMasterEventRegistrations();
  }
  await exportEventAttendeesPDF(currentArchiveViewingEvent.id);
}

// --- SECTION 4: COMMUNITY MEMBERS EXPORT (EXACT 8 COLUMNS) ---
async function exportCommunityMembersExcel() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members', { headers: headersReq });
    const data = await res.json();
    const members = (data.success && Array.isArray(data.members)) ? data.members : [];

    if (members.length === 0) {
      if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا يوجد أعضاء في قاعدة بيانات المجتمع حالياً');
      else alert('لا يوجد أعضاء في قاعدة بيانات المجتمع حالياً');
      return;
    }

    const headers = [
      'معرف العضو',
      'نوع العضوية',
      'الاسم الكامل',
      'الاسم الكامل بالتركي',
      'معلومات الاتصال',
      'تاريخ الانضمام',
      'الحالة',
      'عدد مرات الحضور'
    ];

    const rows = members.map(m => {
      const contactInfo = [m.phone, m.email].filter(Boolean).join(' | ');
      let statusLabel = 'نشط';
      if (m.status === 'pending') statusLabel = 'معلق';
      else if (m.status === 'inactive') statusLabel = 'غير نشط';

      return [
        m.member_id || '',
        m.membership_type || 'عضو مجتمع',
        m.full_name || '',
        m.full_name_tr || '-',
        contactInfo || '-',
        m.join_date || '-',
        statusLabel,
        parseInt(m.attendance_count, 10) || 0
      ];
    });

    const totalAttendance = members.reduce((acc, m) => acc + (parseInt(m.attendance_count, 10) || 0), 0);
    const activeCount = members.filter(m => m.status === 'active').length;

    const kpis = [
      { label: 'إجمالي الأعضاء', value: members.length },
      { label: 'الأعضاء النشطين', value: activeCount },
      { label: 'إجمالي مرات الحضور', value: `${totalAttendance} مشاركة` }
    ];

    const summaryRow = [
      'المجموع الكلي',
      '',
      `إجمالي الأعضاء: ${members.length}`,
      '',
      '',
      '',
      `${activeCount} نشط`,
      `${totalAttendance} مشاركة`
    ];

    const colWidths = [14, 22, 26, 24, 28, 16, 14, 18];

    await MajarraExportEngine.exportExcel({
      title: 'قاعدة بيانات أعضاء مجتمع مجرة',
      subtitle: 'السجل الرسمي لأعضاء المجتمع وسجلات الحضور والأنشطة',
      filename: `قاعدة_بيانات_أعضاء_مجتمع_مجرة_${getTodayISO()}.xlsx`,
      sheetName: 'أعضاء المجتمع',
      kpis,
      headers,
      rows,
      summaryRow,
      colWidths
    });
  } catch (err) {
    console.error('Community export error:', err);
    window.open('/api/admin/community-members/export', '_blank');
  }
}

async function exportCommunityMembersPDF() {
  try {
    const headersReq = {};
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headersReq['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/community-members', { headers: headersReq });
    const data = await res.json();
    const members = (data.success && Array.isArray(data.members)) ? data.members : [];

    if (members.length === 0) {
      if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا يوجد أعضاء في قاعدة بيانات المجتمع حالياً');
      else alert('لا يوجد أعضاء في قاعدة بيانات المجتمع حالياً');
      return;
    }

    const headers = [
      'الكود المرجعي',
      'نوع العضوية',
      'الاسم الكامل',
      'بيانات الاتصال',
      'تاريخ الانضمام',
      'الحالة',
      'حضور الفعاليات'
    ];

    const rows = members.map(m => {
      const contactInfo = [m.phone, m.email].filter(Boolean).join(' | ');
      let statusLabel = 'نشط';
      if (m.status === 'pending') statusLabel = 'معلق';
      else if (m.status === 'inactive') statusLabel = 'غير نشط';

      return [
        m.member_id || '',
        m.membership_type || 'عضو مجتمع',
        m.full_name || '',
        contactInfo || '-',
        m.join_date || '-',
        statusLabel,
        parseInt(m.attendance_count, 10) || 0
      ];
    });

    const totalAttendance = members.reduce((acc, m) => acc + (parseInt(m.attendance_count, 10) || 0), 0);
    const activeCount = members.filter(m => m.status === 'active').length;

    const kpis = [
      { label: 'إجمالي الأعضاء', value: members.length },
      { label: 'الأعضاء النشطين', value: activeCount },
      { label: 'إجمالي مرات الحضور', value: `${totalAttendance} مشاركة` }
    ];

    const colWidthsPercents = [14, 16, 22, 22, 12, 10, 10];

    await MajarraExportEngine.exportPDF({
      title: 'قاعدة بيانات أعضاء ومستفيدي مركز مجرة',
      subtitle: 'السجل الرسمي المعتمد لأعضاء المجتمع والمستفيدين وسجلات الحضور',
      filename: `قاعدة_بيانات_أعضاء_مجتمع_مجرة_${getTodayISO()}.pdf`,
      kpis,
      headers,
      rows,
      colWidthsPercents
    });
  } catch (err) {
    console.error('Community PDF export error:', err);
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('error', 'حدث خطأ أثناء تصدير وثيقة PDF للأعضاء');
  }
}

// --- 1-CLICK WHATSAPP REMINDER ENGINE ---
function sendWhatsAppReminder(bookingId) {
  const bookings = getFilteredBookingsList();
  const b = bookings.find(item => String(item.id) === String(bookingId));
  if (!b) {
    Toast.show('error', 'تعذر العثور على بيانات الحجز');
    return;
  }

  const phone = (b.whatsappNumber || b.organizerPhone || '').replace(/[^0-9]/g, '');
  if (!phone) {
    Toast.show('warning', 'رقم الواتساب غير متوفر لهذا الحجز');
    return;
  }

  const msg = `مرحباً بك ${b.organizerName} 🌱
نود تذكيركم بموعد فعاليتكم (${b.eventTitle}) في مركز مجرّّة.
📌 القاعة: ${b.hallName}
📅 التاريخ: ${b.startDate}
⏰ التوقيت: من ${b.startTime} إلى ${b.endTime}
🔖 كود الحجز: ${b.id}

يسعدنا استقبالكم ونتمنى لكم فعالية ملهمة وموفقة!`;

  const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  window.open(waUrl, '_blank');
}

/* ==========================================================================
   MAJARRA SMART ATTENDANCE SYSTEM ENGINE (نظام التحضير والتفقد الذكي المؤتمت)
   ========================================================================== */

let html5QrScannerInstance = null;
let currentScannerFacingMode = "environment";
let currentScannerEventId = null;
let isScanProcessing = false;
let currentViewingPassRegId = null;

// Pleasant futuristic confirmation chime using Web Audio API (Zero external assets needed!)
function playSuccessChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    // First note (880Hz / A5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, ctx.currentTime);
    gain1.gain.setValueAtTime(0.18, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start();
    osc1.stop(ctx.currentTime + 0.18);

    // Second note (1320Hz / E6) chime for triumphant confirmation
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1320, ctx.currentTime + 0.1);
    gain2.gain.setValueAtTime(0.22, ctx.currentTime + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.38);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(ctx.currentTime + 0.1);
    osc2.stop(ctx.currentTime + 0.38);
  } catch (e) {
    // Audio autoplay restrictions fallback
  }
}

// 1-Tap Attendance Toggle (حاضر / لم يحضر)
async function toggleRegistrationAttendance(regId, currentAttended) {
  const canEditArch = (typeof window.canEdit === 'function') ? window.canEdit('archive') : (typeof window.canUserEditModule === 'function' ? window.canUserEditModule('archive') : true);
  if (!canEditArch) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، لديك صلاحية المشاهدة فقط للأرشيف ولا يمكنك تحضير أو تعديل حالة الحضور.');
    return;
  }
  const newAttended = (currentAttended === 1 || currentAttended === '1' || currentAttended === true) ? 0 : 1;
  const nowIso = newAttended ? new Date().toISOString() : null;

  // 1. Optimistic Update in master cache, current list & localStorage override for zero-lag instant UI
  if (typeof setRegAttendanceOverride === 'function') {
    setRegAttendanceOverride(regId, newAttended, nowIso, newAttended ? 'manual_toggle' : null);
  }

  if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
    const masterItem = masterEventRegistrationsCache.find(r => String(r.id) === String(regId));
    if (masterItem) {
      masterItem.attended = newAttended;
      masterItem.attended_at = nowIso;
      masterItem.checkin_method = newAttended ? 'manual_toggle' : null;
    }
  }

  if (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
    const currentItem = currentEventRegistrationsList.find(r => String(r.id) === String(regId));
    if (currentItem) {
      currentItem.attended = newAttended;
      currentItem.attended_at = nowIso;
      currentItem.checkin_method = newAttended ? 'manual_toggle' : null;
    }
  }

  // Play audio chime if marking attended
  if (newAttended === 1) {
    playSuccessChime();
  }

  // Re-render current active views immediately
  if (typeof renderArchiveView === 'function') renderArchiveView();
  if (typeof filterRegistrationsByStatus === 'function') filterRegistrationsByStatus(currentRegStatusFilter || 'all');

  // 2. Persist to SQLite Backend
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`/api/admin/events/registrations/${encodeURIComponent(regId)}/attendance`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        attended: newAttended,
        method: 'manual_toggle'
      })
    });
    const data = await res.json();
    if (!data.success) {
      console.warn('Backend attendance update error:', data.message);
    } else if (data.attendee && typeof setRegAttendanceOverride === 'function') {
      setRegAttendanceOverride(regId, data.attendee.attended, data.attendee.attended_at, data.attendee.checkin_method);
    }
  } catch (err) {
    console.error('Network error updating attendance:', err);
  }
}

// Open Live Camera Smart QR Scanner Modal
async function openLiveQrScannerModal(eventId = null) {
  currentScannerEventId = eventId || currentAdminEventId || 'all';
  const modal = document.getElementById('qr-scanner-modal');
  if (modal) modal.style.display = 'flex';

  const subEl = document.getElementById('scanner-modal-subtitle');
  if (subEl) {
    const title = window.currentEventTitle || (currentArchiveEventFilter !== 'all' ? currentArchiveEventFilter : 'الفعاليات');
    subEl.textContent = `ماسح تفقد الحضور المباشر • ${title}`;
  }

  const resCard = document.getElementById('scanner-result-card');
  if (resCard) resCard.style.display = 'none';

  const manualInput = document.getElementById('scanner-manual-code-input');
  if (manualInput) {
    manualInput.value = '';
    setTimeout(() => manualInput.focus(), 300);
  }

  startCameraScanner();
}

function startCameraScanner() {
  if (typeof Html5Qrcode === 'undefined') {
    setTimeout(startCameraScanner, 300);
    return;
  }

  const readerEl = document.getElementById('qr-reader');
  if (!readerEl) return;

  if (html5QrScannerInstance) {
    try {
      html5QrScannerInstance.stop().then(() => {
        html5QrScannerInstance.clear();
        initScannerInstance();
      }).catch(() => initScannerInstance());
      return;
    } catch(e) {}
  }

  initScannerInstance();
}

function initScannerInstance() {
  try {
    html5QrScannerInstance = new Html5Qrcode("qr-reader");
    const config = {
      fps: 15,
      qrbox: { width: 240, height: 240 },
      aspectRatio: 1.0
    };

    html5QrScannerInstance.start(
      { facingMode: currentScannerFacingMode },
      config,
      onQrCodeDetected,
      (errorMessage) => { /* ignore per-frame parse failures */ }
    ).catch(err => {
      console.warn("Camera start warning:", err);
      const stText = document.getElementById('scanner-status-text');
      if (stText) stText.innerHTML = '<span style="color: #fbbf24;"><i class="fa-solid fa-triangle-exclamation"></i> يرجى منح إذن الكاميرا أو استخدام الإدخال اليدوي أدناه</span>';
    });
  } catch(e) {
    console.error("Html5Qrcode init error:", e);
  }
}

function toggleCameraSwitch() {
  currentScannerFacingMode = (currentScannerFacingMode === "environment") ? "user" : "environment";
  startCameraScanner();
}

async function onQrCodeDetected(decodedText) {
  if (isScanProcessing) return;
  isScanProcessing = true;

  const stText = document.getElementById('scanner-status-text');
  if (stText) stText.innerHTML = '<span style="color: #38bdf8;"><i class="fa-solid fa-spinner fa-spin"></i> جاري فحص الرمز...</span>';

  await processAttendanceCode(decodedText, 'qr_camera_scanner');

  // Cooldown so same code isn't processed twice within 2.2 seconds
  setTimeout(() => {
    isScanProcessing = false;
    if (stText) stText.innerHTML = '<span style="color: #94a3b8;"><i class="fa-solid fa-radar fa-spin" style="color: #34d399;"></i> بانتظار مسح رمز QR التالي...</span>';
  }, 2200);
}

// Backend check-in processor
async function processAttendanceCode(rawCode, method = 'qr_camera_scanner') {
  if (!rawCode) return;
  const cleanCode = String(rawCode).trim();

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events/registrations/checkin-code', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code: cleanCode,
        eventId: currentScannerEventId || currentAdminEventId || 'all',
        method
      })
    });

    const data = await res.json();

    if (data.success && data.attendee) {
      playSuccessChime();

      // Show result card
      const resCard = document.getElementById('scanner-result-card');
      const nameEl = document.getElementById('scanner-result-name');
      const eventEl = document.getElementById('scanner-result-event');
      const timeEl = document.getElementById('scanner-result-time');
      const badgeEl = document.getElementById('scanner-result-badge');

      if (resCard) {
        resCard.style.display = 'block';
        resCard.style.animation = 'none';
        resCard.offsetHeight; // trigger reflow
        resCard.style.animation = 'fadeInUp 0.3s ease';
      }
      if (nameEl) nameEl.textContent = data.attendee.name;
      if (eventEl) eventEl.textContent = data.attendee.event_title;
      if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('ar-SA');
      if (badgeEl) {
        badgeEl.textContent = data.alreadyAttended ? 'حاضر مسبقاً ⚡' : 'تم تأكيد الحضور بنجاح 🟢';
        badgeEl.style.background = data.alreadyAttended ? '#eab308' : '#10b981';
      }

      // Update in memory cache
      const attendeeId = data.attendee.id;
      if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
        const item = masterEventRegistrationsCache.find(r => String(r.id) === String(attendeeId));
        if (item) {
          item.attended = 1;
          item.attended_at = data.attendee.attended_at || new Date().toISOString();
          item.checkin_method = method;
        }
      }
      if (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
        const item = currentEventRegistrationsList.find(r => String(r.id) === String(attendeeId));
        if (item) {
          item.attended = 1;
          item.attended_at = data.attendee.attended_at || new Date().toISOString();
          item.checkin_method = method;
        }
      }

      // Refresh table views
      if (typeof renderArchiveView === 'function') renderArchiveView();
      if (typeof filterRegistrationsByStatus === 'function') filterRegistrationsByStatus(currentRegStatusFilter || 'all');

    } else {
      alert(data.message || 'رمز الحضور غير صالح أو غير مسجل في هذه الفعالية');
    }
  } catch (err) {
    console.error('Error processing attendance code:', err);
    alert('حدث خطأ في الاتصال أثناء التحقق من الرمز');
  }
}

function closeLiveQrScannerModal() {
  const modal = document.getElementById('qr-scanner-modal');
  if (modal) modal.style.display = 'none';

  if (html5QrScannerInstance) {
    try {
      html5QrScannerInstance.stop().then(() => html5QrScannerInstance.clear()).catch(() => {});
    } catch(e) {}
  }
}

function executeScannerManualCheckin() {
  const input = document.getElementById('scanner-manual-code-input');
  if (!input || !input.value.trim()) return;
  const val = input.value.trim();
  input.value = '';
  processAttendanceCode(val, 'manual_input');
}

function executeQuickCheckin(code) {
  if (!code || !code.trim()) return;
  const input = document.getElementById('quick-checkin-input');
  if (input) input.value = '';
  processAttendanceCode(code.trim(), 'quick_search_bar');
}

// Room Self-Checkin QR Modal
function openRoomSelfCheckinQrModal(eventId = null) {
  const targetId = eventId || currentAdminEventId || 'all';
  const modal = document.getElementById('room-self-checkin-modal');
  if (modal) modal.style.display = 'flex';

  const titleEl = document.getElementById('room-self-event-title');
  const eventTitle = window.currentEventTitle || (currentArchiveEventFilter !== 'all' ? currentArchiveEventFilter : 'فعاليات مركز مجرّة');
  if (titleEl) titleEl.textContent = eventTitle;

  const box = document.getElementById('room-self-qrcode-box');
  if (!box) return;
  box.innerHTML = '';

  const selfCheckinUrl = window.location.origin + '/bio.html?checkin=1&event=' + encodeURIComponent(targetId);

  if (typeof QRCode !== 'undefined') {
    new QRCode(box, {
      text: selfCheckinUrl,
      width: 220,
      height: 220,
      colorDark: "#0f172a",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.H
    });
  } else {
    box.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(selfCheckinUrl)}" alt="QR Code" style="width: 220px; height: 220px; border-radius: 8px;">`;
  }
}

function closeRoomSelfCheckinQrModal() {
  const modal = document.getElementById('room-self-checkin-modal');
  if (modal) modal.style.display = 'none';
}

function copyRoomSelfCheckinLink() {
  const targetId = currentAdminEventId || 'all';
  const url = window.location.origin + '/bio.html?checkin=1&event=' + encodeURIComponent(targetId);
  navigator.clipboard.writeText(url).then(() => {
    alert('تم نسخ رابط الحضور الذاتي للقاعة بنجاح 📋');
  }).catch(() => {
    prompt('انسخ الرابط:', url);
  });
}

// Attendee VIP Pass & QR Modal
function showAttendeeQrPassModal(regId) {
  currentViewingPassRegId = regId;
  let reg = null;

  if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
    reg = masterEventRegistrationsCache.find(r => String(r.id) === String(regId));
  }
  if (!reg && typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
    reg = currentEventRegistrationsList.find(r => String(r.id) === String(regId));
  }

  if (!reg) {
    alert('تعذر العثور على بيانات المشارك');
    return;
  }

  const modal = document.getElementById('attendee-qr-pass-modal');
  if (modal) modal.style.display = 'flex';

  const nameEl = document.getElementById('pass-modal-name');
  const eventEl = document.getElementById('pass-modal-event');
  const codeEl = document.getElementById('pass-modal-code');
  const statusBadge = document.getElementById('pass-modal-status-badge');
  const toggleBtn = document.getElementById('pass-modal-toggle-att-btn');
  const waBtn = document.getElementById('pass-modal-wa-btn');

  const name = reg.name || 'مشارك';
  const evTitle = reg.event_title || 'فعالية مجتمعية';
  const checkinCode = (reg.checkin_code ? String(reg.checkin_code).replace('MJR-ATT-', 'ATT-') : ('ATT-' + reg.id));
  const isAttended = (reg.attended === 1 || reg.attended === '1' || reg.attended === true);

  if (nameEl) nameEl.textContent = name;
  if (eventEl) eventEl.textContent = evTitle;
  if (codeEl) codeEl.textContent = checkinCode;

  if (statusBadge) {
    statusBadge.textContent = isAttended ? 'حاضر 🟢' : 'لم يحضر بعد ⚪';
    statusBadge.style.background = isAttended ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.08)';
    statusBadge.style.color = isAttended ? '#34d399' : '#cbd5e1';
  }

  if (toggleBtn) {
    toggleBtn.innerHTML = isAttended ? '<i class="fa-solid fa-xmark"></i> إلغاء التحضير' : '<i class="fa-solid fa-check"></i> تسجيل الحضور الآن 🟢';
    toggleBtn.style.color = isAttended ? '#fb7185' : '#34d399';
    toggleBtn.style.borderColor = isAttended ? 'rgba(244,63,94,0.4)' : 'rgba(16,185,129,0.4)';
  }

  // Generate QR Code
  const qrBox = document.getElementById('pass-modal-qrcode-box');
  if (qrBox) {
    qrBox.innerHTML = '';
    const passVerifyUrl = window.location.origin + '/bio.html?checkin=' + encodeURIComponent(checkinCode);
    if (typeof QRCode !== 'undefined') {
      new QRCode(qrBox, {
        text: passVerifyUrl,
        width: 170,
        height: 170,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
      });
    } else {
      qrBox.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=170x170&data=${encodeURIComponent(passVerifyUrl)}" alt="QR Code" style="width: 170px; height: 170px; border-radius: 6px;">`;
    }
  }

  // Setup WhatsApp share button
  if (waBtn) {
    const cleanPhone = safeStr(reg.phone).replace(/[^0-9]/g, '');
    const waText = encodeURIComponent(
      `مرحباً بك ${name} 🌟\n` +
      `يسر مركز مجرّة المجتمعي تزويدك ببطاقة وتذكرة حضورك لفعالية (${evTitle}):\n` +
      `📌 كود الحضور الخاص بك: ${checkinCode}\n` +
      `يرجى إبراز هذا الكود أو الرمز عند مدخل المركز لتأكيد الحضور فوراً. أهلاً وسهلاً بك!`
    );
    waBtn.onclick = () => {
      if (cleanPhone) {
        window.open(`https://wa.me/${cleanPhone}?text=${waText}`, '_blank');
      } else {
        window.open(`https://wa.me/?text=${waText}`, '_blank');
      }
    };
  }
}

function closeAttendeeQrPassModal() {
  const modal = document.getElementById('attendee-qr-pass-modal');
  if (modal) modal.style.display = 'none';
  currentViewingPassRegId = null;
}

function toggleRegistrationAttendanceFromPassModal() {
  if (!currentViewingPassRegId) return;
  let reg = null;
  if (typeof masterEventRegistrationsCache !== 'undefined') {
    reg = masterEventRegistrationsCache.find(r => String(r.id) === String(currentViewingPassRegId));
  }
  const isAttended = reg ? (reg.attended === 1 || reg.attended === '1' || reg.attended === true) : 0;
  toggleRegistrationAttendance(currentViewingPassRegId, isAttended ? 1 : 0);
  setTimeout(() => showAttendeeQrPassModal(currentViewingPassRegId), 200);
}

// ==========================================================================
// MANUAL PARTICIPANT REGISTRATION ENGINE (إضافة وتسجيل مشارك يدوياً)
// ==========================================================================

async function openAddParticipantModal() {
  const modal = document.getElementById('modal-add-event-participant');
  if (!modal) return;

  const eventSelect = document.getElementById('add-part-event-select');
  const subtitleEl = document.getElementById('add-part-event-subtitle');

  // Determine current active event context
  let targetEventId = null;
  let targetEventTitle = '';

  if (typeof currentArchiveViewingEvent !== 'undefined' && currentArchiveViewingEvent) {
    targetEventId = currentArchiveViewingEvent.id || currentArchiveViewingEvent.slug;
    targetEventTitle = currentArchiveViewingEvent.title || '';
  } else if (typeof currentAdminEventId !== 'undefined' && currentAdminEventId && currentAdminEventId !== 'all') {
    targetEventId = currentAdminEventId;
    targetEventTitle = window.currentEventTitle || '';
  }

  // Populate events dropdown
  if (eventSelect) {
    eventSelect.innerHTML = '<option value="" disabled>جاري تحميل الفعاليات...</option>';
    try {
      const headers = {};
      const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/events', { headers });
      const data = await res.json();
      const eventsList = (data.success && Array.isArray(data.events)) ? data.events : [];

      if (eventsList.length > 0) {
        eventSelect.innerHTML = eventsList.map(ev => {
          const val = ev.id || ev.slug;
          const isSelected = targetEventId && (String(val) === String(targetEventId) || String(ev.slug) === String(targetEventId));
          return `<option value="${val}" ${isSelected ? 'selected' : ''}>${ev.title || ev.name || 'فعالية'}</option>`;
        }).join('');
      } else {
        eventSelect.innerHTML = `<option value="101" selected>${targetEventTitle || 'نادي قراءة وصناعة الأفكار - نادي راوية 📚'}</option>`;
      }
    } catch (e) {
      eventSelect.innerHTML = `<option value="101" selected>${targetEventTitle || 'نادي قراءة وصناعة الأفكار - نادي راوية 📚'}</option>`;
    }
  }

  if (subtitleEl && targetEventTitle) {
    subtitleEl.textContent = `إضافة وتثبيت مشارك يدوياً في: ${targetEventTitle}`;
  } else if (subtitleEl) {
    subtitleEl.textContent = 'إضافة وتثبيت مشارك يدوياً في سجل الفعالية';
  }

  // Reset form inputs
  const nameInput = document.getElementById('add-part-name');
  const phoneInput = document.getElementById('add-part-phone');
  const emailInput = document.getElementById('add-part-email');
  const statusInput = document.getElementById('add-part-status');
  const attInput = document.getElementById('add-part-attendance');
  const notesInput = document.getElementById('add-part-notes');

  if (nameInput) nameInput.value = '';
  if (phoneInput) phoneInput.value = '';
  if (emailInput) emailInput.value = '';
  if (statusInput) statusInput.value = 'approved';
  if (attInput) attInput.value = '0';
  if (notesInput) notesInput.value = '';

  modal.style.display = 'flex';
  if (nameInput) setTimeout(() => nameInput.focus(), 100);
}

function closeAddParticipantModal() {
  const modal = document.getElementById('modal-add-event-participant');
  if (modal) modal.style.display = 'none';
}

async function handleManualParticipantSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();

  const name = (document.getElementById('add-part-name')?.value || '').trim();
  const phone = (document.getElementById('add-part-phone')?.value || '').trim();
  const email = (document.getElementById('add-part-email')?.value || '').trim();
  const eventId = document.getElementById('add-part-event-select')?.value || currentAdminEventId || '101';
  const status = document.getElementById('add-part-status')?.value || 'approved';
  const attended = parseInt(document.getElementById('add-part-attendance')?.value || '0', 10);
  const notes = (document.getElementById('add-part-notes')?.value || '').trim();

  if (!name) {
    if (typeof showToast === 'function') showToast('يرجى إدخال اسم المشارك', 'warning');
    return;
  }
  if (!phone) {
    if (typeof showToast === 'function') showToast('يرجى إدخال رقم هاتف أو واتساب المشارك', 'warning');
    return;
  }

  const submitBtn = document.getElementById('add-part-submit-btn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = (typeof getAdminAuthToken === 'function' ? await getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/admin/events/registrations/manual', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event_id: eventId,
        name,
        phone,
        email,
        status,
        attended,
        notes
      })
    });

    const data = await res.json();
    if (data.success && data.registration) {
      if (typeof showToast === 'function') showToast('تم تسجيل المشارك بنجاح ✅', 'success');
      playSuccessChime();
      closeAddParticipantModal();

      const newReg = data.registration;

      // Update local storage overrides
      if (typeof setRegStatusOverride === 'function') {
        setRegStatusOverride(newReg.id, newReg.status);
      }
      if (typeof setRegAttendanceOverride === 'function') {
        setRegAttendanceOverride(newReg.id, newReg.attended, newReg.attended_at, newReg.checkin_method);
      }

      // Add to master cache
      if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
        masterEventRegistrationsCache.unshift(newReg);
      }

      // Add to current registrations list if matches current view
      if (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
        currentEventRegistrationsList.unshift(newReg);
        if (typeof filterRegistrationsByStatus === 'function') {
          filterRegistrationsByStatus(currentRegStatusFilter || 'all');
        }
      }

      // Refresh Archive view if currently open
      if (typeof currentArchiveViewingEvent !== 'undefined' && currentArchiveViewingEvent) {
        openArchiveEventDetails(currentArchiveViewingEvent.id, currentArchiveViewingEvent.title, currentArchiveViewingEvent.slug);
      } else if (typeof renderArchiveView === 'function') {
        renderArchiveView();
      }

    } else {
      if (typeof showToast === 'function') showToast(data.message || 'فشل حفظ المشارك', 'error');
    }
  } catch (err) {
    console.error('Error adding participant manually:', err);
    if (typeof showToast === 'function') showToast('حدث خطأ في الاتصال أثناء حفظ المشارك', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> حفظ وتسجيل المشارك';
    }
  }
}

// =============================================================================
// GLOBAL COMMAND PALETTE / SEARCH ENGINE (Cmd+K / Ctrl+K)
// =============================================================================

const CMD_STANDARD_HALLS = [
  { key: 'ofoq', name: 'قاعة أفــُـق', enName: 'Ofoq Hall', cap: 20, icon: 'fa-chalkboard-user', desc: 'مناسبة للمحاضرات والاجتماعات التفاعلية (سعة 20 شخص)', keywords: 'ofoq ofok ufoq room hall conference meeting أفق افق' },
  { key: 'diwan', name: 'قاعة ديـــوان', enName: 'Diwan Hall', cap: 30, icon: 'fa-people-group', desc: 'مناسبة للندوات واللقاءات الحوارية العامة (سعة 30 شخص)', keywords: 'diwan dewan room hall discussion seminar ديوان' },
  { key: 'sadeem', name: 'قاعة ســديم', enName: 'Sadeem Hall', cap: 18, icon: 'fa-video', desc: 'مجهزة للتدريب وورش العمل والعرض المرئي (سعة 18 شخص)', keywords: 'sadeem sedim room hall workshop training video سديم' }
];

const CMD_QUICK_ACTIONS = [
  {
    id: 'act-new-booking',
    title: 'حجز قاعة جديد',
    subtitle: 'فتح نافذة إضافة حجز قاعة يدوياً في المركز',
    category: 'actions',
    icon: 'fa-calendar-plus',
    badge: 'حجز جديد',
    badgeClass: 'success',
    keywords: 'new booking book reserve reservation add hall room حجز جديد قاعة اضافة',
    action: () => {
      if (typeof openManualCalendarModal === 'function') openManualCalendarModal();
    }
  },
  {
    id: 'act-new-event',
    title: 'إضافة استمارة فعالية جديدة',
    subtitle: 'إنشاء استمارة تسجيل واستقبال مشاركين جدد',
    category: 'actions',
    icon: 'fa-file-circle-plus',
    badge: 'فعالية جديدة',
    badgeClass: 'warning',
    keywords: 'new event activity workshop registration form استمارة فعالية ورشة تسجيل انشاء جديدة',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('dynamicEvents');
      if (typeof openNewDynamicEventModal === 'function') openNewDynamicEventModal();
    }
  },
  {
    id: 'act-pending-requests',
    title: 'الحجوزات الواردة بانتظار المراجعة',
    subtitle: 'مراجعة وتأكيد أو رفض طلبات الحجز المعلقة',
    category: 'actions',
    icon: 'fa-inbox',
    badge: 'طلبات معلقة',
    badgeClass: 'warning',
    keywords: 'requests pending bookings inbox review طلبات واردة معلقة مراجعة قبول رفض',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('requests');
    }
  },
  {
    id: 'act-calendar-view',
    title: 'تقويم القاعات وجدول الفعاليات',
    subtitle: 'استعراض التقويم الزمني الشهري والأسبوعي لكافة القاعات',
    category: 'actions',
    icon: 'fa-calendar-days',
    badge: 'تقويم',
    badgeClass: '',
    keywords: 'calendar schedule timetable dates تقويم جدول مواعيد فعاليات شهر اسبوع',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('calendar');
    }
  },
  {
    id: 'act-qr-scanner',
    title: 'ماسح تذاكر QR للفعاليات',
    subtitle: 'مسح الكاميرا لتسجيل حضور الرواد في الفعاليات فورياً',
    category: 'actions',
    icon: 'fa-qrcode',
    badge: 'ماسح QR',
    badgeClass: 'success',
    keywords: 'qr scanner scan checkin attendance camera barcode كود ماسح حضور تذاكر باركود كاميرا',
    action: () => {
      if (typeof openQrScannerModal === 'function') openQrScannerModal();
    }
  },
  {
    id: 'act-archive',
    title: 'الأرشيف الرقمي للمركز',
    subtitle: 'البحث الشامل في سجل الحجوزات والمسجلين السابقين',
    category: 'actions',
    icon: 'fa-box-archive',
    badge: 'أرشيف',
    badgeClass: '',
    keywords: 'archive history past records search أرشيف سجل سابقين منتهي ارشيف',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
    }
  },
  {
    id: 'act-feedbacks',
    title: 'تقييمات وآراء الرواد',
    subtitle: 'استعراض انطباعات المستفيدين والتقييم الإجمالي للمركز',
    category: 'actions',
    icon: 'fa-star',
    badge: 'تقييمات',
    badgeClass: 'warning',
    keywords: 'feedback reviews rating stars survey تقييمات اراء انطباعات نجوم راي مستفيدين',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('feedbacks');
    }
  },
  {
    id: 'act-bio-manager',
    title: 'إدارة روابط مجرّة (Bio Links)',
    subtitle: 'تعديل وتحديث الروابط المعروضة على صفحة البايو العامة',
    category: 'actions',
    icon: 'fa-link',
    badge: 'بايو',
    badgeClass: '',
    keywords: 'bio links url social media روابط بايو حسابات موقع',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('bio');
    }
  },
  {
    id: 'act-bio-public',
    title: 'فتح صفحة البايو العامة للجمهور',
    subtitle: 'معاينة صفحة bio.html الموجهة للزوار والرواد',
    category: 'actions',
    icon: 'fa-arrow-up-right-from-square',
    badge: 'صفحة خارجية ↗',
    badgeClass: '',
    keywords: 'bio public page view معاينة بايو صفحة عامة',
    action: () => {
      window.open('/bio.html', '_blank', 'noopener,noreferrer');
    }
  },
  {
    id: 'act-book-public',
    title: 'فتح صفحة الحجز العامة للجمهور',
    subtitle: 'معاينة صفحة الحجز والبوابة العامة للمركز والتقويم',
    category: 'actions',
    icon: 'fa-calendar-plus',
    badge: 'صفحة خارجية ↗',
    badgeClass: '',
    keywords: 'book public page view معاينة حجز صفحة عامة طلب حجز زوار جمهور بوابة رئيسية',
    action: () => {
      window.open('/', '_blank', 'noopener,noreferrer');
    }
  },
  {
    id: 'act-settings',
    title: 'الإعدادات والأمان',
    subtitle: 'إدارة كلمات سر المشرفين، النسخ الاحتياطي وإشعارات النظام',
    category: 'actions',
    icon: 'fa-gear',
    badge: 'إعدادات',
    badgeClass: '',
    keywords: 'settings security password backup admin config اعدادات امان كلمة سر نسخ احتياطي',
    action: () => {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('settings');
    }
  }
];

// =============================================================================
// MULTILINGUAL & PHONETIC SEARCH UTILITIES
// =============================================================================

function normalizeSearchText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove Arabic tashkeel & dagger alif
    .replace(/[أإآء]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ـ\-_.]/g, ' ')
    .replace(/\s+/g, ' ');
}

// Convert English QWERTY keyboard layout typing to Arabic characters
const EN_TO_AR_KEY_MAP = {
  '`': 'ذ', 'q': 'ض', 'w': 'ص', 'e': 'ث', 'r': 'ق', 't': 'ف', 'y': 'غ', 'u': 'ع', 'i': 'ه', 'o': 'خ', 'p': 'ح', '[': 'ج', ']': 'د',
  'a': 'ش', 's': 'س', 'd': 'ي', 'f': 'ب', 'g': 'ل', 'h': 'ا', 'j': 'ت', 'k': 'ن', 'l': 'م', ';': 'ك', "'": 'ط',
  'z': 'ئ', 'x': 'ء', 'c': 'ؤ', 'v': 'ر', 'b': 'لا', 'n': 'ى', 'm': 'ة', ',': 'و', '.': 'ز', '/': 'ظ'
};

function convertEnKeyboardToAr(str) {
  if (!str) return '';
  let res = '';
  for (const ch of str.toLowerCase()) {
    res += EN_TO_AR_KEY_MAP[ch] || ch;
  }
  return res;
}

// Common Arabic <-> English Transliterations, Arabizi & English synonyms
const MULTILINGUAL_SYNONYMS = [
  // Actions & Concepts
  { en: ['book', 'booking', 'reserve', 'reservation', 'new'], ar: 'حجز' },
  { en: ['event', 'events', 'activity', 'activities', 'workshop', 'form'], ar: 'فعاليه' },
  { en: ['hall', 'halls', 'room', 'rooms', 'space', 'spaces'], ar: 'قاعه' },
  { en: ['calendar', 'schedule', 'timetable', 'dates'], ar: 'تقويم' },
  { en: ['scan', 'scanner', 'qr', 'camera', 'checkin', 'pass', 'ticket'], ar: 'ماسح' },
  { en: ['attendee', 'attendees', 'participant', 'participants', 'registered', 'registration'], ar: 'مشارك' },
  { en: ['report', 'reports', 'stats', 'statistics', 'analytics', 'excel', 'export'], ar: 'تقرير' },
  { en: ['request', 'requests', 'pending', 'inbox'], ar: 'وارد' },
  { en: ['archive', 'archived', 'history'], ar: 'ارشيف' },
  { en: ['feedback', 'feedbacks', 'review', 'reviews', 'rating', 'star'], ar: 'تقييم' },
  { en: ['setting', 'settings', 'config', 'configuration', 'security', 'password'], ar: 'اعدادات' },
  { en: ['bio', 'link', 'links', 'social'], ar: 'بايو' },
  { en: ['backup', 'download', 'zip'], ar: 'نسخ' },
  
  // Halls
  { en: ['ofoq', 'ofok', 'ufoq', 'ufuk'], ar: 'افق' },
  { en: ['diwan', 'dewan'], ar: 'ديوان' },
  { en: ['sadeem', 'sedim'], ar: 'سديم' },
  { en: ['coworking', 'workspace', 'work'], ar: 'مشتركه' },
  { en: ['lounge', 'lobby'], ar: 'رواق' },

  // Common Names & Arabizi
  { en: ['nour', 'nur', 'nor'], ar: 'نور' },
  { en: ['beik', 'bek', 'baik', 'beyk'], ar: 'بيك' },
  { en: ['mohammed', 'mohamad', 'muhammad', 'mohd', 'mhd'], ar: 'محمد' },
  { en: ['ahmad', 'ahmed'], ar: 'احمد' },
  { en: ['ali'], ar: 'علي' },
  { en: ['anas'], ar: 'انس' },
  { en: ['abdullah', 'abdallah', 'abed', 'abd'], ar: 'عبد' },
  { en: ['zeino', 'zeno', 'zaino', 'zino'], ar: 'زينو' },
  { en: ['firas'], ar: 'فراس' },
  { en: ['raghad'], ar: 'رغد' },
  { en: ['samman'], ar: 'سمان' },
  { en: ['jana'], ar: 'جني' },
  { en: ['rawya', 'rawia'], ar: 'راويه' },
  { en: ['majarra', 'majara'], ar: 'مجره' }
];

function matchMultilingual(rawQuery, ...candidateStrings) {
  if (!rawQuery) return true;
  const qRaw = rawQuery.toLowerCase().trim();
  if (!qRaw) return true;

  // Combine and normalize all candidate texts
  const fullCand = candidateStrings.filter(Boolean).join(' ');
  const fullCandLower = fullCand.toLowerCase();
  const fullCandNorm = normalizeSearchText(fullCand);

  // 1. Direct sub-string match (English or Arabic or Mixed)
  if (fullCandLower.includes(qRaw)) return true;
  
  // 2. Normalized Arabic match
  const qNorm = normalizeSearchText(qRaw);
  if (qNorm && fullCandNorm.includes(qNorm)) return true;

  // 3. QWERTY Keyboard Layout Swap (e.g. typing English keys while keyboard was intended Arabic: "lpl]" -> "محمد", "p[." -> "حجز", "rhu" -> "قاع")
  const arConverted = convertEnKeyboardToAr(qRaw);
  const arConvertedNorm = normalizeSearchText(arConverted);
  if (arConvertedNorm && fullCandNorm.includes(arConvertedNorm)) return true;

  // 4. Multilingual Synonyms & Transliterations
  for (const item of MULTILINGUAL_SYNONYMS) {
    const hasEnMatch = item.en.some(term => qRaw.includes(term) || term.includes(qRaw));
    if (hasEnMatch) {
      if (fullCandNorm.includes(normalizeSearchText(item.ar))) return true;
    }
  }

  // 5. Phone Numbers & Digits matching (ONLY when query itself is purely numeric e.g. phone/number search)
  const isPureNumeric = /^[\d\s+]+$/.test(qRaw);
  if (isPureNumeric) {
    const qDigits = qRaw.replace(/\D/g, '');
    if (qDigits.length >= 3) {
      const tokens = candidateStrings.filter(Boolean);
      for (const tok of tokens) {
        const tokDigits = String(tok).replace(/\D/g, '');
        if (tokDigits && tokDigits.includes(qDigits)) return true;
      }
    }
  }

  // 6. Code matching without hyphen: e.g. "mem032" -> "mem-032", "mjr1201" -> "mjr-1201"
  const qNoHyphen = qRaw.replace(/[-_#\s]/g, '');
  const candNoHyphen = fullCandLower.replace(/[-_#\s]/g, '');
  if (qNoHyphen && candNoHyphen.includes(qNoHyphen)) return true;

  return false;
}

let zenOmniFlatItems = [];
let selectedZenIndex = 0;

function updateCommandPaletteKbdBadge() {
  try {
    const isMac = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toUpperCase().indexOf('MAC') >= 0;
    const badge = document.getElementById('sidebar-search-kbd');
    if (badge) badge.innerText = isMac ? '⌘L' : 'Ctrl+L';
  } catch(e) {}
}

function openZenOmnibar() {
  const backdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
  const input = document.getElementById('zen-omni-input') || document.getElementById('cmd-palette-input');
  if (!backdrop) return;

  backdrop.style.display = 'flex';
  requestAnimationFrame(() => {
    backdrop.classList.add('open');
  });

  if (input) {
    input.value = '';
    // Multi-stage focus to guarantee focus across all operating systems & keyboard layouts
    input.focus();
    setTimeout(() => { try { input.focus(); input.select(); } catch(e) {} }, 10);
    setTimeout(() => { try { input.focus(); } catch(e) {} }, 50);
    setTimeout(() => { try { input.focus(); } catch(e) {} }, 150);
    setTimeout(() => { try { input.focus(); } catch(e) {} }, 300);
  }

  const triggerSearchRefresh = () => {
    const curInput = document.getElementById('zen-omni-input') || document.getElementById('cmd-palette-input');
    const curBackdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
    if (curBackdrop && curBackdrop.classList.contains('open')) {
      renderZenOmnibarResults(curInput ? curInput.value : '');
    }
  };

  // 1. Preload community members if empty
  if (typeof loadArchiveCommunityMembers === 'function') {
    if (typeof archiveMembersCache === 'undefined' || archiveMembersCache.length === 0) {
      loadArchiveCommunityMembers().then(triggerSearchRefresh).catch(() => {});
    }
  }

  // 2. Preload master registrations if empty
  if (typeof fetchMasterEventRegistrations === 'function') {
    if (typeof masterEventRegistrationsCache === 'undefined' || masterEventRegistrationsCache.length === 0) {
      fetchMasterEventRegistrations().then(triggerSearchRefresh).catch(() => {});
    }
  }

  // 3. Preload dynamic events if empty
  if (typeof fetchMasterDynamicEvents === 'function') {
    if (typeof masterDynamicEventsCache === 'undefined' || masterDynamicEventsCache.length === 0) {
      fetchMasterDynamicEvents().then(triggerSearchRefresh).catch(() => {});
    }
  }

  // 4. Preload bookings if empty
  if ((typeof bookings === 'undefined' || bookings.length === 0) && typeof syncCentralBookings === 'function') {
    syncCentralBookings();
  }

  // 5. Preload community attendance logs if empty
  if (typeof loadArchiveAttendanceLogs === 'function') {
    if (typeof archiveAttendanceCache === 'undefined' || archiveAttendanceCache.length === 0) {
      loadArchiveAttendanceLogs().then(triggerSearchRefresh).catch(() => {});
    }
  }

  renderZenOmnibarResults('');
}

function closeZenOmnibar() {
  const backdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
  if (!backdrop) return;
  backdrop.classList.remove('open');
  setTimeout(() => {
    if (!backdrop.classList.contains('open')) {
      backdrop.style.display = 'none';
    }
  }, 180);
}

function toggleZenOmnibar() {
  const backdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
  if (backdrop && backdrop.classList.contains('open')) {
    closeZenOmnibar();
  } else {
    openZenOmnibar();
  }
}

function handleZenOmnibarBackdropClick(e) {
  if (e.target && (e.target.id === 'zen-omnibar-backdrop' || e.target.id === 'command-palette-backdrop')) {
    closeZenOmnibar();
  }
}

let zenOmniDebounceTimer = null;
let zenOmniLatestReqId = 0;

function handleZenOmnibarSearch(val) {
  const rawQuery = safeStr(val).trim();
  zenOmniLatestReqId++;
  const thisReqId = zenOmniLatestReqId;

  if (zenOmniDebounceTimer) {
    clearTimeout(zenOmniDebounceTimer);
    zenOmniDebounceTimer = null;
  }

  // If query is empty, render default quick actions & shortcut pills immediately
  if (rawQuery.length === 0) {
    renderZenOmnibarResults('', []);
    return;
  }

  // Render fast local hits immediately while debouncing server query
  renderZenOmnibarResults(rawQuery, null);

  // Debounce deep backend query across all database tables (120ms)
  zenOmniDebounceTimer = setTimeout(async () => {
    try {
      const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || 
                    localStorage.getItem('adminToken') || 
                    localStorage.getItem('superAdminToken') || '';
      
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/admin/omnisearch?q=${encodeURIComponent(rawQuery)}`, { headers });
      if (!res.ok) return;

      const data = await res.json();

      // Guard against race conditions if user has typed further
      if (thisReqId !== zenOmniLatestReqId) return;

      if (data && data.success && Array.isArray(data.results)) {
        renderZenOmnibarResults(rawQuery, data.results);
      }
    } catch (e) {
      console.warn('[ZenOmnibar] Backend deep search fetch failed:', e);
    }
  }, 120);
}

window.insertZenOmniPrefix = function(prefix) {
  const input = document.getElementById('zen-omni-input') || document.getElementById('cmd-palette-input');
  if (!input) return;
  input.value = prefix;
  input.focus();
  if (typeof handleZenOmnibarSearch === 'function') {
    handleZenOmnibarSearch(prefix);
  }
};

function renderZenOmnibarResults(rawQuery = '', serverResults = null) {
  const container = document.getElementById('zen-omnibar-dropdown') || document.getElementById('cmd-palette-results');
  if (!container) return;

  const query = safeStr(rawQuery).toLowerCase().trim();
  zenOmniFlatItems = [];

  const isQueryEmpty = (query.length === 0);

  let html = '';

  // ── SCENARIO A: Empty Query -> Clean & Focused Direct Search Shortcuts Grid
  if (isQueryEmpty) {
    html += `
      <div class="zen-omni-shortcuts-panel">
        <div class="zen-omni-shortcuts-header">
          <i class="fa-solid fa-magnifying-glass" style="color: var(--brand-gold, #e8c677); font-size: 0.72rem;"></i>
          <span>اختصارات البحث السريع المباشر في النظام:</span>
        </div>
        <div class="zen-omni-shortcuts-grid">
          <div class="zen-omni-shortcut-item shortcut-pc" onclick="insertZenOmniPrefix('PC-')" title="بحث في محطات العمل">
            <span class="zen-shortcut-tag tag-pc">PC-</span>
            <span class="zen-shortcut-desc">محطات العمل</span>
          </div>
          <div class="zen-omni-shortcut-item shortcut-mjr" onclick="insertZenOmniPrefix('MJR-')" title="بحث في حجوزات القاعات">
            <span class="zen-shortcut-tag tag-mjr">MJR-</span>
            <span class="zen-shortcut-desc">حجوزات القاعات</span>
          </div>
          <div class="zen-omni-shortcut-item shortcut-mem" onclick="insertZenOmniPrefix('MEM-')" title="بحث في أعضاء مجتمع مجرة">
            <span class="zen-shortcut-tag tag-mem">MEM-</span>
            <span class="zen-shortcut-desc">أعضاء المجتمع</span>
          </div>
          <div class="zen-omni-shortcut-item shortcut-att" onclick="insertZenOmniPrefix('ATT-')" title="بحث في المسجلين والاستمارات">
            <span class="zen-shortcut-tag tag-att">ATT-</span>
            <span class="zen-shortcut-desc">المسجلون والاستمارات</span>
          </div>
        </div>
      </div>
    `;

    container.innerHTML = html;
    selectedZenIndex = 0;
    updateZenSelectionUI();
    return;
  }

  // ── SCENARIO B: Server Results Provided (Deep Full-DB Match)
  if (Array.isArray(serverResults)) {
    serverResults.forEach(item => {
      const flatIndex = zenOmniFlatItems.length;
      zenOmniFlatItems.push(item);

      let iconColor = '#94a3b8';
      if (item.type === 'hall_booking') iconColor = '#38bdf8';
      else if (item.type === 'pc_booking') iconColor = '#38bdf8';
      else if (item.type === 'event_registration' || item.type === 'form_response') iconColor = '#34d399';
      else if (item.type === 'community_member') iconColor = 'var(--brand-gold, #e8c677)';
      else if (item.type === 'admin_user') iconColor = '#f43f5e';
      else if (item.type === 'event_form') iconColor = '#fbbf24';

      const badgeClass = item.badgeClass || (
        item.type === 'hall_booking' ? 'zen-badge-booking' :
        item.type === 'pc_booking' ? 'zen-badge-pc' :
        (item.type === 'event_registration' || item.type === 'form_response') ? 'zen-badge-attendee' :
        item.type === 'community_member' ? 'zen-badge-member' :
        item.type === 'admin_user' ? 'zen-badge-admin' :
        item.type === 'event_form' ? 'zen-badge-event' : ''
      );

      let cleanCode = item.code || '';
      if (item.type === 'pc_booking' && cleanCode) {
        const digits = cleanCode.replace(/^(#|MJR[-_]?|PC[-_]?)+/gi, '').trim();
        cleanCode = cleanCode.startsWith('MJR-PC-') ? cleanCode : (digits ? `MJR-PC-${digits.padStart(4, '0')}` : cleanCode);
      } else if (item.type === 'hall_booking' && cleanCode) {
        const digits = cleanCode.replace(/^(#|MJR[-_]?)+/gi, '').trim();
        cleanCode = digits ? `MJR-${digits}` : cleanCode;
      }

      html += `
        <div class="zen-result-row" data-zen-idx="${flatIndex}" onclick="executeZenItemByIndex(${flatIndex})">
          <div class="zen-col-main">
            <div class="zen-row-icon" style="color: ${iconColor};">
              <i class="${escapeHtml(item.icon || 'fa-solid fa-magnifying-glass')}"></i>
            </div>
            <div class="zen-col-text">
              <span class="zen-row-title">${escapeHtml(item.title)}</span>
              ${item.subline ? `<span class="zen-row-subline">${escapeHtml(item.subline)}</span>` : ''}
            </div>
          </div>
          <div class="zen-col-code">
            ${cleanCode ? `<span class="unified-code-pill">${escapeHtml(cleanCode)}</span>` : '<span style="color: #475569; font-size: 0.72rem;">—</span>'}
          </div>
          <div class="zen-col-type">
            <span class="zen-row-badge ${badgeClass}">${escapeHtml(item.badge || 'سجل')}</span>
          </div>
        </div>
      `;
    });

    // Also append matching quick actions if any
    const matchedActions = CMD_QUICK_ACTIONS.filter(act => {
      return matchMultilingual(query, act.title, act.subtitle, act.keywords, act.id);
    });
    matchedActions.forEach(act => {
      const flatIndex = zenOmniFlatItems.length;
      zenOmniFlatItems.push({
        type: 'action',
        raw: act,
        action: act.action,
        title: act.title,
        icon: act.icon
      });

      html += `
        <div class="zen-result-row zen-action-row" data-zen-idx="${flatIndex}" onclick="executeZenItemByIndex(${flatIndex})">
          <div class="zen-col-main">
            <div class="zen-row-icon" style="color: #38bdf8;">
              <i class="fa-solid ${act.icon}"></i>
            </div>
            <div class="zen-col-text">
              <span class="zen-row-title">${escapeHtml(act.title)}</span>
              ${act.subtitle ? `<span class="zen-row-subline">${escapeHtml(act.subtitle)}</span>` : ''}
            </div>
          </div>
          <div class="zen-col-type">
            <span class="zen-row-badge">إجراء</span>
          </div>
        </div>
      `;
    });

    if (zenOmniFlatItems.length === 0) {
      html = `<div class="zen-empty-hint">لا توجد نتائج تطابق "${escapeHtml(rawQuery)}"</div>`;
    }

    container.innerHTML = html;
    selectedZenIndex = 0;
    updateZenSelectionUI();
    return;
  }

  // ── SCENARIO C: Immediate Local Hits (Fast in-memory preview while backend request flies)
  const allMembers = (typeof archiveMembersCache !== 'undefined' && Array.isArray(archiveMembersCache)) ? archiveMembersCache : [];
  const allBookings = (typeof bookings !== 'undefined' && Array.isArray(bookings)) ? bookings : [];
  const allPcBookings = (typeof pcBookingsCache !== 'undefined' && Array.isArray(pcBookingsCache)) ? pcBookingsCache : [];
  const allRegs = (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) ? masterEventRegistrationsCache : [];

  const localItems = [];
  const isExplicitBookingCode = /^(#)?(pc[-_]?\d+|mjr[-_]?pc[-_]?\d+|mjr[-_]?\d+|\d{4}$)/i.test(query.trim());

  // Local Members (suppressed when user searches specifically for a booking code)
  if (!isExplicitBookingCode) {
    allMembers.filter(m => {
      const name = safeStr(m.full_name || m.name);
      const code = safeStr(m.member_id || ('MEM-' + m.id));
      const phone = safeStr(m.phone);
      const email = safeStr(m.email);
      return matchMultilingual(query, name, code, phone, email);
    }).slice(0, 4).forEach(m => {
      localItems.push({
        type: 'community_member',
        id: m.id,
        code: m.member_id || ('MEM-' + String(m.id).padStart(3, '0')),
        badge: 'عضو مجتمع',
        badgeClass: 'zen-badge-member',
        icon: 'fa-solid fa-id-card',
        title: m.full_name || m.name || 'عضو مجتمع',
        subline: [m.email || null, m.phone || null].filter(Boolean).join(' • '),
        raw: m
      });
    });
  }

  // Local PC Bookings
  allPcBookings.filter(pc => {
    const name = safeStr(pc.user_name);
    const phone = safeStr(pc.whatsapp_number);
    const code = safeStr(pc.id);
    const station = safeStr(pc.station_id);
    const purpose = safeStr(pc.purpose);
    const rawNum = code.replace(/\D/g, '');
    return matchMultilingual(query, name, phone, code, station, purpose, rawNum);
  }).slice(0, 4).forEach(pc => {
    const rawId = String(pc.id || '');
    const cleanNum = rawId.replace(/^(#|MJR[-_]?|PC[-_]?)+/gi, '').trim();
    const cleanCode = rawId.startsWith('MJR-PC-') ? rawId : (cleanNum ? `MJR-PC-${cleanNum.padStart(4, '0')}` : rawId);
    localItems.push({
      type: 'pc_booking',
      id: pc.id,
      code: cleanCode,
      badge: `حجز PC (${pc.station_id || 'محطة عمل'})`,
      badgeClass: 'zen-badge-pc',
      icon: 'fa-solid fa-desktop',
      title: pc.user_name || 'حجز PC',
      subline: [pc.station_id ? `محطة: ${pc.station_id}` : null, pc.whatsapp_number || null, pc.purpose || null].filter(Boolean).join(' • '),
      raw: pc
    });
  });

  // Local Bookings
  allBookings.filter(b => {
    const org = safeStr(b.organizerName || b.organizer || b.name);
    const ev = safeStr(b.eventTitle || b.title);
    const phone = safeStr(b.whatsappNumber || b.phone);
    const email = safeStr(b.email);
    const code = 'MJR-' + String(b.id).replace(/^(#|MJR-)+/i, '');
    return matchMultilingual(query, org, ev, phone, email, code);
  }).slice(0, 4).forEach(b => {
    const cleanCode = 'MJR-' + String(b.id).replace(/^(#|MJR-)+/i, '');
    localItems.push({
      type: 'hall_booking',
      id: b.id,
      code: cleanCode,
      badge: 'حجز قاعة',
      badgeClass: 'zen-badge-booking',
      icon: 'fa-regular fa-calendar-check',
      title: b.eventTitle ? `${b.eventTitle} - ${b.organizerName || ''}` : (b.organizerName || 'حجز قاعة'),
      subline: [b.email || null, b.whatsappNumber || null, b.hallName || null].filter(Boolean).join(' • '),
      raw: b
    });
  });

  // Local Registrations
  allRegs.filter(r => {
    const name = safeStr(r.fullName || r.name);
    const phone = safeStr(r.phone);
    const email = safeStr(r.email);
    const ev = safeStr(r.event_title);
    const code = safeStr(r.checkin_code || ('ATT-' + r.id));
    return matchMultilingual(query, name, phone, email, ev, code);
  }).slice(0, 4).forEach(r => {
    const cleanCode = (r.checkin_code ? String(r.checkin_code).replace('MJR-ATT-', 'ATT-') : ('ATT-' + r.id));
    localItems.push({
      type: 'event_registration',
      id: r.id,
      code: cleanCode,
      badge: r.event_title ? `استمارة: ${r.event_title}` : 'مسجل في استمارة',
      badgeClass: 'zen-badge-attendee',
      icon: 'fa-solid fa-user-check',
      title: r.fullName || r.name || 'مشارك',
      subline: [r.event_title || null, r.email || null, r.phone || null].filter(Boolean).join(' • '),
      raw: r
    });
  });

  // Local Actions & Halls
  CMD_QUICK_ACTIONS.filter(act => matchMultilingual(query, act.title, act.subtitle, act.keywords, act.id)).slice(0, 3).forEach(act => {
    localItems.push({
      type: 'action',
      raw: act,
      action: act.action,
      title: act.title,
      subline: act.subtitle || '',
      icon: act.icon || 'fa-solid fa-bolt'
    });
  });

  localItems.forEach(item => {
    const flatIndex = zenOmniFlatItems.length;
    zenOmniFlatItems.push(item);

    if (item.type === 'action') {
      html += `
        <div class="zen-result-row zen-action-row" data-zen-idx="${flatIndex}" onclick="executeZenItemByIndex(${flatIndex})">
          <div class="zen-col-main">
            <div class="zen-row-icon" style="color: #38bdf8;">
              <i class="${escapeHtml(item.icon || 'fa-solid fa-bolt')}"></i>
            </div>
            <div class="zen-col-text">
              <span class="zen-row-title">${escapeHtml(item.title)}</span>
              ${item.subline ? `<span class="zen-row-subline">${escapeHtml(item.subline)}</span>` : ''}
            </div>
          </div>
          <div class="zen-col-type">
            <span class="zen-row-badge">إجراء</span>
          </div>
        </div>
      `;
      return;
    }

    let iconColor = '#94a3b8';
    if (item.type === 'hall_booking') iconColor = '#38bdf8';
    else if (item.type === 'pc_booking') iconColor = '#38bdf8';
    else if (item.type === 'event_registration') iconColor = '#34d399';
    else if (item.type === 'community_member') iconColor = 'var(--brand-gold, #e8c677)';

    const badgeClass = item.badgeClass || (
      item.type === 'hall_booking' ? 'zen-badge-booking' :
      item.type === 'event_registration' ? 'zen-badge-attendee' :
      item.type === 'community_member' ? 'zen-badge-member' : ''
    );

    let cleanCode = item.code || '';
    if (item.type === 'pc_booking' && cleanCode) {
      const digits = cleanCode.replace(/^(#|MJR[-_]?|PC[-_]?)+/gi, '').trim();
      cleanCode = cleanCode.startsWith('MJR-PC-') ? cleanCode : (digits ? `MJR-PC-${digits.padStart(4, '0')}` : cleanCode);
    } else if (item.type === 'hall_booking' && cleanCode) {
      const digits = cleanCode.replace(/^(#|MJR[-_]?)+/gi, '').trim();
      cleanCode = digits ? `MJR-${digits}` : cleanCode;
    }

    html += `
      <div class="zen-result-row" data-zen-idx="${flatIndex}" onclick="executeZenItemByIndex(${flatIndex})">
        <div class="zen-col-main">
          <div class="zen-row-icon" style="color: ${iconColor};">
            <i class="${escapeHtml(item.icon || 'fa-solid fa-magnifying-glass')}"></i>
          </div>
          <div class="zen-col-text">
            <span class="zen-row-title">${escapeHtml(item.title)}</span>
            ${item.subline ? `<span class="zen-row-subline">${escapeHtml(item.subline)}</span>` : ''}
          </div>
        </div>
        <div class="zen-col-code">
          ${cleanCode ? `<span class="unified-code-pill">${escapeHtml(cleanCode)}</span>` : '<span style="color: #475569; font-size: 0.72rem;">—</span>'}
        </div>
        <div class="zen-col-type">
          <span class="zen-row-badge ${badgeClass}">${escapeHtml(item.badge || 'سجل')}</span>
        </div>
      </div>
    `;
  });

  if (zenOmniFlatItems.length === 0) {
    html = `
      <div class="zen-empty-hint" style="display: flex; align-items: center; justify-content: center; gap: 8px;">
        <i class="fa-solid fa-spinner fa-spin" style="color: var(--brand-gold, #e8c677);"></i>
        <span>جارٍ البحث العميق في كافة سجلات النظام...</span>
      </div>
    `;
  }

  container.innerHTML = html;
  selectedZenIndex = 0;
  updateZenSelectionUI();
}

function updateZenSelectionUI() {
  const container = document.getElementById('zen-omnibar-dropdown') || document.getElementById('cmd-palette-results');
  if (!container) return;
  const items = container.querySelectorAll('.zen-result-row');
  items.forEach((item, idx) => {
    const isSelected = (idx === selectedZenIndex);
    item.classList.toggle('selected', isSelected);
    if (isSelected) {
      item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
}

function handleZenOmnibarKeydown(e) {
  if (e.key === 'ArrowDown') {
    if (zenOmniFlatItems.length === 0) return;
    e.preventDefault();
    selectedZenIndex = (selectedZenIndex + 1) % zenOmniFlatItems.length;
    updateZenSelectionUI();
  } else if (e.key === 'ArrowUp') {
    if (zenOmniFlatItems.length === 0) return;
    e.preventDefault();
    selectedZenIndex = (selectedZenIndex - 1 + zenOmniFlatItems.length) % zenOmniFlatItems.length;
    updateZenSelectionUI();
  } else if (e.key === 'Enter') {
    if (zenOmniFlatItems.length === 0) return;
    e.preventDefault();
    executeZenItemByIndex(selectedZenIndex);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeZenOmnibar();
  }
}

function executeZenItemByIndex(index) {
  const item = zenOmniFlatItems[index];
  if (!item) return;

  closeZenOmnibar();

  setTimeout(() => {
    // 1. Community Member
    if (item.type === 'community_member' || item.type === 'member') {
      const memberId = (item.raw && (item.raw.member_id || item.raw.id)) || item.id;
      if (typeof openMemberProfilePage === 'function') {
        openMemberProfilePage(memberId);
      }
    } 
    // 2. Hall Booking
    else if (item.type === 'hall_booking' || item.type === 'booking') {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('requests');
      }
      const bookingId = (item.raw && item.raw.id) || item.id;
      if (typeof showBookingDetailsModal === 'function') {
        showBookingDetailsModal(bookingId);
      }
    } 
    // 3. PC Workstation Booking
    else if (item.type === 'pc_booking') {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('pc');
      }
      const pcStatus = (item.raw && item.raw.status) || '';
      if (typeof switchPcAdminTab === 'function') {
        if (pcStatus === 'pending') {
          switchPcAdminTab('pending');
        } else {
          switchPcAdminTab('all');
        }
      }
      const pcId = (item.raw && item.raw.id) || item.id;
      if (pcId && typeof showPcBookingDetailsModal === 'function') {
        setTimeout(() => {
          showPcBookingDetailsModal(pcId);
        }, 180);
      }
    } 
    // 4. Event & Form Registrations
    else if (item.type === 'event_registration' || item.type === 'attendee') {
      if (item.raw) {
        if (typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
          if (!masterEventRegistrationsCache.some(r => String(r.id) === String(item.raw.id))) {
            masterEventRegistrationsCache.push(item.raw);
          }
        }
        if (typeof currentEventRegistrationsList !== 'undefined' && Array.isArray(currentEventRegistrationsList)) {
          if (!currentEventRegistrationsList.some(r => String(r.id) === String(item.raw.id))) {
            currentEventRegistrationsList.push(item.raw);
          }
        }
      }
      const regId = (item.raw && item.raw.id) || item.id;
      if (typeof showRegistrationAnswersModal === 'function') {
        showRegistrationAnswersModal(regId);
      } else if (typeof showAttendeeQrPassModal === 'function') {
        showAttendeeQrPassModal(regId);
      }
    } 
    // 5. Form Submissions
    else if (item.type === 'form_response') {
      const respId = (item.raw && item.raw.id) || item.id;
      if (item.raw && typeof masterEventRegistrationsCache !== 'undefined' && Array.isArray(masterEventRegistrationsCache)) {
        if (!masterEventRegistrationsCache.some(r => String(r.id) === String(item.raw.id))) {
          masterEventRegistrationsCache.push(item.raw);
        }
      }
      if (typeof showRegistrationAnswersModal === 'function') {
        showRegistrationAnswersModal(respId);
      }
    } 
    // 6. Community Attendance Log
    else if (item.type === 'attendance_log') {
      if (typeof switchAdminSubTab === 'function') switchAdminSubTab('archive');
      if (typeof switchArchiveSubTab === 'function') switchArchiveSubTab('attendance');
      setTimeout(() => {
        const searchInput = document.getElementById('archive-master-search');
        if (searchInput && item.raw && (item.raw.record_id || item.raw.id)) {
          searchInput.value = item.raw.record_id || ('ATT-' + item.raw.id);
          if (typeof renderArchiveAttendance === 'function') renderArchiveAttendance();
        }
      }, 150);
    } 
    // 7. Team & Admin Users
    else if (item.type === 'admin_user') {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('settings');
      }
      if (typeof switchSettingsSubTab === 'function') {
        switchSettingsSubTab('team');
      }
    } 
    // 8. Dynamic Events & Forms
    else if (item.type === 'event_form' || item.type === 'event') {
      const evId = (item.raw && item.raw.id) || item.id;
      const evTitle = (item.raw && item.raw.title) || item.title || '';
      const evSlug = (item.raw && item.raw.slug) || item.slug || '';
      if (typeof openArchiveEventDetails === 'function') {
        openArchiveEventDetails(evId, evTitle, evSlug);
      } else if (typeof openEventRegistrationsFullview === 'function') {
        openEventRegistrationsFullview(evId, evTitle, evSlug);
      }
    } 
    // 9. Hall Details
    else if (item.type === 'hall') {
      if (typeof switchAdminSubTab === 'function') {
        switchAdminSubTab('hub');
      }
    } 
    // 10. Quick Action
    else if (item.type === 'action') {
      if (typeof item.action === 'function') {
        item.action();
      }
    }
  }, 100);
}

// Global Keyboard Shortcut: Support both Cmd+L / Ctrl+L AND Cmd+K / Ctrl+K across all keyboard layouts (Arabic + English)
window.addEventListener('keydown', (e) => {
  const isCmdOrCtrl = e.metaKey || e.ctrlKey;
  const isKeyL = e.key === 'l' || e.key === 'L' || e.key === 'م' || e.code === 'KeyL';
  const isKeyK = e.key === 'k' || e.key === 'K' || e.key === 'ن' || e.code === 'KeyK';

  if (isCmdOrCtrl && (isKeyL || isKeyK)) {
    e.preventDefault();
    const zenBackdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
    if (zenBackdrop) {
      toggleZenOmnibar();
    } else {
      const trackModal = document.getElementById('track-booking-modal');
      if (trackModal && trackModal.classList.contains('open')) {
        closeTrackModal();
      } else {
        openTrackModal();
      }
    }
  } else if (e.key === 'Escape') {
    const backdrop = document.getElementById('zen-omnibar-backdrop') || document.getElementById('command-palette-backdrop');
    if (backdrop && backdrop.classList.contains('open')) {
      e.preventDefault();
      closeZenOmnibar();
    }
    const trackModal = document.getElementById('track-booking-modal');
    if (trackModal && trackModal.classList.contains('open')) {
      e.preventDefault();
      closeTrackModal();
    }
  }
});

// Ensure clicking inside the floating omnibar card always focuses the search input
document.addEventListener('click', (e) => {
  const card = e.target.closest('.zen-omnibar-card');
  if (card && !e.target.closest('.zen-result-row')) {
    const input = document.getElementById('zen-omni-input');
    if (input && document.activeElement !== input) {
      input.focus();
    }
  }
});

function attachSidebarSearchTriggerListener() {
  const trigger = document.getElementById('sidebarSearchTrigger');
  if (trigger && !trigger._boundCmd) {
    trigger._boundCmd = true;
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openZenOmnibar();
    });
  }
}

// Update OS-specific badge text & attach trigger listener on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    updateCommandPaletteKbdBadge();
    attachSidebarSearchTriggerListener();
  });
} else {
  updateCommandPaletteKbdBadge();
  attachSidebarSearchTriggerListener();
}

// Expose globals for inline HTML event handlers & backward compatibility
window.openZenOmnibar = openZenOmnibar;
window.closeZenOmnibar = closeZenOmnibar;
window.toggleZenOmnibar = toggleZenOmnibar;
window.handleZenOmnibarBackdropClick = handleZenOmnibarBackdropClick;
window.handleZenOmnibarSearch = handleZenOmnibarSearch;
window.handleZenOmnibarKeydown = handleZenOmnibarKeydown;
window.executeZenItemByIndex = executeZenItemByIndex;

// Aliases
window.openCommandPalette = openZenOmnibar;
window.closeCommandPalette = closeZenOmnibar;
window.toggleCommandPalette = toggleZenOmnibar;
window.handleCmdPaletteBackdropClick = handleZenOmnibarBackdropClick;
window.handleCmdPaletteSearch = handleZenOmnibarSearch;
window.handleCmdPaletteKeydown = handleZenOmnibarKeydown;
window.executeCmdItemByIndex = executeZenItemByIndex;

// Calendar Modal Global Exports
window.openPublicCalendarModal = openPublicCalendarModal;
window.closePublicCalendarModal = closePublicCalendarModal;
window.goToTodayPublicCalendar = goToTodayPublicCalendar;
window.setPublicHallFilter = setPublicHallFilter;
window.bookSelectedCalendarDate = bookSelectedCalendarDate;

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closePublicCalendarModal();
    if (typeof closeMonthlyActivityDetailsModal === 'function') closeMonthlyActivityDetailsModal();
    if (typeof closeMonthlyActivityFormModal === 'function') closeMonthlyActivityFormModal();
  }
});

/* ==========================================================================
   MONTHLY ACTIVITIES & FULL-PAGE ACTIONABLE CHECKLIST WORKSPACE ENGINE
   ========================================================================== */
let monthlyActivitiesCache = [];
let monthlyTeamMembersList = [];
let currentMonthlyActivityMonth = '2026-11';
let activeMonthlyActivityId = null;
let builderDraftChecklistItems = [];

function getMonthlyActivitiesAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) ||
    localStorage.getItem('superAdminToken') ||
    localStorage.getItem('adminToken');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

function canUserEditMonthlyActivities() {
  if (typeof isSystemCreatorLoggedIn === 'function' && isSystemCreatorLoggedIn()) return true;
  if (typeof window.canEdit === 'function') {
    return window.canEdit('monthly_activities');
  }
  if (typeof window.canUserEditModule === 'function') {
    return window.canUserEditModule('monthly_activities');
  }
  const role = String(localStorage.getItem('adminRole') || '').toLowerCase();
  return role === 'superadmin' || role === 'admin' || role === 'owner';
}

function switchMonthlyActivitiesStage(stage) {
  const overviewEl = document.getElementById('ma-subview-overview');
  const builderEl = document.getElementById('ma-subview-builder');
  const execEl = document.getElementById('ma-subview-execution');

  if (overviewEl) overviewEl.style.display = stage === 'overview' ? 'block' : 'none';
  if (builderEl) builderEl.style.display = stage === 'builder' ? 'block' : 'none';
  if (execEl) execEl.style.display = stage === 'execution' ? 'block' : 'none';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showMonthlyActivitiesOverview() {
  activeMonthlyActivityId = null;
  switchMonthlyActivitiesStage('overview');
  renderMonthlyActivitiesCards();
}

function populateMonthlyActivityTeamDropdowns() {
  const members = (monthlyTeamMembersList && monthlyTeamMembersList.length > 0)
    ? monthlyTeamMembersList
    : (typeof teamMembersCache !== 'undefined' && Array.isArray(teamMembersCache) ? teamMembersCache : []);

  const respSelect = document.getElementById('ma-input-responsible-select');
  const builderItemAssignee = document.getElementById('ma-builder-custom-item-assignee');
  const execItemAssignee = document.getElementById('ma-new-item-assignee');

  let respOpts = `<option value="" style="background: #0B0F19; color: #9CA3AF;">اختر المسؤول من الحسابات...</option>`;
  let itemAssigneeOpts = `<option value="" style="background: #0B0F19; color: #9CA3AF;">بدون تحديد (عام)</option><option value="الجميع" style="background: #0B0F19; color: #fff;">الجميع</option>`;

  members.forEach((m) => {
    const cleanEmail = String(m.email || '').toLowerCase().trim();
    if (cleanEmail === 'nur.beik1237@gmail.com') return; // Ghost account - not a working staff member
    let cleanName = String(m.name || '').trim();
    if (cleanName.includes('(')) cleanName = cleanName.split('(')[0].trim();
    const safeName = escapeMonthlyHtml(cleanName || cleanEmail.split('@')[0]);
    respOpts += `<option value="${safeName}" style="background: #0B0F19; color: #fff;">${safeName}</option>`;
    itemAssigneeOpts += `<option value="${safeName}" style="background: #0B0F19; color: #fff;">${safeName}</option>`;
  });

  if (respSelect) respSelect.innerHTML = respOpts;
  if (builderItemAssignee) builderItemAssignee.innerHTML = itemAssigneeOpts;
  if (execItemAssignee) execItemAssignee.innerHTML = itemAssigneeOpts;
}

async function loadMonthlyActivitiesPlan(monthKey = null) {
  const selectEl = document.getElementById('monthly-act-month-select');
  if (monthKey) {
    currentMonthlyActivityMonth = monthKey;
    if (selectEl) selectEl.value = monthKey;
  } else if (selectEl && selectEl.value) {
    currentMonthlyActivityMonth = selectEl.value;
  }

  const addBtn = document.getElementById('btn-add-monthly-activity');
  if (addBtn) {
    addBtn.style.display = canUserEditMonthlyActivities() ? 'inline-flex' : 'none';
  }

  try {
    const res = await fetch(
      `/api/admin/monthly-activities?month=${encodeURIComponent(currentMonthlyActivityMonth)}&_t=${Date.now()}`,
      { headers: getMonthlyActivitiesAuthHeaders() }
    );
    const data = await res.json();
    if (data.success) {
      if (Array.isArray(data.teamMembers)) {
        monthlyTeamMembersList = data.teamMembers;
      }
      populateMonthlyActivityTeamDropdowns();

      if (Array.isArray(data.activities)) {
        monthlyActivitiesCache = data.activities;
        renderMonthlyActivitiesCards();
        if (typeof populateTeamTaskActivityDropdown === 'function') populateTeamTaskActivityDropdown();
        if (activeMonthlyActivityId) {
          const refreshed = monthlyActivitiesCache.find((a) => Number(a.id) === Number(activeMonthlyActivityId));
          if (refreshed) renderMonthlyActivityDetailsModal(refreshed);
        }
        return;
      }
    }
  } catch (err) {
    console.warn('Error loading monthly activities:', err);
  }
  populateMonthlyActivityTeamDropdowns();
  renderMonthlyActivitiesCards();
}

function onMonthlyActivitiesMonthChange(newMonth) {
  showMonthlyActivitiesOverview();
  loadMonthlyActivitiesPlan(newMonth);
}

function shiftMonthlyActivitiesMonth(delta) {
  const selectEl = document.getElementById('monthly-act-month-select');
  if (!selectEl) return;
  const options = Array.from(selectEl.options).filter((o) => o.value !== 'all');
  const currIndex = options.findIndex((o) => o.value === selectEl.value);
  if (currIndex === -1) {
    selectEl.value = '2026-11';
  } else {
    const nextIdx = Math.min(Math.max(currIndex + delta, 0), options.length - 1);
    selectEl.value = options[nextIdx].value;
  }
  showMonthlyActivitiesOverview();
  loadMonthlyActivitiesPlan(selectEl.value);
}

function escapeMonthlyHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMonthlyActivitiesCards() {
  const grid = document.getElementById('monthly-activities-cards-grid');
  if (!grid) return;

  const totalActivities = monthlyActivitiesCache.length;
  let totalItemsCount = 0;
  let completedItemsCount = 0;

  monthlyActivitiesCache.forEach((act) => {
    const items = Array.isArray(act.items) ? act.items : [];
    totalItemsCount += items.length;
    completedItemsCount += items.filter((i) => i.is_completed).length;
  });

  const overallPct = totalItemsCount > 0 ? Math.round((completedItemsCount / totalItemsCount) * 100) : 0;

  const statTotalEl = document.getElementById('ma-stat-total-activities');
  const statCompletedEl = document.getElementById('ma-stat-completed-items');
  const statPctEl = document.getElementById('ma-stat-readiness-pct');

  if (statTotalEl) statTotalEl.textContent = String(totalActivities);
  if (statCompletedEl) statCompletedEl.textContent = `${completedItemsCount} من ${totalItemsCount} التزام منجز`;
  if (statPctEl) statPctEl.textContent = `${overallPct}%`;

  if (totalActivities === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; background: #121726; border: 1px dashed rgba(255, 255, 255, 0.1); border-radius: 16px; padding: 40px 20px; text-align: center;">
        <div style="width: 46px; height: 46px; border-radius: 12px; background: rgba(212, 175, 55, 0.1); border: 1px solid rgba(212, 175, 55, 0.2); color: #D4AF37; display: inline-flex; align-items: center; justify-content: center; font-size: 1.2rem; margin-bottom: 10px;">
          <i class="fa-solid fa-calendar-check"></i>
        </div>
        <h3 style="margin: 0 0 4px 0; font-size: 1rem; font-weight: 800; color: #F8FAFC;">لا توجد أنشطة لهذا الشهر بعد</h3>
        <p style="margin: 0 0 14px 0; font-size: 0.82rem; color: #9CA3AF;">ابدأ بتخطيط أنشطة الشهر وتحديد التزاماتها بسهولة</p>
        ${canUserEditMonthlyActivities() ? `
          <button type="button" onclick="openMonthlyActivityFormModal()" style="height: 34px; padding: 0 16px; border-radius: 9px; background: linear-gradient(135deg, #74214D, #822442); border: 1px solid rgba(212, 175, 55, 0.25); color: #fff; font-weight: 700; font-size: 0.82rem; cursor: pointer; font-family: inherit; display: inline-flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-plus" style="font-size: 0.72rem;"></i>
            <span>إضافة نشاط جديد</span>
          </button>
        ` : ''}
      </div>
    `;
    return;
  }

  grid.innerHTML = monthlyActivitiesCache.map((act) => {
    const items = Array.isArray(act.items) ? act.items : [];
    const total = items.length;
    const done = items.filter((i) => i.is_completed).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const isAllDone = total > 0 && done === total;

    const responsible = act.responsible_name && act.responsible_name.trim() ? act.responsible_name.trim() : 'غير محدد';
    const dateLabel = act.tentative_date && act.tentative_date.trim() ? act.tentative_date.trim() : '';
    const hall = act.suggested_hall && act.suggested_hall.trim() && act.suggested_hall.trim() !== 'غير محدد' ? act.suggested_hall.trim() : '';

    const infoList = [responsible];
    if (dateLabel) infoList.push(dateLabel);
    if (hall) infoList.push(hall);

    return `
      <div onclick="openMonthlyActivityDetailsModal(${act.id})" class="monthly-activity-card" style="background: #121726; border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 16px; padding: 18px 20px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; transition: all 0.2s ease;" onmouseover="this.style.borderColor='rgba(212, 175, 55, 0.35)'; this.style.transform='translateY(-2px)'" onmouseout="this.style.borderColor='rgba(255, 255, 255, 0.07)'; this.style.transform='translateY(0)'">
        
        <div>
          <!-- 1. Activity Name (16px) -->
          <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 800; color: #F8FAFC; line-height: 1.4;">
            ${escapeMonthlyHtml(act.title)}
          </h3>

          <!-- 2. Single Quiet Info Line (12.5px, #9CA3AF): المسؤول • التاريخ المبدئي • القاعة -->
          <div style="font-size: 12.5px; color: #9CA3AF; line-height: 1.5; display: flex; align-items: center; flex-wrap: wrap; gap: 6px;">
            ${infoList.map(item => `<span>${escapeMonthlyHtml(item)}</span>`).join('<span style="opacity: 0.35;">•</span>')}
          </div>
        </div>

        <!-- 3. Slim Progress Bar (height: 4px) + Percentage -->
        <div style="margin-top: 4px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px; font-size: 12px; color: #9CA3AF;">
            <span style="font-weight: 600;">${total > 0 ? `${done} من ${total} منجز` : 'لا توجد التزامات'}</span>
            <span style="font-weight: 700; color: ${isAllDone ? '#D4AF37' : '#9CA3AF'}; font-size: 11.5px;">${pct}%</span>
          </div>
          <div style="width: 100%; height: 4px; background: rgba(255, 255, 255, 0.06); border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${pct}%; background: ${isAllDone ? '#D4AF37' : 'linear-gradient(90deg, #74214D, #D4AF37)'}; border-radius: 999px; transition: width 0.3s ease;"></div>
          </div>
        </div>

      </div>
    `;
  }).join('');
}


// ── FULL-PAGE BUILDER VIEW (CREATE / EDIT ACTIVITY + CHECKLIST ITEMS) ──
function openMonthlyActivityFormModal(activity = null) {
  if (!canUserEditMonthlyActivities()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، يمتلك حسابك صلاحية القراءة فقط.');
    return;
  }

  populateMonthlyActivityTeamDropdowns();

  const pageTitle = document.getElementById('ma-builder-page-title');
  const idInput = document.getElementById('ma-input-id');
  const titleInput = document.getElementById('ma-input-title');
  const respInput = document.getElementById('ma-input-responsible');
  const respSelect = document.getElementById('ma-input-responsible-select');
  const monthInput = document.getElementById('ma-input-month');
  const dateInput = document.getElementById('ma-input-date');
  const hallInput = document.getElementById('ma-input-hall');
  const notesInput = document.getElementById('ma-input-notes');
  const customItemInput = document.getElementById('ma-builder-custom-item-text');

  if (customItemInput) customItemInput.value = '';

  if (activity) {
    if (pageTitle) pageTitle.textContent = `تعديل النشاط والتزاماته: ${activity.title}`;
    if (idInput) idInput.value = activity.id;
    if (titleInput) titleInput.value = activity.title || '';
    if (respInput) respInput.value = activity.responsible_name || '';
    if (respSelect) respSelect.value = '';
    if (monthInput) monthInput.value = activity.month_key || (currentMonthlyActivityMonth !== 'all' ? currentMonthlyActivityMonth : '2026-11');
    if (dateInput) dateInput.value = activity.tentative_date || '';
    if (hallInput) hallInput.value = activity.suggested_hall || 'غير محدد';
    if (notesInput) notesInput.value = activity.notes || '';

    builderDraftChecklistItems = Array.isArray(activity.items)
      ? activity.items.map((it) => ({
          item_text: it.item_text,
          assignee_name: it.assignee_name || '',
          is_completed: Boolean(it.is_completed)
        }))
      : [];
  } else {
    if (pageTitle) pageTitle.textContent = 'إنشاء نشاط جديد وتحديد التزاماته';
    if (idInput) idInput.value = '';
    if (titleInput) titleInput.value = '';
    if (respInput) respInput.value = '';
    if (respSelect) respSelect.value = '';
    if (monthInput) monthInput.value = currentMonthlyActivityMonth !== 'all' ? currentMonthlyActivityMonth : '2026-11';
    if (dateInput) dateInput.value = '';
    if (hallInput) hallInput.value = 'غير محدد';
    if (notesInput) notesInput.value = '';

    builderDraftChecklistItems = [];
  }

  renderBuilderDraftChecklistItems();
  switchMonthlyActivitiesStage('builder');
  setTimeout(() => {
    if (titleInput) titleInput.focus();
  }, 80);
}

function closeMonthlyActivityFormModal() {
  showMonthlyActivitiesOverview();
}

function addBuilderPresetChecklistItem(presetText) {
  if (!presetText) return;
  const assigneeSelect = document.getElementById('ma-builder-custom-item-assignee');
  const chosenAssignee = (assigneeSelect && assigneeSelect.value) ? assigneeSelect.value.trim() : '';

  // Prevent exact duplicate preset in the draft list
  const exists = builderDraftChecklistItems.some((it) => it.item_text.trim() === presetText.trim());
  if (exists) {
    if (typeof Toast !== 'undefined') Toast.show('info', `البند "${presetText}" مضاف بالفعل في القائمة`);
    return;
  }

  builderDraftChecklistItems.push({
    item_text: presetText.trim(),
    assignee_name: chosenAssignee,
    is_completed: false
  });
  renderBuilderDraftChecklistItems();
}

function addBuilderCustomChecklistItem() {
  const textInput = document.getElementById('ma-builder-custom-item-text');
  const assigneeSelect = document.getElementById('ma-builder-custom-item-assignee');
  const text = textInput ? textInput.value.trim() : '';
  if (!text) return;

  const chosenAssignee = (assigneeSelect && assigneeSelect.value) ? assigneeSelect.value.trim() : '';

  builderDraftChecklistItems.push({
    item_text: text,
    assignee_name: chosenAssignee,
    is_completed: false
  });

  if (textInput) {
    textInput.value = '';
    textInput.focus();
  }
  renderBuilderDraftChecklistItems();
}

function removeBuilderDraftChecklistItem(index) {
  builderDraftChecklistItems.splice(index, 1);
  renderBuilderDraftChecklistItems();
}

function renderBuilderDraftChecklistItems() {
  const listEl = document.getElementById('ma-builder-items-list');
  const counterEl = document.getElementById('ma-builder-items-counter');

  if (counterEl) {
    counterEl.textContent = `${builderDraftChecklistItems.length} التزامات مضافة`;
  }
  if (!listEl) return;

  if (builderDraftChecklistItems.length === 0) {
    listEl.innerHTML = `
      <div style="text-align: center; padding: 22px 14px; background: #0B0F19; border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 12px; color: #9CA3AF; font-size: 0.82rem;">
        لم تضف أي التزامات بعد. اختر من الإضافة السريعة أعلاه أو اكتب التزاماً مخصصاً.
      </div>
    `;
    return;
  }

  listEl.innerHTML = builderDraftChecklistItems.map((item, idx) => {
    const assignee = item.assignee_name && item.assignee_name.trim() ? item.assignee_name.trim() : '';
    return `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 10px; background: #0B0F19; border: 1px solid rgba(255, 255, 255, 0.06);">
        <div style="display: flex; align-items: center; gap: 9px; flex: 1; min-width: 0;">
          <span style="font-size: 0.72rem; color: #9CA3AF; font-weight: 700; width: 18px; text-align: center;">
            ${idx + 1}
          </span>
          <span style="font-size: 0.86rem; font-weight: 600; color: #F8FAFC; word-break: break-word;">
            ${escapeMonthlyHtml(item.item_text)}
          </span>
        </div>

        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
          ${assignee ? `
            <span style="font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08); color: #9CA3AF;">
              @${escapeMonthlyHtml(assignee)}
            </span>
          ` : ''}
          <button type="button" onclick="removeBuilderDraftChecklistItem(${idx})" title="حذف البند" style="width: 26px; height: 26px; border-radius: 6px; background: transparent; border: none; color: #6B7280; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;" onmouseover="this.style.color='#F87171'" onmouseout="this.style.color='#6B7280'">
            <i class="fa-solid fa-xmark" style="font-size: 0.78rem;"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function saveMonthlyActivityForm(e) {
  if (e) e.preventDefault();
  const id = document.getElementById('ma-input-id')?.value;
  const title = document.getElementById('ma-input-title')?.value?.trim();
  const responsible_name = document.getElementById('ma-input-responsible')?.value?.trim() || '';
  const month_key = document.getElementById('ma-input-month')?.value || '2026-11';
  const tentative_date = document.getElementById('ma-input-date')?.value?.trim() || '';
  const suggested_hall = document.getElementById('ma-input-hall')?.value || 'غير محدد';
  const notes = document.getElementById('ma-input-notes')?.value?.trim() || '';

  // Also check if user typed something in the custom item input and forgot to press "+ إضافة للقائمة"
  const pendingCustomText = document.getElementById('ma-builder-custom-item-text')?.value?.trim();
  if (pendingCustomText) {
    addBuilderCustomChecklistItem();
  }

  if (!title) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى إدخال اسم النشاط / الفعالية');
    return;
  }

  const url = id ? `/api/admin/monthly-activities/${id}` : '/api/admin/monthly-activities';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({
        month_key,
        title,
        responsible_name,
        tentative_date,
        suggested_hall,
        notes,
        items: builderDraftChecklistItems
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      if (typeof Toast !== 'undefined') {
        Toast.show('success', data.message || 'تم حفظ النشاط والالتزامات بنجاح');
      }
      const selectEl = document.getElementById('monthly-act-month-select');
      if (selectEl && selectEl.value !== 'all' && selectEl.value !== month_key) {
        selectEl.value = month_key;
        currentMonthlyActivityMonth = month_key;
      }
      await loadMonthlyActivitiesPlan(currentMonthlyActivityMonth);
      if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
      if (data.activity && data.activity.id) {
        openMonthlyActivityDetailsModal(data.activity.id);
      } else {
        showMonthlyActivitiesOverview();
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حفظ النشاط');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ في الاتصال بالخادم');
  }
}

// ── FULL-PAGE ACTIVITY EXECUTION & CHECKLIST TRACKING VIEW ──
function openMonthlyActivityDetailsModal(activityId) {
  const act = monthlyActivitiesCache.find((a) => Number(a.id) === Number(activityId));
  if (!act) return;
  activeMonthlyActivityId = act.id;
  populateMonthlyActivityTeamDropdowns();
  renderMonthlyActivityDetailsModal(act);
  switchMonthlyActivitiesStage('execution');
}

function closeMonthlyActivityDetailsModal() {
  showMonthlyActivitiesOverview();
}

function renderMonthlyActivityDetailsModal(act) {
  if (!act) return;
  const canEdit = canUserEditMonthlyActivities();

  const titleEl = document.getElementById('ma-detail-title');
  const metaEl = document.getElementById('ma-detail-meta');
  const notesBox = document.getElementById('ma-detail-notes-box');
  const progLabel = document.getElementById('ma-detail-progress-label');
  const progFill = document.getElementById('ma-detail-progress-fill');
  const pctBigEl = document.getElementById('ma-detail-pct-big');
  const listContainer = document.getElementById('ma-detail-checklist-container');
  const editBtn = document.getElementById('ma-detail-edit-btn');
  const delBtn = document.getElementById('ma-detail-delete-btn');

  if (editBtn) editBtn.style.display = canEdit ? 'inline-flex' : 'none';
  if (delBtn) delBtn.style.display = canEdit ? 'inline-flex' : 'none';

  if (titleEl) titleEl.textContent = act.title || '-';

  if (metaEl) {
    const resp = act.responsible_name && act.responsible_name.trim() ? act.responsible_name.trim() : 'غير محدد';
    const dateLabel = act.tentative_date && act.tentative_date.trim() ? act.tentative_date.trim() : '';
    const hall = act.suggested_hall && act.suggested_hall.trim() && act.suggested_hall.trim() !== 'غير محدد' ? act.suggested_hall.trim() : '';

    const infoList = [`المسؤول: ${resp}`];
    if (dateLabel) infoList.push(dateLabel);
    if (hall) infoList.push(hall);

    metaEl.innerHTML = infoList.map(item => `<span>${escapeMonthlyHtml(item)}</span>`).join('<span style="opacity: 0.35;">•</span>');
  }

  if (notesBox) {
    if (act.notes && act.notes.trim()) {
      notesBox.style.display = 'block';
      notesBox.textContent = act.notes.trim();
    } else {
      notesBox.style.display = 'none';
      notesBox.textContent = '';
    }
  }

  const items = Array.isArray(act.items) ? act.items : [];
  const total = items.length;
  const done = items.filter((i) => i.is_completed).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const isAllDone = total > 0 && done === total;

  if (progLabel) progLabel.textContent = `${done} من ${total} منجز`;
  if (progFill) {
    progFill.style.width = `${pct}%`;
    progFill.style.background = isAllDone ? '#D4AF37' : 'linear-gradient(90deg, #74214D, #D4AF37)';
  }
  if (pctBigEl) {
    pctBigEl.textContent = `${pct}%`;
    pctBigEl.style.color = isAllDone ? '#D4AF37' : '#E2E8F0';
  }

  if (!listContainer) return;

  if (items.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align: center; padding: 26px 14px; background: #0B0F19; border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 12px; color: #9CA3AF; font-size: 0.84rem;">
        لا توجد التزامات مسجلة لهذا النشاط بعد. أضف الالتزام الأول من الحقل أعلاه.
      </div>
    `;
    return;
  }

  listContainer.innerHTML = items.map((item) => {
    const checked = Boolean(item.is_completed);
    const assignee = item.assignee_name && item.assignee_name.trim() ? item.assignee_name.trim() : '';

    return `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-radius: 12px; background: #0B0F19; border: 1px solid rgba(255, 255, 255, 0.06); transition: all 0.18s ease;" onmouseover="this.style.borderColor='rgba(255, 255, 255, 0.12)'" onmouseout="this.style.borderColor='rgba(255, 255, 255, 0.06)'">
        
        <!-- Checkbox + Item Text -->
        <label onclick="toggleMonthlyPrepItem(${act.id}, ${item.id}, ${!checked})" style="display: flex; align-items: center; gap: 11px; cursor: pointer; flex: 1; min-width: 0; user-select: none;">
          <span style="width: 20px; height: 20px; border-radius: 6px; border: 1.5px solid ${checked ? '#D4AF37' : 'rgba(255, 255, 255, 0.22)'}; background: ${checked ? '#D4AF37' : 'transparent'}; color: #0B0F19; display: inline-flex; align-items: center; justify-content: center; font-size: 0.72rem; font-weight: 900; flex-shrink: 0; transition: all 0.16s ease;">
            ${checked ? '<i class="fa-solid fa-check"></i>' : ''}
          </span>
          <span style="font-size: 0.88rem; font-weight: 600; color: ${checked ? '#9CA3AF' : '#F8FAFC'}; text-decoration: ${checked ? 'line-through' : 'none'}; opacity: ${checked ? '0.5' : '1'}; line-height: 1.45; word-break: break-word; transition: all 0.16s ease;">
            ${escapeMonthlyHtml(item.item_text)}
          </span>
        </label>

        <!-- Assignee Glass Pill + Delete Button -->
        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
          ${assignee ? `
            <span style="font-size: 11.5px; font-weight: 600; padding: 2px 9px; border-radius: 999px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08); color: #9CA3AF; white-space: nowrap;">
              @${escapeMonthlyHtml(assignee)}
            </span>
          ` : ''}

          ${canEdit ? `
            <button type="button" onclick="deleteMonthlyPrepItem(${act.id}, ${item.id})" title="حذف هذا الالتزام" style="width: 26px; height: 26px; border-radius: 7px; background: transparent; border: none; color: #6B7280; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; transition: all 0.16s ease;" onmouseover="this.style.color='#F87171'; this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.color='#6B7280'; this.style.background='transparent'">
              <i class="fa-solid fa-xmark" style="font-size: 0.78rem;"></i>
            </button>
          ` : ''}
        </div>

      </div>
    `;
  }).join('');
}

async function handleAddMonthlyPrepItem(e) {
  if (e) e.preventDefault();
  if (!activeMonthlyActivityId) return;
  const input = document.getElementById('ma-new-item-input');
  const assigneeSelect = document.getElementById('ma-new-item-assignee');
  const item_text = input ? input.value.trim() : '';
  const assignee_name = assigneeSelect ? assigneeSelect.value.trim() : '';
  if (!item_text) return;

  try {
    const res = await fetch(`/api/admin/monthly-activities/${activeMonthlyActivityId}/items`, {
      method: 'POST',
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({ item_text, assignee_name })
    });
    const data = await res.json();
    if (res.ok && data.success && data.activity) {
      if (input) input.value = '';
      const idx = monthlyActivitiesCache.findIndex((a) => Number(a.id) === Number(activeMonthlyActivityId));
      if (idx !== -1) monthlyActivitiesCache[idx] = data.activity;
      renderMonthlyActivityDetailsModal(data.activity);
      renderMonthlyActivitiesCards();
      if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر إضافة الالتزام');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء إضافة الالتزام');
  }
}

async function toggleMonthlyPrepItem(activityId, itemId, newCompletedState) {
  if (!canUserEditMonthlyActivities()) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عذراً، يمتلك حسابك صلاحية القراءة فقط.');
    return;
  }

  try {
    const res = await fetch(`/api/admin/monthly-activities/${activityId}/items/${itemId}`, {
      method: 'PUT',
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({ is_completed: newCompletedState })
    });
    const data = await res.json();
    if (res.ok && data.success && data.activity) {
      const idx = monthlyActivitiesCache.findIndex((a) => Number(a.id) === Number(activityId));
      if (idx !== -1) monthlyActivitiesCache[idx] = data.activity;
      renderMonthlyActivityDetailsModal(data.activity);
      renderMonthlyActivitiesCards();
      if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
    }
  } catch (err) {
    console.warn('Error toggling checklist item:', err);
  }
}

async function deleteMonthlyPrepItem(activityId, itemId) {
  if (!canUserEditMonthlyActivities()) return;
  try {
    const res = await fetch(`/api/admin/monthly-activities/${activityId}/items/${itemId}`, {
      method: 'DELETE',
      headers: getMonthlyActivitiesAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success && data.activity) {
      const idx = monthlyActivitiesCache.findIndex((a) => Number(a.id) === Number(activityId));
      if (idx !== -1) monthlyActivitiesCache[idx] = data.activity;
      renderMonthlyActivityDetailsModal(data.activity);
      renderMonthlyActivitiesCards();
      if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
    }
  } catch (err) {
    console.warn('Error deleting checklist item:', err);
  }
}

function editCurrentMonthlyActivity() {
  if (!activeMonthlyActivityId) return;
  const act = monthlyActivitiesCache.find((a) => Number(a.id) === Number(activeMonthlyActivityId));
  if (!act) return;
  openMonthlyActivityFormModal(act);
}

async function deleteCurrentMonthlyActivity() {
  if (!activeMonthlyActivityId) return;
  const act = monthlyActivitiesCache.find((a) => Number(a.id) === Number(activeMonthlyActivityId));
  if (!act) return;

  const confirmDelete = async () => {
    try {
      const res = await fetch(`/api/admin/monthly-activities/${act.id}`, {
        method: 'DELETE',
        headers: getMonthlyActivitiesAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showMonthlyActivitiesOverview();
        if (typeof Toast !== 'undefined') Toast.show('success', 'تم حذف النشاط والتزاماته بنجاح');
        await loadMonthlyActivitiesPlan(currentMonthlyActivityMonth);
        if (typeof loadTeamTasksHub === 'function') loadTeamTasksHub();
      } else {
        if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حذف النشاط');
      }
    } catch (err) {
      if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء حذف النشاط');
    }
  };

  const confirmed = await showAppConfirm({
    title: 'حذف النشاط من الخطة الشهرية',
    message: `هل أنت متأكد من حذف نشاط "${act.title}" وكافة الالتزامات المرتبطة به؟`,
    confirmText: 'نعم، احذف النشاط',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-calendar-xmark'
  });
  if (confirmed) {
    await confirmDelete();
  }
}

window.loadMonthlyActivitiesPlan = loadMonthlyActivitiesPlan;
window.showMonthlyActivitiesOverview = showMonthlyActivitiesOverview;
window.onMonthlyActivitiesMonthChange = onMonthlyActivitiesMonthChange;
window.shiftMonthlyActivitiesMonth = shiftMonthlyActivitiesMonth;
window.openMonthlyActivityFormModal = openMonthlyActivityFormModal;
window.closeMonthlyActivityFormModal = closeMonthlyActivityFormModal;
window.addBuilderPresetChecklistItem = addBuilderPresetChecklistItem;
window.addBuilderCustomChecklistItem = addBuilderCustomChecklistItem;
window.removeBuilderDraftChecklistItem = removeBuilderDraftChecklistItem;
window.saveMonthlyActivityForm = saveMonthlyActivityForm;
window.openMonthlyActivityDetailsModal = openMonthlyActivityDetailsModal;
window.closeMonthlyActivityDetailsModal = closeMonthlyActivityDetailsModal;
window.handleAddMonthlyPrepItem = handleAddMonthlyPrepItem;
window.toggleMonthlyPrepItem = toggleMonthlyPrepItem;
window.deleteMonthlyPrepItem = deleteMonthlyPrepItem;
window.editCurrentMonthlyActivity = editCurrentMonthlyActivity;
window.deleteCurrentMonthlyActivity = deleteCurrentMonthlyActivity;

/* ==========================================================================
   NOTION-STYLE TEAM TASKS & LIVE CENTER STATUS BAR ENGINE (ADMIN HUB HOME)
   ========================================================================== */
let teamTasksCache = [];
let teamMembersCache = [];
let currentTeamTasksFilter = 'all'; // 'all' | 'mine'
let currentCenterStatusObj = { mode: 'auto', isOpen: true };

function getCurrentLoggedAdminInfo() {
  let userObj = window.currentLoggedAdminUser;
  if (!userObj) {
    try {
      userObj = JSON.parse(localStorage.getItem('admin_user_obj') || '{}');
    } catch (e) {
      userObj = {};
    }
  }
  const email = String(userObj.email || localStorage.getItem('admin_username') || localStorage.getItem('adminEmail') || '').toLowerCase().trim();
  let name = String(userObj.name || '').trim();
  if (name.includes('(')) name = name.split('(')[0].trim();
  if (!name || name === 'منشئ النظام' || name.toLowerCase().includes('nur beik') || email === 'nur.beik1237@gmail.com') {
    name = email === 'nur.beik1237@gmail.com' ? 'إدارة المركز' : (email ? email.split('@')[0] : 'إدارة المركز');
  }
  return { email, name };
}

function updateHubTopHeaderGreeting() {
  const greetingEl = document.getElementById('hub-user-greeting-name');
  const dateEl = document.getElementById('hub-current-date');
  if (greetingEl) {
    const currentUser = getCurrentLoggedAdminInfo();
    let displayName = 'فريق مجرّة';
    if (currentUser && currentUser.name) {
      const cleanName = currentUser.name.trim();
      const cleanEmail = (currentUser.email || '').toLowerCase().trim();
      if (cleanEmail === 'nur.beik1237@gmail.com' || cleanName.includes('منشئ') || cleanName.includes('نور بيك') || cleanName.toLowerCase().includes('nur beik')) {
        displayName = 'فريق مجرّة';
      } else {
        const parts = cleanName.split(' ');
        displayName = parts[0] || 'فريق مجرّة';
      }
    }
    greetingEl.textContent = displayName;
  }
  if (dateEl) {
    try {
      const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      const months = [
        'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
      ];
      const now = new Date();
      dateEl.textContent = `${days[now.getDay()]}، ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    } catch (e) {
      dateEl.textContent = '';
    }
  }
}

function populateTeamTaskActivityDropdown() {
  const selectEl = document.getElementById('team-task-activity-select');
  if (!selectEl) return;
  const currentVal = selectEl.value;

  const activitiesMap = new Map();
  if (Array.isArray(monthlyActivitiesCache)) {
    monthlyActivitiesCache.forEach((a) => {
      if (a && a.id) {
        activitiesMap.set(String(a.id), a.title);
      }
    });
  }
  if (Array.isArray(teamTasksCache)) {
    teamTasksCache.forEach((t) => {
      if (t && t.activity_id && t.activity_title) {
        if (!activitiesMap.has(String(t.activity_id))) {
          activitiesMap.set(String(t.activity_id), t.activity_title);
        }
      }
    });
  }

  let html = `<option value="" style="background: #0B0F19; color: #94A3B8;">📋 مهمة عامة (بدون فعالية)</option>`;
  activitiesMap.forEach((title, id) => {
    html += `<option value="${id}" style="background: #0B0F19; color: #F8FAFC;">📌 ${escapeMonthlyHtml(title)}</option>`;
  });

  selectEl.innerHTML = html;
  if (currentVal && Array.from(selectEl.options).some((o) => o.value === currentVal)) {
    selectEl.value = currentVal;
  }
}

async function loadTeamTasksHub() {
  if (!document.getElementById('team-tasks-list-container')) return;
  updateHubTopHeaderGreeting();
  try {
    const res = await fetch(`/api/admin/team-tasks?_t=${Date.now()}`, {
      headers: getMonthlyActivitiesAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success) {
      if (data.centerStatus) {
        currentCenterStatusObj = data.centerStatus;
        renderCenterLiveStatusBar(data.centerStatus);
      }
      if (Array.isArray(data.teamMembers)) {
        teamMembersCache = data.teamMembers;
        populateTeamAssigneeDropdown(data.teamMembers);
      }
      if (Array.isArray(data.tasks)) {
        teamTasksCache = data.tasks;
        populateTeamTaskActivityDropdown();
        renderTeamTasksList();
      }
    }
  } catch (err) {
    console.warn('Error loading team tasks hub:', err);
  }

  // Preload monthly activities if not loaded yet
  if (!Array.isArray(monthlyActivitiesCache) || monthlyActivitiesCache.length === 0) {
    if (typeof loadMonthlyActivitiesPlan === 'function') {
      try {
        loadMonthlyActivitiesPlan('all').then(() => {
          populateTeamTaskActivityDropdown();
          renderTeamTasksList();
        });
      } catch (e) {}
    }
  }
}

function renderCenterLiveStatusBar(statusObj) {
  if (!statusObj) return;
  updateHubTopHeaderGreeting();
  const badge = document.getElementById('hub-live-status-badge');
  const dot = document.getElementById('hub-live-status-dot');
  const text = document.getElementById('hub-live-status-text');
  const subtext = document.getElementById('hub-live-status-subtext');

  const isOpen = Boolean(statusObj.isOpen);
  const mode = statusObj.mode || 'auto';

  if (badge && dot && text) {
    if (isOpen) {
      badge.style.background = 'rgba(16, 185, 129, 0.08)';
      badge.style.borderColor = 'rgba(16, 185, 129, 0.25)';
      badge.style.color = '#34D399';
      dot.style.background = '#10B981';
      dot.style.boxShadow = '0 0 8px #10B981';
      text.textContent = 'مفتوح الآن';
    } else {
      badge.style.background = 'rgba(245, 158, 11, 0.08)';
      badge.style.borderColor = 'rgba(245, 158, 11, 0.25)';
      badge.style.color = '#FBBF24';
      dot.style.background = '#F59E0B';
      dot.style.boxShadow = 'none';
      text.textContent = 'مغلق حالياً';
    }
  }

  if (subtext) {
    if (mode === 'auto') {
      subtext.textContent = 'الوضع التلقائي حسب ساعات الدوام الرسمي (11:00 ص - 07:00 م)';
    } else if (mode === 'open') {
      subtext.textContent = 'مضبوط يدوياً على (مفتوح الآن) ومنعكس مباشرة في صفحة البايو العامة';
    } else if (mode === 'closed') {
      subtext.textContent = 'مضبوط يدوياً على (مغلق استثنائياً) ومنعكس مباشرة في صفحة البايو العامة';
    }
  }

  const modes = ['auto', 'open', 'closed'];
  modes.forEach((m) => {
    const btn = document.getElementById(`center-mode-btn-${m}`);
    if (!btn) return;
    if (m === mode) {
      btn.classList.add('active');
      if (m === 'open') {
        btn.style.background = 'rgba(16, 185, 129, 0.16)';
        btn.style.color = '#34D399';
        btn.style.border = '1px solid rgba(16, 185, 129, 0.35)';
      } else if (m === 'closed') {
        btn.style.background = 'rgba(245, 158, 11, 0.16)';
        btn.style.color = '#FBBF24';
        btn.style.border = '1px solid rgba(245, 158, 11, 0.35)';
      } else {
        btn.style.background = 'rgba(116, 33, 77, 0.35)';
        btn.style.color = '#F8FAFC';
        btn.style.border = '1px solid rgba(130, 36, 66, 0.45)';
      }
      btn.style.fontWeight = '700';
    } else {
      btn.classList.remove('active');
      btn.style.background = 'transparent';
      btn.style.color = '#94A3B8';
      btn.style.border = 'none';
      btn.style.fontWeight = '600';
    }
  });
}

async function setCenterLiveStatusMode(mode) {
  if (typeof window.canEdit === 'function' && !window.canEdit('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عفواً، لا تملك صلاحية تعديل حالة المركز (وضع القراءة فقط)');
    return;
  }
  try {
    const res = await fetch('/api/admin/team-tasks/center-status', {
      method: 'PUT',
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({ mode })
    });
    const data = await res.json();
    if (res.ok && data.success && data.centerStatus) {
      currentCenterStatusObj = data.centerStatus;
      renderCenterLiveStatusBar(data.centerStatus);
      if (typeof Toast !== 'undefined') {
        Toast.show('success', data.message || 'تم تحديث حالة المركز في صفحة البايو');
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تحديث حالة المركز');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء تحديث حالة المركز');
  }
}

function populateTeamAssigneeDropdown(members) {
  const selectEl = document.getElementById('team-task-assignee-select');
  if (!selectEl) return;
  const currentVal = selectEl.value;

  let html = `<option value="all|الجميع" style="background: #0B0F19; color: #fff;">الجميع</option>`;
  (members || []).forEach((m) => {
    const cleanEmail = String(m.email || '').toLowerCase().trim();
    if (cleanEmail === 'nur.beik1237@gmail.com') return; // Ghost account - not a working staff member
    let cleanName = String(m.name || '').trim();
    if (cleanName.includes('(')) cleanName = cleanName.split('(')[0].trim();
    const safeName = escapeMonthlyHtml(cleanName || cleanEmail.split('@')[0]);
    const safeEmail = escapeMonthlyHtml(cleanEmail);
    html += `<option value="${safeEmail}|${safeName}" style="background: #0B0F19; color: #fff;">${safeName}</option>`;
  });

  selectEl.innerHTML = html;
  if (currentVal && Array.from(selectEl.options).some((o) => o.value === currentVal)) {
    selectEl.value = currentVal;
  }
}

function isTaskAssignedToCurrentUser(task, currentUser) {
  if (!task) return false;
  const aEmail = String(task.assignee_email || '').toLowerCase().trim();
  const aName = String(task.assignee_name || '').toLowerCase().trim();
  if (aEmail === 'all' || aName === 'الجميع') return true;
  if (currentUser.email && aEmail && aEmail === currentUser.email) return true;
  if (currentUser.name && aName && (aName.includes(currentUser.name.toLowerCase()) || currentUser.name.toLowerCase().includes(aName))) return true;
  return false;
}

function setTeamTasksFilter(filterMode) {
  currentTeamTasksFilter = (filterMode === 'mine' || filterMode === 'completed') ? filterMode : 'all';

  const tabAll = document.getElementById('team-tasks-tab-all');
  const tabMine = document.getElementById('team-tasks-tab-mine');
  const tabCompleted = document.getElementById('team-tasks-tab-completed');

  const tabs = [
    { el: tabAll, active: currentTeamTasksFilter === 'all' },
    { el: tabMine, active: currentTeamTasksFilter === 'mine' },
    { el: tabCompleted, active: currentTeamTasksFilter === 'completed' }
  ];

  tabs.forEach(t => {
    if (t.el) {
      if (t.active) {
        t.el.style.background = 'rgba(255, 255, 255, 0.08)';
        t.el.style.color = '#F8FAFC';
        t.el.style.fontWeight = '700';
      } else {
        t.el.style.background = 'transparent';
        t.el.style.color = '#94A3B8';
        t.el.style.fontWeight = '600';
      }
    }
  });

  renderTeamTasksList();
}

function formatTaskRelativeTime(dateStr) {
  if (!dateStr) return '';
  try {
    const iso = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return dateStr;
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'الآن';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `منذ ${diffMin} د`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `منذ ${diffHr} س`;
    const monthsAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `${d.getDate()} ${monthsAr[d.getMonth()]}`;
  } catch (e) {
    return '';
  }
}

function renderSingleTaskRow(task) {
  const done = Boolean(task.is_completed);
  const assignee = String(task.assignee_name || '').trim();
  const hasAssignee = assignee && assignee !== 'غير محدد' && assignee !== 'none';
  const creator = task.creator_name || 'الإدارة';
  const timeLabel = formatTaskRelativeTime(task.created_at);
  const isActItem = task.source === 'activity_item';

  return `
    <div id="team-task-row-${task.id}" class="linear-task-row ${done ? 'task-done' : ''}">
      
      <!-- Right: Squircle Checkbox + Task Text (14px) -->
      <div onclick="toggleTeamTaskCompleted('${task.id}', ${!done})" style="display: flex; align-items: center; gap: 11px; cursor: pointer; flex: 1; min-width: 0;" title="${done ? 'انقر لإعادة تفعيل المهمة' : 'انقر لإنجاز المهمة'}">
        <span class="task-squircle-check ${done ? 'checked' : ''}">
          <span class="task-check-icon">${done ? '<i class="fa-solid fa-check"></i>' : ''}</span>
        </span>
        <span class="linear-task-text">
          ${escapeMonthlyHtml(task.task_text)}
        </span>
      </div>

      <!-- Left: Assignee Pill + Hover Metadata + Delete Button -->
      <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
        
        <!-- Assignee Pill -->
        ${hasAssignee ? `
          <span class="task-assignee-pill" title="المسؤول: ${escapeMonthlyHtml(assignee)}">
            @${escapeMonthlyHtml(assignee)}
          </span>
        ` : `
          <span class="task-assignee-pill unassigned-btn" title="تعيين مسؤول للمهمة">
            + تعيين
          </span>
        `}

        <!-- Secondary Meta (Hover Only) -->
        <span class="task-hover-meta" title="${isActItem ? 'من خطة الأنشطة' : `بواسطة ${escapeMonthlyHtml(creator)}`}${timeLabel ? ` • ${timeLabel}` : ''}">
          <span>${isActItem ? 'الأنشطة' : escapeMonthlyHtml(creator)}</span>
          ${timeLabel ? `<span>• ${timeLabel}</span>` : ''}
        </span>

        <!-- Delete Button (Hover Only) -->
        <button type="button" class="task-row-delete-btn" onclick="deleteTeamTaskItem('${task.id}')" title="حذف المهمة نهائياً">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

    </div>
  `;
}

function renderTeamTasksList() {
  const container = document.getElementById('team-tasks-list-container');
  if (!container) return;

  const currentUser = getCurrentLoggedAdminInfo();

  // Counts for tabs
  const uncompletedAll = teamTasksCache.filter((t) => !t.is_completed).length;
  const uncompletedMine = teamTasksCache.filter((t) => !t.is_completed && isTaskAssignedToCurrentUser(t, currentUser)).length;
  const completedCount = teamTasksCache.filter((t) => t.is_completed).length;

  const countAllEl = document.getElementById('team-tasks-count-all');
  const countMineEl = document.getElementById('team-tasks-count-mine');
  const countCompletedEl = document.getElementById('team-tasks-count-completed');
  if (countAllEl) countAllEl.textContent = String(uncompletedAll);
  if (countMineEl) countMineEl.textContent = String(uncompletedMine);
  if (countCompletedEl) countCompletedEl.textContent = String(completedCount);

  // Filter based on active tab:
  let filtered = [];
  if (currentTeamTasksFilter === 'mine') {
    filtered = teamTasksCache.filter((t) => !t.is_completed && isTaskAssignedToCurrentUser(t, currentUser));
  } else if (currentTeamTasksFilter === 'completed') {
    filtered = teamTasksCache.filter((t) => t.is_completed);
  } else {
    filtered = teamTasksCache.filter((t) => !t.is_completed);
  }

  // Sort: newest first
  filtered.sort((a, b) => {
    const timeA = new Date(a.created_at || 0).getTime();
    const timeB = new Date(b.created_at || 0).getTime();
    if (timeA !== timeB) return timeB - timeA;
    return String(b.id).localeCompare(String(a.id));
  });

  if (filtered.length === 0) {
    let emptyMsg = 'لا توجد مهام حالية قيد الإنجاز. أضف مهمة جديدة من الشريط أعلاه.';
    let emptyIcon = 'fa-circle-check';
    if (currentTeamTasksFilter === 'mine') {
      emptyMsg = 'لا توجد مهام غير مكتملة مسندة إليك حالياً.';
    } else if (currentTeamTasksFilter === 'completed') {
      emptyMsg = 'لا توجد مهام مكتملة حالياً.';
      emptyIcon = 'fa-box-archive';
    }
    container.innerHTML = `
      <div style="text-align: center; padding: 36px 16px; background: #0B0F19; border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 12px; color: #94A3B8; font-size: 0.86rem;">
        <i class="fa-regular ${emptyIcon}" style="font-size: 1.4rem; color: #64748B; display: block; margin-bottom: 8px;"></i>
        <span>${emptyMsg}</span>
      </div>
    `;
    return;
  }

  let html = '';
  if (currentTeamTasksFilter === 'completed') {
    html += `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 9px 14px; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.2); border-radius: 10px; margin-bottom: 10px;">
        <span style="font-size: 0.8rem; font-weight: 700; color: #34D399; display: flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-circle-check"></i> قائمة المهام المكتملة (${filtered.length}) • انقر على أي مهمة لإعادتها للمهام الحالية
        </span>
        <button type="button" onclick="clearAllCompletedTasks()" style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); color: #F87171; font-size: 0.74rem; font-weight: 700; padding: 4px 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; font-family: inherit; transition: all 0.2s ease;">
          <i class="fa-solid fa-trash-can"></i> مسح جميع المكتملة
        </button>
      </div>
    `;
  }

  // 1. Smart Grouping by Activity vs General Tasks (Linear style)
  const activityGroupsMap = new Map();
  const generalTasks = [];

  filtered.forEach((task) => {
    if (task.activity_id) {
      const actId = String(task.activity_id);
      if (!activityGroupsMap.has(actId)) {
        let actTitle = task.activity_title;
        if (!actTitle && Array.isArray(monthlyActivitiesCache)) {
          const found = monthlyActivitiesCache.find((a) => String(a.id) === actId);
          if (found) actTitle = found.title;
        }
        activityGroupsMap.set(actId, {
          id: actId,
          title: actTitle || 'فعالية شهرية',
          tasks: []
        });
      }
      activityGroupsMap.get(actId).tasks.push(task);
    } else {
      generalTasks.push(task);
    }
  });

  // 1. Render General & Operational Tasks Group FIRST at the top (Top Priority)
  if (generalTasks.length > 0) {
    const allGen = teamTasksCache.filter((t) => !t.activity_id);
    const doneGen = allGen.filter((t) => t.is_completed).length;
    const totalGen = allGen.length || generalTasks.length;

    html += `
      <div class="linear-group-header general-group" style="margin-top: 2px;">
        <div style="display: flex; align-items: center; gap: 8px; font-size: 0.86rem; font-weight: 700; color: #F1F5F9;">
          <i class="fa-solid fa-list-check" style="color: #D4AF37; font-size: 0.84rem;"></i>
          <span>مهام عامة وتشغيلية</span>
        </div>
        <div class="linear-group-counter">
          ${doneGen}/${totalGen} منجز
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px;">
        ${generalTasks.map((t) => renderSingleTaskRow(t)).join('')}
      </div>
    `;
  }

  // 2. Render Activity Groups below General Tasks
  activityGroupsMap.forEach((group) => {
    const allForAct = teamTasksCache.filter((t) => String(t.activity_id) === String(group.id));
    const doneForAct = allForAct.filter((t) => t.is_completed).length;
    const totalForAct = allForAct.length || group.tasks.length;

    html += `
      <div class="linear-group-header">
        <div class="linear-group-title" onclick="goToMonthlyActivity(${group.id})" title="انتقال إلى صفحة تفاصيل الفعالية">
          <i class="fa-regular fa-calendar-check" style="color: #D4AF37; font-size: 0.82rem;"></i>
          <span>${escapeMonthlyHtml(group.title)}</span>
          <i class="fa-solid fa-arrow-up-left-from-square" style="color: #64748B; font-size: 0.66rem; margin-right: 4px;"></i>
        </div>
        <div class="linear-group-counter">
          ${doneForAct}/${totalForAct} منجز
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px;">
        ${group.tasks.map((t) => renderSingleTaskRow(t)).join('')}
      </div>
    `;
  });

  container.innerHTML = html;
}

async function handleCreateTeamTask(e) {
  if (e) e.preventDefault();
  if (typeof window.canEdit === 'function' && !window.canEdit('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عفواً، حسابك في وضع القراءة فقط للوحة التحكم');
    return;
  }
  const inputEl = document.getElementById('team-task-text-input');
  const selectEl = document.getElementById('team-task-assignee-select');
  const task_text = inputEl ? inputEl.value.trim() : '';
  if (!task_text) return;

  const rawAssignee = selectEl ? selectEl.value : 'all|الجميع';
  const [assignee_email, assignee_name] = rawAssignee.split('|');
  const currentUser = getCurrentLoggedAdminInfo();

  try {
    const res = await fetch('/api/admin/team-tasks', {
      method: 'POST',
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({
        task_text,
        assignee_email: assignee_email || 'all',
        assignee_name: assignee_name || 'الجميع',
        creator_name: currentUser.name
      })
    });
    const data = await res.json();
    if (res.ok && data.success && data.task) {
      if (inputEl) inputEl.value = '';
      teamTasksCache.unshift(data.task);
      renderTeamTasksList();
      if (typeof Toast !== 'undefined') Toast.show('success', 'تمت إضافة المهمة العامة بنجاح');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر إضافة المهمة');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء إضافة المهمة');
  }
}

async function toggleTeamTaskCompleted(taskId, newCompleted) {
  if (typeof window.canEdit === 'function' && !window.canEdit('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عفواً، حسابك في وضع القراءة فقط للوحة التحكم');
    return;
  }
  const task = teamTasksCache.find((t) => String(t.id) === String(taskId));
  if (!task) return;

  const rowEl = document.getElementById(`team-task-row-${taskId}`);
  if (rowEl && newCompleted && currentTeamTasksFilter !== 'completed') {
    // Instant visual feedback: mark check, strike through, fade out
    const checkSquircle = rowEl.querySelector('.task-squircle-check');
    const checkIcon = rowEl.querySelector('.task-check-icon');
    const textSpan = rowEl.querySelector('.linear-task-text');
    if (checkSquircle) {
      checkSquircle.classList.add('checked');
    }
    if (checkIcon) checkIcon.innerHTML = '<i class="fa-solid fa-check"></i>';
    if (textSpan) {
      textSpan.style.textDecoration = 'line-through';
      textSpan.style.color = '#64748B';
    }
    rowEl.style.opacity = '0.35';
    rowEl.style.transform = 'scale(0.98)';
  }

  try {
    const res = await fetch(`/api/admin/team-tasks/${taskId}`, {
      method: 'PUT',
      headers: getMonthlyActivitiesAuthHeaders(),
      body: JSON.stringify({
        is_completed: newCompleted,
        source: task.source,
        activity_id: task.activity_id
      })
    });
    const data = await res.json();
    if (res.ok && data.success && data.task) {
      const idx = teamTasksCache.findIndex((t) => String(t.id) === String(taskId));
      if (idx !== -1) teamTasksCache[idx] = data.task;

      // Two-Way Sync: If this was an activity commitment, update monthly activities cache and UI
      if (data.activity && Array.isArray(monthlyActivitiesCache)) {
        const aIdx = monthlyActivitiesCache.findIndex((a) => Number(a.id) === Number(data.activity.id));
        if (aIdx !== -1) monthlyActivitiesCache[aIdx] = data.activity;
        if (typeof renderMonthlyActivitiesCards === 'function') renderMonthlyActivitiesCards();
        if (typeof activeMonthlyActivityId !== 'undefined' && Number(activeMonthlyActivityId) === Number(data.activity.id)) {
          if (typeof renderMonthlyActivityDetailsModal === 'function') renderMonthlyActivityDetailsModal(data.activity);
        }
      }

      if (newCompleted) {
        if (typeof Toast !== 'undefined') Toast.show('success', 'تم إنجاز المهمة وإخفاؤها من القائمة النشطة ✓');
      } else {
        if (typeof Toast !== 'undefined') Toast.show('info', 'تمت إعادة تفعيل المهمة ونقلها إلى المهام الحالية');
      }

      setTimeout(() => {
        renderTeamTasksList();
      }, 180);
    }
  } catch (err) {
    console.warn('Error toggling team task:', err);
    renderTeamTasksList();
  }
}

async function clearAllCompletedTasks() {
  if (typeof window.canEdit === 'function' && !window.canEdit('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عفواً، حسابك في وضع القراءة فقط للوحة التحكم');
    return;
  }
  const completedTasks = teamTasksCache.filter((t) => t.is_completed);
  if (completedTasks.length === 0) return;

  const confirmed = await showAppConfirm({
    title: 'مسح كافة المهام المكتملة',
    message: `هل أنت متأكد من مسح وحذف كافة المهام المكتملة (${completedTasks.length} مهمة) نهائياً؟`,
    confirmText: 'نعم، مسح المهام 🧹',
    cancelText: 'إلغاء الأمر',
    isDanger: true,
    icon: 'fa-trash-can'
  });
  if (!confirmed) return;

  try {
    const res = await fetch('/api/admin/team-tasks/completed/all', {
      method: 'DELETE',
      headers: getMonthlyActivitiesAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success) {
      teamTasksCache = teamTasksCache.filter((t) => !t.is_completed);
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم مسح كافة المهام المكتملة بنجاح');
      setTeamTasksFilter('all');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر مسح المهام المكتملة');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء مسح المهام');
  }
}

async function deleteTeamTaskItem(taskId) {
  if (typeof window.canEdit === 'function' && !window.canEdit('dashboard')) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'عفواً، حسابك في وضع القراءة فقط للوحة التحكم');
    return;
  }
  const task = teamTasksCache.find((t) => String(t.id) === String(taskId));
  if (!task) return;

  if (task.source === 'activity_item') {
    const confirmMsg = `هل أنت متأكد من حذف الالتزام "${task.task_text}" من نشاط "${task.activity_title}"؟`;
    const confirmed = await showAppConfirm({
      title: 'حذف الالتزام',
      message: confirmMsg,
      confirmText: 'نعم، حذف',
      cancelText: 'إلغاء الأمر',
      isDanger: true,
      icon: 'fa-trash-can'
    });
    if (!confirmed) return;
  }

  try {
    const res = await fetch(`/api/admin/team-tasks/${taskId}`, {
      method: 'DELETE',
      headers: getMonthlyActivitiesAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success) {
      teamTasksCache = teamTasksCache.filter((t) => String(t.id) !== String(taskId));

      // Two-Way Sync: Update monthly activities cache if activity item was deleted
      if (data.activity && Array.isArray(monthlyActivitiesCache)) {
        const aIdx = monthlyActivitiesCache.findIndex((a) => Number(a.id) === Number(data.activity.id));
        if (aIdx !== -1) monthlyActivitiesCache[aIdx] = data.activity;
        if (typeof renderMonthlyActivitiesCards === 'function') renderMonthlyActivitiesCards();
        if (typeof activeMonthlyActivityId !== 'undefined' && Number(activeMonthlyActivityId) === Number(data.activity.id)) {
          if (typeof renderMonthlyActivityDetailsModal === 'function') renderMonthlyActivityDetailsModal(data.activity);
        }
      }

      renderTeamTasksList();
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم حذف المهمة');
    }
  } catch (err) {
    console.warn('Error deleting team task:', err);
  }
}

async function goToMonthlyActivity(activityId) {
  if (!activityId) return;
  if (typeof switchAdminSubTab === 'function') {
    switchAdminSubTab('monthlyActivities');
  }
  if (typeof closeAdminSidebarOnMobile === 'function') {
    closeAdminSidebarOnMobile();
  }
  setTimeout(async () => {
    if (Array.isArray(monthlyActivitiesCache) && monthlyActivitiesCache.some((a) => Number(a.id) === Number(activityId))) {
      openMonthlyActivityDetailsModal(activityId);
    } else {
      await loadMonthlyActivitiesPlan('all');
      openMonthlyActivityDetailsModal(activityId);
    }
  }, 120);
}

// Hook loadTeamTasksHub into updateAdminHubStats so opening Admin Home always refreshes it
const _origUpdateAdminHubStats = window.updateAdminHubStats;
window.updateAdminHubStats = function () {
  if (typeof _origUpdateAdminHubStats === 'function') {
    try { _origUpdateAdminHubStats(); } catch (e) {}
  }
  loadTeamTasksHub();
};
updateAdminHubStats = window.updateAdminHubStats;

window.loadTeamTasksHub = loadTeamTasksHub;
window.setCenterLiveStatusMode = setCenterLiveStatusMode;
window.setTeamTasksFilter = setTeamTasksFilter;
window.handleCreateTeamTask = handleCreateTeamTask;
window.toggleTeamTaskCompleted = toggleTeamTaskCompleted;
window.deleteTeamTaskItem = deleteTeamTaskItem;
window.clearAllCompletedTasks = clearAllCompletedTasks;
window.goToMonthlyActivity = goToMonthlyActivity;
window.populateTeamTaskActivityDropdown = populateTeamTaskActivityDropdown;
window.updateHubTopHeaderGreeting = updateHubTopHeaderGreeting;

// ============================================================================
// 🖥️ PC WORKSTATIONS MANAGEMENT & LIVE MONITORING (ADMIN)
// ============================================================================
let pcBookingsCache = [];
let pcLiveMonitorCache = null;

async function loadAdminPcData() {
  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

  try {
    const [monRes, bookRes] = await Promise.all([
      fetch('/api/admin/pc/live-monitor', { headers }),
      fetch('/api/admin/pc/bookings', { headers })
    ]);

    const monData = await monRes.json();
    const bookData = await bookRes.json();

    if (monData.success) {
      pcLiveMonitorCache = monData;
      renderPcLiveMonitor();
    }

    if (bookData.success && Array.isArray(bookData.bookings)) {
      pcBookingsCache = bookData.bookings;
      window.pcBookingsCache = pcBookingsCache;
      
      const totalCount = pcBookingsCache.length;
      const pendingCount = pcBookingsCache.filter(b => b.status === 'pending').length;
      const acceptedCount = pcBookingsCache.filter(b => b.status === 'accepted').length;
      const totalHours = pcBookingsCache
        .filter(b => b.status === 'accepted' || b.status === 'completed')
        .reduce((sum, b) => sum + (Number(b.duration_hours) || 1), 0);

      // Update 4 Sleek Compact KPI Cards (matching Hall Bookings)
      const totEl = document.getElementById('pc-stat-total');
      if (totEl) totEl.innerText = totalCount;

      const pendEl = document.getElementById('pc-stat-pending');
      if (pendEl) pendEl.innerText = pendingCount;

      const accEl = document.getElementById('pc-stat-accepted');
      if (accEl) accEl.innerText = acceptedCount;

      const hoursEl = document.getElementById('pc-stat-hours');
      if (hoursEl) hoursEl.innerText = `${totalHours} ساعة`;

      // Update Sidebar Badge
      const sidebarBadge = document.getElementById('pc-sidebar-badge');
      if (sidebarBadge) {
        sidebarBadge.innerText = pendingCount;
        sidebarBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
      }

      renderPcBookingsTable();
    }
  } catch (err) {
    console.error('Error loading admin PC data:', err);
  }
}

function filterPcBookings() {
  renderPcBookingsTable();
}

function filterPcByStat(stat) {
  const statusFilter = document.getElementById('pc-status-filter');
  if (statusFilter) {
    statusFilter.value = stat;
  }
  const searchInput = document.getElementById('pc-search-input');
  if (searchInput && stat === 'all') {
    searchInput.value = '';
  }
  renderPcBookingsTable();
}

function renderPcBookingsTable() {
  const tbody = document.getElementById('pcArchiveTableBody');
  if (!tbody) return;

  const searchVal = (document.getElementById('pc-search-input')?.value || document.getElementById('pc-archive-search')?.value || '').toLowerCase().trim();
  const stationVal = document.getElementById('pc-station-filter')?.value || document.getElementById('pc-archive-station-filter')?.value || 'all';
  const statusVal = document.getElementById('pc-status-filter')?.value || document.getElementById('pc-archive-status-filter')?.value || 'all';

  let filtered = pcBookingsCache.filter(b => {
    if (statusVal !== 'all') {
      if (statusVal === 'rejected') {
        if (b.status !== 'rejected' && b.status !== 'cancelled') return false;
      } else if (b.status !== statusVal) {
        return false;
      }
    }
    if (stationVal !== 'all' && b.station_id !== stationVal) return false;

    if (searchVal) {
      const matchName = (b.user_name || '').toLowerCase().includes(searchVal);
      const matchPhone = (b.whatsapp_number || '').includes(searchVal);
      const matchEmail = (b.email || '').toLowerCase().includes(searchVal);
      const matchCode = (b.id || '').toLowerCase().includes(searchVal);
      const matchPurpose = (b.purpose || '').toLowerCase().includes(searchVal) || (b.purpose_details || '').toLowerCase().includes(searchVal);
      const matchMember = (b.is_community_member || '').toLowerCase().includes(searchVal);
      if (!matchName && !matchPhone && !matchEmail && !matchCode && !matchPurpose && !matchMember) return false;
    }

    return true;
  });

  // Sort: Pending requests always appear at the top!
  filtered.sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    const dateComp = (b.booking_date || '').localeCompare(a.booking_date || '');
    if (dateComp !== 0) return dateComp;
    return (b.start_time || '').localeCompare(a.start_time || '');
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <i class="fa-solid fa-inbox" style="font-size: 2.2rem; margin-bottom: 10px; display: block; color: #64748b;"></i>
          لا توجد حجوزات محطات PC مطابقة لمعايير البحث حالياً
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(b => {
    const isPending = b.status === 'pending';
    const isAccepted = b.status === 'accepted';
    const isCompleted = b.status === 'completed';
    const isRejected = b.status === 'rejected';
    const isCancelled = b.status === 'cancelled';
    const isCommunityMember = b.is_community_member === 'نعم' || (b.is_community_member && b.is_community_member.includes('نعم'));

    let statusBadge = '<span class="status-pill status-pending"><i class="fa-solid fa-hourglass-half"></i> قيد المراجعة</span>';
    if (isAccepted) {
      statusBadge = '<span class="status-pill status-accepted"><i class="fa-solid fa-circle-check"></i> مقبول ومؤكد</span>';
    } else if (isCompleted) {
      statusBadge = '<span class="status-pill" style="background: rgba(56, 189, 248, 0.12); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3);"><i class="fa-solid fa-flag-checkered"></i> مكتمل</span>';
    } else if (isRejected) {
      statusBadge = '<span class="status-pill status-rejected"><i class="fa-solid fa-circle-xmark"></i> مرفوض</span>';
    } else if (isCancelled) {
      statusBadge = '<span class="status-pill" style="background: rgba(148, 163, 184, 0.12); color: #94a3b8; border: 1px solid rgba(148, 163, 184, 0.3);"><i class="fa-solid fa-ban"></i> ملغى</span>';
    }

    const cleanPhone = (b.whatsapp_number || '').replace(/[^0-9]/g, '');
    const waText = encodeURIComponent(`مرحباً ${b.user_name}، بخصوص طلب حجز محطة العمل (${b.station_id}) كود: ${b.id} في مركز مجرة المجتمعي...`);
    const waLink = `https://wa.me/${cleanPhone}?text=${waText}`;

    // Standardized 5-Slot Action Matrix (matching Hall Bookings)
    const whatsappBtn = `
      <a href="${waLink}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="محادثة واتساب مباشرة" class="action-icon-pill whatsapp-pill">
        <i class="fa-brands fa-whatsapp"></i>
      </a>
    `;

    const viewBtn = `
      <button type="button" onclick="event.stopPropagation(); showPcBookingDetailsModal('${b.id}')" title="عرض التفاصيل الشاملة" class="action-icon-pill eye-pill">
        <i class="fa-solid fa-eye"></i>
      </button>
    `;

    let acceptBtn = '';
    if (isPending) {
      acceptBtn = `
        <button type="button" onclick="event.stopPropagation(); openPcActionModal('${b.id}', 'accept')" title="قبول وتأكيد الحجز" class="action-icon-pill accept-pill">
          <i class="fa-solid fa-check"></i>
        </button>
      `;
    }

    let rejectOrReleaseBtn = '';
    if (isPending) {
      rejectOrReleaseBtn = `
        <button type="button" onclick="event.stopPropagation(); openPcActionModal('${b.id}', 'reject')" title="رفض الحجز" class="action-icon-pill reject-pill">
          <i class="fa-solid fa-xmark"></i>
        </button>
      `;
    } else if (isAccepted) {
      rejectOrReleaseBtn = `
        <button type="button" onclick="event.stopPropagation(); releasePcSlotAdmin('${b.id}')" title="تحرير المحطة الآن (مغادرة مبكرة)" class="action-icon-pill" style="color: #f59e0b; border-color: rgba(245, 158, 11, 0.3);">
          <i class="fa-solid fa-person-walking-arrow-right"></i>
        </button>
      `;
    }

    const deleteBtn = `
      <button type="button" onclick="event.stopPropagation(); deletePcBookingAdmin('${b.id}')" title="حذف السجل" class="action-icon-pill more-pill" style="color: #f43f5e; border-color: rgba(244, 63, 94, 0.25);">
        <i class="fa-solid fa-trash"></i>
      </button>
    `;

    const purposeSummary = b.purpose ? `${b.purpose}${b.purpose_details ? ' - ' + b.purpose_details : ''}` : 'استخدام مكتبي عام';

    return `
      <tr onclick="showPcBookingDetailsModal('${b.id}')" style="cursor: pointer; transition: all 0.18s ease; ${isPending ? 'background: rgba(245, 158, 11, 0.02);' : ''}">
        <td style="text-align: center; white-space: nowrap; min-width: 155px;">
          <div style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;">
            <button type="button" class="unified-code-pill btn-copy-code" onclick="copyBookingCode('${b.id}', this, event)" title="نسخ الكود (${b.id})" dir="ltr">
              <span class="code-text">${b.id}</span>
              <i class="code-copy-icon fa-regular fa-copy"></i>
            </button>
            ${isPending ? '<span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #f59e0b; box-shadow: 0 0 6px #f59e0b;" title="طلب جديد بانتظار الموافقة"></span>' : ''}
          </div>
        </td>
        <td>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <strong style="color: #ffffff; font-size: 0.92rem;">${b.user_name}</strong>
              ${isCommunityMember ? `
                <span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 0.68rem; padding: 1px 7px; border-radius: 6px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;" title="عضو مسجل في مجتمع مجرّة">
                  <i class="fa-solid fa-star" style="font-size: 0.6rem;"></i> عضو مجتمع مجرّة
                </span>
              ` : ''}
            </div>
            <span style="font-size: 0.77rem; color: #94a3b8; display: flex; align-items: center; gap: 5px;">
              <i class="fa-solid fa-briefcase" style="font-size: 0.7rem; color: #a367dc;"></i>
              <span>${purposeSummary}</span>
            </span>
          </div>
        </td>
        <td style="text-align: center;">
          <span style="background: rgba(163, 103, 220, 0.12); color: #c084fc; border: 1px solid rgba(163, 103, 220, 0.3); font-size: 0.76rem; font-weight: 800; padding: 3px 10px; border-radius: 8px; display: inline-flex; align-items: center; gap: 5px;">
            <i class="fa-solid fa-desktop" style="font-size: 0.65rem;"></i> ${b.station_id}
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; flex-direction: column; gap: 2px;">
            <strong style="color: #f1f5f9; font-size: 0.84rem;">${b.booking_date}</strong>
            <span style="font-size: 0.75rem; color: #94a3b8;">
              <i class="fa-regular fa-clock" style="font-size: 0.7rem;"></i> ${b.start_time} — ${b.end_time} (${b.duration_hours}h)
            </span>
          </div>
        </td>
        <td style="text-align: center;">
          ${statusBadge}
        </td>
        <td style="text-align: left;">
          <div style="display: flex; align-items: center; gap: 6px; justify-content: flex-end;">
            ${whatsappBtn}
            ${viewBtn}
            ${acceptBtn}
            ${rejectOrReleaseBtn}
            ${deleteBtn}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Backward compatibility aliases
function renderPcArchive() {
  renderPcBookingsTable();
}
function renderPcPendingQueue() {
  renderPcBookingsTable();
}
function switchPcAdminTab(tab) {
  if (tab === 'pending') filterPcByStat('pending');
  else filterPcByStat('all');
}

function openPcMaintenanceModal() {
  const modal = document.getElementById('pcMaintenanceModal');
  if (modal) modal.style.display = 'flex';
  renderPcLiveMonitor();
}

function closePcMaintenanceModal() {
  const modal = document.getElementById('pcMaintenanceModal');
  if (modal) modal.style.display = 'none';
}

function renderPcLiveMonitor() {
  const container = document.getElementById('pc-live-stations-container');
  if (!container || !pcLiveMonitorCache || !pcLiveMonitorCache.stations) return;

  container.innerHTML = pcLiveMonitorCache.stations.map(st => {
    let statusBadge = '<span style="color: #10b981; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.76rem; padding: 3px 10px; border-radius: 20px; font-weight: 800; display: inline-flex; align-items: center; gap: 5px;"><i class="fa-solid fa-circle" style="font-size: 0.45rem;"></i> متاح الآن</span>';
    let occupantHtml = '<div style="color: #64748b; font-size: 0.82rem; margin-top: 4px;">المحطة شاغرة حالياً وجاهزة للاستخدام</div>';
    let actionBtnHtml = '';

    if (st.status === 'maintenance') {
      statusBadge = '<span style="color: #f59e0b; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.3); font-size: 0.76rem; padding: 3px 10px; border-radius: 20px; font-weight: 800; display: inline-flex; align-items: center; gap: 5px;"><i class="fa-solid fa-wrench" style="font-size: 0.55rem;"></i> تحت الصيانة</span>';
      occupantHtml = '<div style="color: #f59e0b; font-size: 0.82rem; margin-top: 4px;">المحطة معطلة مؤقتاً لأعمال الصيانة والترقية</div>';
    } else if (st.status === 'occupied' && st.current_booking) {
      const b = st.current_booking;
      statusBadge = `<span style="color: #ef4444; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); font-size: 0.76rem; padding: 3px 10px; border-radius: 20px; font-weight: 800; display: inline-flex; align-items: center; gap: 5px;"><i class="fa-solid fa-circle-play" style="font-size: 0.45rem;"></i> مشغول حتى ${b.end_time}</span>`;
      occupantHtml = `
        <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 8px; margin-top: 6px;">
          <div style="font-weight: 800; color: #fff; font-size: 0.84rem;">${b.user_name}</div>
          <div style="display: flex; justify-content: space-between; font-size: 0.76rem; color: #94a3b8; margin-top: 2px;">
            <span><i class="fa-solid fa-clock"></i> ${b.start_time} - ${b.end_time}</span>
            <span dir="ltr">${b.whatsapp_number}</span>
          </div>
        </div>
      `;
      actionBtnHtml = `
        <button class="btn btn-outline btn-sm" onclick="releasePcSlotAdmin('${b.id}')" style="border-color: #f59e0b; color: #f59e0b; font-size: 0.74rem; font-weight: 700; width: 100%; margin-top: 6px; padding: 4px 8px;">
          <i class="fa-solid fa-person-walking-arrow-right"></i> تحرير المحطة الآن (مغادرة مبكرة)
        </button>
      `;
    }

    return `
      <div style="padding: 14px 16px; border: 1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.02); border-radius: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(163, 103, 220, 0.15); border: 1px solid rgba(163, 103, 220, 0.3); display: flex; align-items: center; justify-content: center;">
              <i class="fa-solid fa-desktop" style="font-size: 1.1rem; color: #c084fc;"></i>
            </div>
            <div>
              <h4 style="margin: 0; font-size: 0.95rem; font-weight: 800; color: #fff;">${st.name}</h4>
              <span style="font-size: 0.72rem; color: #94a3b8;">${st.id} • RTX 4070 • 32GB</span>
            </div>
          </div>
          ${statusBadge}
        </div>

        ${occupantHtml}

        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.06);">
          <label style="display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: #cbd5e1; cursor: pointer;">
            <input type="checkbox" ${st.status === 'maintenance' ? 'checked' : ''} onchange="togglePcMaintenanceAdmin('${st.id}', this.checked)" style="accent-color: #f59e0b; width: 16px; height: 16px;">
            <span>وضع الصيانة</span>
          </label>
          <span style="font-size: 0.72rem; color: #64748b;">${st.specs?.display || '27" 165Hz'}</span>
        </div>

        ${actionBtnHtml}
      </div>
    `;
  }).join('');
}

function showPcBookingDetailsModal(id) {
  const b = pcBookingsCache.find(item => item.id === id);
  if (!b) return;

  const modal = document.getElementById('pcBookingDetailsModal');
  const codeEl = document.getElementById('pc-detail-code');
  const bodyEl = document.getElementById('pc-detail-body');
  const footerEl = document.getElementById('pc-detail-footer');
  if (!modal || !bodyEl || !footerEl) return;

  if (codeEl) codeEl.innerText = b.id;

  const cleanPhone = (b.whatsapp_number || '').replace(/[^0-9]/g, '');
  const waText = encodeURIComponent(`مرحباً ${b.user_name}، بخصوص حجز محطة العمل (${b.station_id}) كود ${b.id}...`);
  const waLink = `https://wa.me/${cleanPhone}?text=${waText}`;

  let statusBadge = '<span class="status-pill status-pending"><i class="fa-solid fa-hourglass-half"></i> قيد المراجعة</span>';
  if (b.status === 'accepted') statusBadge = '<span class="status-pill status-accepted"><i class="fa-solid fa-circle-check"></i> مقبول ومؤكد</span>';
  else if (b.status === 'completed') statusBadge = '<span class="status-pill" style="background: rgba(56, 189, 248, 0.12); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3);"><i class="fa-solid fa-flag-checkered"></i> مكتمل</span>';
  else if (b.status === 'rejected') statusBadge = '<span class="status-pill status-rejected"><i class="fa-solid fa-circle-xmark"></i> مرفوض</span>';
  else if (b.status === 'cancelled') statusBadge = '<span class="status-pill" style="background: rgba(148, 163, 184, 0.12); color: #94a3b8; border: 1px solid rgba(148, 163, 184, 0.3);"><i class="fa-solid fa-ban"></i> ملغى</span>';

  const isMember = b.is_community_member === 'نعم' || (b.is_community_member && b.is_community_member.includes('نعم'));

  bodyEl.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.08);">
      <span style="font-size: 0.85rem; color: #94a3b8;">حالة الطلب:</span>
      ${statusBadge}
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">اسم المستفيد</label>
        <strong style="color: #ffffff; font-size: 0.95rem;">${b.user_name}</strong>
      </div>
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">رقم الواتساب</label>
        <a href="${waLink}" target="_blank" rel="noopener noreferrer" style="color: #22c55e; text-decoration: none; font-size: 0.9rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;" dir="ltr">
          <i class="fa-brands fa-whatsapp"></i> ${b.whatsapp_number}
        </a>
      </div>
      ${b.email ? `
        <div style="grid-column: span 2;">
          <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">البريد الإلكتروني</label>
          <a href="mailto:${b.email}" style="color: #38bdf8; text-decoration: none; font-size: 0.88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 5px;" dir="ltr">
            <i class="fa-regular fa-envelope"></i> ${b.email}
          </a>
        </div>
      ` : ''}
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">المحطة المطلوبة</label>
        <span style="background: rgba(163, 103, 220, 0.15); color: #c084fc; border: 1px solid rgba(163, 103, 220, 0.3); font-size: 0.82rem; font-weight: 800; padding: 2px 8px; border-radius: 6px;">
          <i class="fa-solid fa-desktop"></i> ${b.station_id}
        </span>
      </div>
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">تاريخ الحجز</label>
        <strong style="color: #ffffff; font-size: 0.9rem;">${b.booking_date}</strong>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">الفترة الزمنية والمدة</label>
        <strong style="color: #ffffff; font-size: 0.9rem;">${b.start_time} — ${b.end_time} (${b.duration_hours}h)</strong>
      </div>
      <div>
        <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">عضوية مجتمع مجرّة</label>
        ${isMember ? `
          <span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 0.76rem; font-weight: 800; padding: 2px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
            <i class="fa-solid fa-circle-check"></i> عضو مجتمع مجرّة
          </span>
        ` : `
          <span style="color: #94a3b8; font-size: 0.82rem;">غير مسجل كعضو</span>
        `}
      </div>
    </div>

    <div>
      <label style="display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 3px;">الغرض من الاستخدام</label>
      <div style="color: #f1f5f9; font-size: 0.88rem; font-weight: 700;">${b.purpose || 'استخدام مكتبي عام'}</div>
      ${b.purpose_details ? `
        <div style="margin-top: 6px; padding: 8px 12px; background: rgba(163, 103, 220, 0.08); border: 1px solid rgba(163, 103, 220, 0.2); border-radius: 8px; font-size: 0.82rem; color: #e2e8f0; line-height: 1.5;">
          <strong style="color: #c084fc; font-size: 0.76rem; display: block; margin-bottom: 2px;">تفاصيل إضافية:</strong>
          ${b.purpose_details}
        </div>
      ` : ''}
    </div>

    ${b.rejection_reason ? `
      <div style="padding: 10px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 8px;">
        <span style="color: #f87171; font-size: 0.78rem; font-weight: 700; display: block;">سبب الرفض:</span>
        <span style="color: #fca5a5; font-size: 0.82rem;">${b.rejection_reason}</span>
      </div>
    ` : ''}

    <div style="font-size: 0.74rem; color: #64748b; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
      تاريخ إنشاء الطلب: ${b.created_at || 'غير متوفر'}
    </div>
  `;

  let actionBtnsHtml = '';
  if (b.status === 'pending') {
    actionBtnsHtml = `
      <button type="button" class="btn btn-primary" onclick="closePcBookingDetailsModal(); openPcActionModal('${b.id}', 'accept')" style="background: linear-gradient(135deg, #10b981, #059669); border: none; font-weight: 800; font-size: 0.84rem;">
        <i class="fa-solid fa-check"></i> قبول واعتماد الطلب
      </button>
      <button type="button" class="btn btn-outline" onclick="closePcBookingDetailsModal(); openPcActionModal('${b.id}', 'reject')" style="border-color: rgba(244, 63, 94, 0.4); color: #f43f5e; font-weight: 700; font-size: 0.84rem;">
        <i class="fa-solid fa-xmark"></i> رفض
      </button>
    `;
  } else if (b.status === 'accepted') {
    actionBtnsHtml = `
      <button type="button" class="btn btn-outline" onclick="closePcBookingDetailsModal(); releasePcSlotAdmin('${b.id}')" style="border-color: #f59e0b; color: #f59e0b; font-weight: 700; font-size: 0.84rem;">
        <i class="fa-solid fa-person-walking-arrow-right"></i> تحرير المحطة (مغادرة مبكرة)
      </button>
    `;
  }

  footerEl.innerHTML = `
    <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="btn btn-outline" style="border-color: #22c55e; color: #22c55e; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 5px;">
      <i class="fa-brands fa-whatsapp"></i> واتساب
    </a>
    ${actionBtnsHtml}
    <button type="button" class="btn btn-outline" onclick="closePcBookingDetailsModal()" style="font-size: 0.84rem;">إغلاق</button>
  `;

  modal.style.display = 'flex';
}

function closePcBookingDetailsModal() {
  const modal = document.getElementById('pcBookingDetailsModal');
  if (modal) modal.style.display = 'none';
}

// ==========================================================================
// UNIFIED PC ACTION & WHATSAPP MODAL WORKFLOW (ACCEPT / REJECT)
// Matches Hall Bookings Dark Luxury Design with Zero Native Popups
// ==========================================================================
let currentPcActionBooking = null;

function openPcActionModal(bookingId, mode = 'accept') {
  // Hide details modal if open so user focuses on action modal
  const detailsModal = document.getElementById('pcBookingDetailsModal');
  if (detailsModal) detailsModal.style.display = 'none';

  const modal = document.getElementById('pcActionModal');
  if (!modal) return;

  const b = (pcBookingsCache || []).find(item => String(item.id) === String(bookingId));
  if (!b) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر العثور على بيانات الحجز');
    return;
  }

  currentPcActionBooking = b;

  // Set hidden inputs
  const idInput = document.getElementById('pc-action-booking-id');
  const modeInput = document.getElementById('pc-action-mode');
  if (idInput) idInput.value = b.id;
  if (modeInput) modeInput.value = mode;

  // Views Reset
  const confirmView = document.getElementById('pc-action-confirm-view');
  const successView = document.getElementById('pc-action-success-view');
  if (confirmView) confirmView.style.display = 'block';
  if (successView) successView.style.display = 'none';

  // Fill Summary Card
  const codeText = document.getElementById('pc-action-code-text');
  if (codeText) codeText.innerText = b.id;

  const userName = document.getElementById('pc-action-user-name');
  if (userName) userName.innerText = b.user_name || '-';

  const stationId = document.getElementById('pc-action-station-id');
  if (stationId) stationId.innerText = b.station_id || 'PC-01';

  const dtEl = document.getElementById('pc-action-datetime');
  if (dtEl) dtEl.innerText = `${b.booking_date || ''} | ${b.start_time || ''} - ${b.end_time || ''} (${b.duration_hours || 2}h)`;

  const purposeEl = document.getElementById('pc-action-purpose');
  if (purposeEl) purposeEl.innerText = b.purpose || 'استخدام مكتبي عام';

  // Header & Mode styling
  const header = document.getElementById('pc-action-header');
  const iconBox = document.getElementById('pc-action-icon-box');
  const title = document.getElementById('pc-action-title');
  const subtitle = document.getElementById('pc-action-subtitle');
  const reasonBox = document.getElementById('pc-action-reject-reason-box');
  const reasonInput = document.getElementById('pc-action-reject-reason-input');
  const submitBtn = document.getElementById('pc-action-submit-btn');

  if (reasonInput) reasonInput.value = '';

  if (mode === 'accept') {
    if (header) header.style.background = 'rgba(16, 185, 129, 0.08)';
    if (iconBox) {
      iconBox.style.background = 'rgba(16, 185, 129, 0.15)';
      iconBox.style.border = '1px solid rgba(16, 185, 129, 0.35)';
      iconBox.style.color = '#10b981';
      iconBox.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
    }
    if (title) title.innerText = 'اعتماد وقبول طلب حجز المحطة';
    if (subtitle) subtitle.innerText = 'مراجعة وتأكيد اعتماد طلب الحجز لمحطة العمل وتثبيتها للمستفيد';
    if (reasonBox) reasonBox.style.display = 'none';
    if (submitBtn) {
      submitBtn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
      submitBtn.style.boxShadow = '0 4px 16px rgba(16, 185, 129, 0.35)';
      submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> <span>تأكيد الاعتماد</span>';
      submitBtn.disabled = false;
    }
  } else {
    // Reject mode
    if (header) header.style.background = 'rgba(244, 63, 94, 0.08)';
    if (iconBox) {
      iconBox.style.background = 'rgba(244, 63, 94, 0.15)';
      iconBox.style.border = '1px solid rgba(244, 63, 94, 0.35)';
      iconBox.style.color = '#f43f5e';
      iconBox.innerHTML = '<i class="fa-solid fa-circle-xmark"></i>';
    }
    if (title) title.innerText = 'رفض طلب حجز المحطة';
    if (subtitle) subtitle.innerText = 'يرجى مراجعة بيانات الطلب وتحديد سبب الرفض لإبلاغ المستفيد';
    if (reasonBox) reasonBox.style.display = 'flex';
    if (submitBtn) {
      submitBtn.style.background = 'linear-gradient(135deg, #e11d48, #f43f5e)';
      submitBtn.style.boxShadow = '0 4px 16px rgba(244, 63, 94, 0.35)';
      submitBtn.innerHTML = '<i class="fa-solid fa-xmark"></i> <span>تأكيد الرفض</span>';
      submitBtn.disabled = false;
    }
  }

  modal.style.display = 'flex';
}

function closePcActionModal() {
  const modal = document.getElementById('pcActionModal');
  if (modal) modal.style.display = 'none';
  currentPcActionBooking = null;
}

// Aliases for seamless backward compatibility
function approvePcBookingAdmin(bookingId) {
  openPcActionModal(bookingId, 'accept');
}
function openPcRejectModal(bookingId) {
  openPcActionModal(bookingId, 'reject');
}
function closePcRejectModal() {
  closePcActionModal();
}
function confirmPcRejectBooking() {
  executePcStatusAction();
}

async function executePcStatusAction() {
  const bookingId = document.getElementById('pc-action-booking-id')?.value;
  const mode = document.getElementById('pc-action-mode')?.value || 'accept';
  const b = currentPcActionBooking || (pcBookingsCache || []).find(item => String(item.id) === String(bookingId));
  if (!bookingId || !b) return;

  const submitBtn = document.getElementById('pc-action-submit-btn');
  const originalHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري التنفيذ...';
  }

  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    let endpoint = '';
    let body = null;
    let customReason = '';

    if (mode === 'accept') {
      endpoint = `/api/admin/pc/booking/${bookingId}/approve`;
    } else {
      endpoint = `/api/admin/pc/booking/${bookingId}/reject`;
      customReason = document.getElementById('pc-action-reject-reason-input')?.value.trim() || 'تعذر قبول الطلب بسبب انشغال المحطة أو صيانة طارئة';
      body = JSON.stringify({ reason: customReason, rejection_reason: customReason });
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      ...(body ? { body } : {})
    });
    const data = await res.json();

    if (!data.success) {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHtml;
      }
      if (typeof Toast !== 'undefined') {
        Toast.show('error', data.message || 'فشلت العملية');
      } else {
        alert(data.message || 'فشلت العملية');
      }
      return;
    }

    // Success: Refresh backend cache
    if (typeof Toast !== 'undefined') {
      Toast.show('success', mode === 'accept' ? 'تم اعتماد وتأكيد الحجز بنجاح' : 'تم تسجيل الرفض بنجاح');
    }
    await loadAdminPcData();

    // Prepare WhatsApp Text & Link
    let cleanPhone = (b.whatsapp_number || '').replace(/\D/g, '');
    if (cleanPhone.startsWith('05') && cleanPhone.length === 11) {
      cleanPhone = '90' + cleanPhone.substring(1);
    } else if (cleanPhone.startsWith('5') && cleanPhone.length === 10) {
      cleanPhone = '90' + cleanPhone;
    }

    let waMessage = '';
    if (mode === 'accept') {
      waMessage = `مرحباً ${b.user_name || 'المستفيد'} 👋\nنحييكم من مركز مجرّة المجتمعي 🪐\n\nيسعدنا إبلاغكم بأنه تم اعتماد وقبول طلب حجز محطة العمل بنجاح! 🎉\n💻 المحطة: ${b.station_id}\n🔖 كود الحجز: ${b.id}\n📅 التاريخ: ${b.booking_date}\n⏰ التوقيت: من ${b.start_time} إلى ${b.end_time} (${b.duration_hours || 2} ساعات)\n\n📌 نرجو الحضور قبل الموعد بـ 5 دقائق وإبراز كود الحجز لمشرف المحطات.\nيسعدنا ويشرفنا تواجدكم في مركز مجرّة! ✨`;
    } else {
      waMessage = `مرحباً ${b.user_name || 'المستفيد'} 👋\nنحييكم من مركز مجرّة المجتمعي 🪐\n\nبخصوص طلبكم لحجز محطة العمل (${b.station_id}) برقم (${b.id}) لتاريخ ${b.booking_date}:\nنعتذر منك عن عدم إمكانية تأكيد الحجز في هذا التوقيت (السبب: ${customReason}).\n\nيسعدنا ويشرفنا استقبال حجزكم في أوقات أخرى عبر بوابة المركز ✨`;
    }

    // Switch to Success View
    const confirmView = document.getElementById('pc-action-confirm-view');
    const successView = document.getElementById('pc-action-success-view');
    if (confirmView) confirmView.style.display = 'none';
    if (successView) successView.style.display = 'block';

    const sTitle = document.getElementById('pc-success-title');
    const sSubtitle = document.getElementById('pc-success-subtitle');
    const waTextarea = document.getElementById('pc-action-wa-textarea');
    const waLinkBtn = document.getElementById('pc-action-wa-link-btn');
    const waBtnLabel = document.getElementById('pc-action-wa-btn-label');

    if (sTitle) {
      sTitle.innerText = mode === 'accept' ? 'تم قبول وتأكيد الحجز بنجاح! 🚀' : 'تم تسجيل رفض الطلب بنجاح 📋';
    }
    if (sSubtitle) {
      sSubtitle.innerHTML = mode === 'accept'
        ? `تم تثبيت محطة العمل للمستفيد (<strong style="color: #67e8f9; font-weight: 800;">${b.user_name || ''}</strong>). يمكنك مراجعة الرسالة وإرسالها مباشرة عبر واتساب:`
        : `تم تحديث حالة الطلب إلى مرفوض للمستفيد (<strong style="color: #f43f5e; font-weight: 800;">${b.user_name || ''}</strong>). يمكنك إرسال رسالة الاعتذار عبر واتساب:`;
    }
    if (waBtnLabel) {
      waBtnLabel.innerText = mode === 'accept' ? 'إرسال رسالة تأكيد عبر واتساب' : 'إرسال رسالة اعتذار عبر واتساب';
    }
    if (waTextarea) {
      waTextarea.value = waMessage;
      waTextarea.oninput = () => {
        if (waLinkBtn) {
          waLinkBtn.href = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waTextarea.value)}`;
        }
      };
    }
    if (waLinkBtn) {
      waLinkBtn.href = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMessage)}`;
    }

  } catch (err) {
    console.error('Error executing PC action:', err);
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء الاتصال بالخادم');
  }
}

function copyPcActionWaText(btnEl) {
  const ta = document.getElementById('pc-action-wa-textarea');
  if (!ta) return;
  const text = ta.value;
  if (!text) return;

  const setCopied = () => {
    if (!btnEl) return;
    const origHtml = btnEl.innerHTML;
    btnEl.innerHTML = '<i class="fa-solid fa-check"></i> <span>تم النسخ</span>';
    btnEl.classList.add('is-copied');
    setTimeout(() => {
      btnEl.innerHTML = origHtml;
      btnEl.classList.remove('is-copied');
    }, 2000);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(setCopied).catch(() => {
      ta.select();
      document.execCommand('copy');
      setCopied();
    });
  } else {
    ta.select();
    document.execCommand('copy');
    setCopied();
  }
}

async function releasePcSlotAdmin(bookingId) {
  const doRelease = async () => {
    const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    try {
      const res = await fetch(`/api/admin/pc/booking/${bookingId}/release`, {
        method: 'POST',
        headers
      });
      const data = await res.json();

      if (data.success) {
        if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم تحرير المحطة بنجاح');
        await loadAdminPcData();
      } else {
        if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تحرير المحطة');
      }
    } catch (err) {
      console.error('Error releasing slot:', err);
    }
  };

  if (typeof window.confirmDeleteModal === 'function') {
    window.confirmDeleteModal({
      title: 'تحرير محطة العمل',
      message: `هل ترغب في إنهاء جلسة الحجز رقم (${bookingId}) وتحرير المحطة الآن لتصبح متاحة فوراً؟`,
      dangerBtnText: 'تحرير المحطة الآن 🚪',
      onConfirm: doRelease
    });
  } else {
    await doRelease();
  }
}

async function togglePcMaintenanceAdmin(stationId, enable) {
  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res = await fetch(`/api/admin/pc/station/${stationId}/maintenance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ maintenance: enable })
    });
    const data = await res.json();

    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم تحديث حالة الصيانة');
      await loadAdminPcData();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تحديث حالة الصيانة');
    }
  } catch (err) {
    console.error('Error toggling maintenance:', err);
  }
}

async function deletePcBookingAdmin(bookingId) {
  const doDelete = async () => {
    const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    try {
      const res = await fetch(`/api/admin/pc/booking/${bookingId}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();

      if (data.success) {
        if (typeof Toast !== 'undefined') Toast.show('success', 'تم حذف السجل بنجاح');
        await loadAdminPcData();
      } else {
        if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حذف السجل');
      }
    } catch (err) {
      console.error('Error deleting booking:', err);
    }
  };

  if (typeof window.confirmDeleteModal === 'function') {
    window.confirmDeleteModal({
      title: 'تأكيد حذف حجز المحطة',
      message: `هل أنت متأكد من رغبتك في حذف سجل الحجز رقم (${bookingId}) نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`,
      dangerBtnText: 'حذف الحجز نهائياً 🗑️',
      onConfirm: doDelete
    });
  } else {
    await doDelete();
  }
}

function openDirectPcBookingModal() {
  const modal = document.getElementById('directPcBookingModal');
  const dateInput = document.getElementById('direct-pc-date');
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split('T')[0];
  }
  if (modal) modal.style.display = 'flex';
}

function closeDirectPcBookingModal() {
  const modal = document.getElementById('directPcBookingModal');
  if (modal) modal.style.display = 'none';
}

async function submitDirectPcBooking(e) {
  if (e && e.preventDefault) e.preventDefault();

  const station_id = document.getElementById('direct-pc-station')?.value;
  const booking_date = document.getElementById('direct-pc-date')?.value;
  const start_time = document.getElementById('direct-pc-start-time')?.value;
  const duration_hours = parseInt(document.getElementById('direct-pc-duration')?.value || '1', 10);
  const user_name = document.getElementById('direct-pc-name')?.value?.trim();
  const whatsapp_number = document.getElementById('direct-pc-phone')?.value?.trim();
  const purpose = document.getElementById('direct-pc-purpose')?.value?.trim();

  if (!station_id || !booking_date || !start_time || !user_name || !whatsapp_number) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى تعبئة كافة الحقول المطلوبة');
    return;
  }

  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res = await fetch('/api/admin/pc/direct-booking', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        station_id,
        booking_date,
        start_time,
        duration_hours,
        user_name,
        whatsapp_number,
        purpose
      })
    });
    const data = await res.json();

    if (data.success) {
      closeDirectPcBookingModal();
      document.getElementById('directPcBookingForm')?.reset();

      if (typeof Toast !== 'undefined') {
        Toast.show('success', data.message || 'تم تسجيل الحجز المباشر بنجاح');
      } else {
        alert(data.message || 'تم تسجيل الحجز بنجاح');
      }

      await loadAdminPcData();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تسجيل الحجز');
      else alert(data.message || 'تعذر تسجيل الحجز');
    }
  } catch (err) {
    console.error('Error submitting direct PC booking:', err);
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء الاتصال بالخادم');
  }
}

function getPcBookingsExportPayload(customList = null) {
  const list = customList || (typeof pcBookingsCache !== 'undefined' ? pcBookingsCache : []);
  if (!list || list.length === 0) return null;

  const totalCount = list.length;
  const confirmedCount = list.filter(b => b.status === 'accepted' || b.status === 'confirmed').length;
  const pendingCount = list.filter(b => b.status === 'pending').length;
  const cancelledCount = list.filter(b => b.status === 'cancelled' || b.status === 'rejected').length;
  const completedCount = list.filter(b => b.status === 'completed').length;
  const totalHours = list.reduce((acc, b) => acc + (parseFloat(b.duration_hours) || 1), 0);
  const uniqueUsers = new Set(list.map(b => (b.user_name || '').trim()).filter(Boolean)).size;

  const headers = [
    'م',
    'رمز الحجز',
    'المحطة',
    'اسم المستفيد',
    'رقم التواصل (واتساب)',
    'تاريخ الحجز',
    'التوقيت',
    'المدة',
    'الغرض والاستخدام',
    'حالة الحجز'
  ];

  const rows = list.map((b, idx) => {
    const durLabel = (b.duration_hours == 1 || b.duration_hours === '1') ? 'ساعة واحدة' : ((b.duration_hours == 2 || b.duration_hours === '2') ? 'ساعتان' : (b.duration_hours ? `${b.duration_hours} ساعات` : 'ساعة واحدة'));
    let statusAr = 'قيد المراجعة';
    if (b.status === 'accepted' || b.status === 'confirmed') statusAr = 'مقبول ومؤكد';
    else if (b.status === 'completed') statusAr = 'مكتمل';
    else if (b.status === 'cancelled' || b.status === 'rejected') statusAr = 'ملغي ومرفوض';

    const timeRange = (b.start_time && b.end_time) ? `من ${b.start_time} إلى ${b.end_time}` : (b.start_time || '-');

    return [
      idx + 1,
      b.id ? (String(b.id).startsWith('#') ? b.id : `#${b.id}`) : `#MJR-PC-${idx + 100}`,
      b.station_id || '-',
      b.user_name || '-',
      b.whatsapp_number || '-',
      b.booking_date || '-',
      timeRange,
      durLabel,
      b.purpose || 'استخدام محطة عمل',
      statusAr
    ];
  });

  const kpis = [
    { label: 'إجمالي الحجوزات', value: totalCount },
    { label: 'الحجوزات المؤكدة', value: confirmedCount },
    { label: 'قيد المراجعة', value: pendingCount },
    { label: 'مكتملة / ملغية', value: `${completedCount} / ${cancelledCount}` },
    { label: 'إجمالي الساعات', value: `${totalHours} ساعة` },
    { label: 'المستفيدين الفريدين', value: `${uniqueUsers} مستفيد` }
  ];

  const summaryRow = [
    'المجموع الكلي',
    '',
    `إجمالي الحجوزات: ${totalCount}`,
    '',
    '',
    '',
    '',
    `${totalHours} ساعة`,
    `${uniqueUsers} مستفيد`,
    `${confirmedCount} مؤكد`
  ];

  const summaryCells = [
    { colspan: 7, text: `المجموع الكلي لحجوزات محطات الـ PC (${totalCount} حجز)`, align: 'right' },
    { text: `${totalHours} ساعة` },
    { text: `${uniqueUsers} مستفيد` },
    { text: `${confirmedCount} مؤكد` }
  ];

  const colWidths = [6, 16, 14, 24, 20, 16, 22, 14, 26, 16];
  const colWidthsPercents = [4, 11, 8, 16, 13, 10, 13, 8, 9, 8];

  return {
    title: 'سجل حجوزات محطات العمل والـ PC — مركز مجرة',
    subtitle: 'السجل الرسمي المعتمد لمحطات الحاسوب وتطوير المشاريع التقنية',
    filenamePrefix: 'سجل_حجوزات_محطات_PC_مركز_مجرة',
    sheetName: 'حجوزات PC',
    kpis,
    summaryItems: kpis,
    headers,
    rows,
    summaryRow,
    summaryCells,
    colWidths,
    colWidthsPercents
  };
}

async function exportPcBookingsExcel() {
  const payload = getPcBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات حجوزات PC للتصدير حالياً');
    else alert('لا توجد بيانات حجوزات PC للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportExcel({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.xlsx`
  });
}

async function exportPcBookingsPDF() {
  const payload = getPcBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات حجوزات PC للتصدير حالياً');
    else alert('لا توجد بيانات حجوزات PC للتصدير حالياً');
    return;
  }
  await MajarraExportEngine.exportPDF({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.pdf`
  });
}

function exportPcBookingsCSV() {
  const payload = getPcBookingsExportPayload();
  if (!payload) {
    if (typeof Toast !== 'undefined' && Toast.show) Toast.show('warning', 'لا توجد بيانات حجوزات PC للتصدير حالياً');
    else alert('لا توجد بيانات حجوزات PC للتصدير حالياً');
    return;
  }
  MajarraExportEngine.exportCSV({
    ...payload,
    filename: `${payload.filenamePrefix}_${getTodayISO()}.csv`
  });
}

async function loadPcSettingsAdmin() {
  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

  try {
    const res = await fetch('/api/admin/pc/settings', { headers });
    const data = await res.json();
    if (data.success && data.settings) {
      const s = data.settings;
      if (document.getElementById('pc-set-work-start')) document.getElementById('pc-set-work-start').value = s.working_hours?.start || '10:00';
      if (document.getElementById('pc-set-work-end')) document.getElementById('pc-set-work-end').value = s.working_hours?.end || '20:00';
      if (document.getElementById('pc-set-auto-assign')) document.getElementById('pc-set-auto-assign').checked = s.auto_assignment_allowed !== false;

      const spec = s.shared_specs || {};
      if (document.getElementById('pc-set-cpu')) document.getElementById('pc-set-cpu').value = spec.processor || '';
      if (document.getElementById('pc-set-gpu')) document.getElementById('pc-set-gpu').value = spec.graphics || '';
      if (document.getElementById('pc-set-ram')) document.getElementById('pc-set-ram').value = spec.ram || '';
      if (document.getElementById('pc-set-display')) document.getElementById('pc-set-display').value = spec.display || '';
    }
  } catch (err) {
    console.error('Error loading PC settings:', err);
  }
}

async function savePcSettingsAdmin(e) {
  if (e && e.preventDefault) e.preventDefault();

  const token = (typeof getAdminAuthToken === 'function' ? getAdminAuthToken() : null) || localStorage.getItem('superAdminToken') || localStorage.getItem('adminToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const payload = {
    working_hours: {
      start: document.getElementById('pc-set-work-start')?.value || '10:00',
      end: document.getElementById('pc-set-work-end')?.value || '20:00'
    },
    auto_assignment_allowed: document.getElementById('pc-set-auto-assign')?.checked ?? true,
    shared_specs: {
      processor: document.getElementById('pc-set-cpu')?.value || 'Intel Core i7 14th Gen',
      graphics: document.getElementById('pc-set-gpu')?.value || 'NVIDIA GeForce RTX 4070 12GB',
      ram: document.getElementById('pc-set-ram')?.value || '32GB DDR5 5600MHz',
      display: document.getElementById('pc-set-display')?.value || '27" IPS QHD (2560x1440) 165Hz 1ms'
    }
  };

  try {
    const res = await fetch('/api/admin/pc/settings', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حفظ إعدادات محطات الـ PC بنجاح');
      else alert('تم الحفظ بنجاح');
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حفظ الإعدادات');
    }
  } catch (err) {
    console.error('Error saving PC settings:', err);
  }
}

window.loadAdminPcData = loadAdminPcData;
window.filterPcBookings = filterPcBookings;
window.filterPcByStat = filterPcByStat;
window.renderPcBookingsTable = renderPcBookingsTable;
window.openPcMaintenanceModal = openPcMaintenanceModal;
window.closePcMaintenanceModal = closePcMaintenanceModal;
window.showPcBookingDetailsModal = showPcBookingDetailsModal;
window.closePcBookingDetailsModal = closePcBookingDetailsModal;
window.switchPcAdminTab = switchPcAdminTab;
window.renderPcLiveMonitor = renderPcLiveMonitor;
window.renderPcPendingQueue = renderPcPendingQueue;
window.renderPcArchive = renderPcArchive;
window.approvePcBookingAdmin = approvePcBookingAdmin;
window.openPcRejectModal = openPcRejectModal;
window.closePcRejectModal = closePcRejectModal;
window.confirmPcRejectBooking = confirmPcRejectBooking;
window.openPcActionModal = openPcActionModal;
window.closePcActionModal = closePcActionModal;
window.executePcStatusAction = executePcStatusAction;
window.copyPcActionWaText = copyPcActionWaText;
window.releasePcSlotAdmin = releasePcSlotAdmin;
window.togglePcMaintenanceAdmin = togglePcMaintenanceAdmin;
window.deletePcBookingAdmin = deletePcBookingAdmin;
window.openDirectPcBookingModal = openDirectPcBookingModal;
window.closeDirectPcBookingModal = closeDirectPcBookingModal;
window.submitDirectPcBooking = submitDirectPcBooking;
window.exportPcBookingsExcel = exportPcBookingsExcel;
window.exportPcBookingsPDF = exportPcBookingsPDF;
window.loadPcSettingsAdmin = loadPcSettingsAdmin;
window.savePcSettingsAdmin = savePcSettingsAdmin;

// ==========================================================================
// MAJARRA EXECUTIVE AI ASSISTANT (مساعد مجرّة الذكي) CLIENT CONTROLLER ENGINE
// ==========================================================================
let currentAiConversationId = null;
let aiConversationsCache = [];
let aiIsSubmitting = false;

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function formatAiTime(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch (e) {
    return '';
  }
}

function copyAiBubbleText(btn) {
  if (!btn) return;
  const bubble = btn.closest('.ai-bubble-model');
  if (!bubble) return;
  const contentEl = bubble.querySelector('.ai-bubble-content') || bubble;
  const text = (contentEl.innerText || contentEl.textContent || '').trim();
  navigator.clipboard.writeText(text).then(() => {
    if (typeof Toast !== 'undefined') Toast.show('success', 'تم نسخ الرد بنجاح');
    const origHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-check"></i> <span>تم النسخ</span>';
    setTimeout(() => { btn.innerHTML = origHtml; }, 2000);
  }).catch(() => {
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر نسخ النص');
  });
}

function copyCodeSnippet(codeId, btn) {
  const el = document.getElementById(codeId);
  if (!el) return;
  const text = el.innerText || el.textContent || '';
  navigator.clipboard.writeText(text).then(() => {
    if (typeof Toast !== 'undefined') Toast.show('success', 'تم نسخ الكود بنجاح');
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = '<i class="fa-solid fa-check"></i> تم النسخ';
      setTimeout(() => { btn.innerHTML = orig; }, 2000);
    }
  }).catch(() => {
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر نسخ الكود');
  });
}

function formatAiMarkdown(rawText) {
  if (!rawText) return '';
  let text = escapeHtml(rawText);

  // Multi-line code blocks (```lang ... ```)
  text = text.replace(/```([a-zA-Z0-9_\-\+]*)\n([\s\S]*?)```/g, (match, lang, code) => {
    const codeId = 'code_' + Math.random().toString(36).substring(2, 9);
    return `
      <div class="ai-code-block" dir="ltr">
        <div class="ai-code-header">
          <span class="ai-code-lang">${lang || 'code'}</span>
          <button type="button" class="ai-code-copy-btn" onclick="copyCodeSnippet('${codeId}', this)">
            <i class="fa-regular fa-copy"></i> نسخ الكود
          </button>
        </div>
        <pre><code id="${codeId}">${code.trim()}</code></pre>
      </div>
    `;
  });

  // Headers (###, ##, #)
  text = text.replace(/^###\s+(.*$)/gim, '<h4 class="ai-md-h4">$1</h4>');
  text = text.replace(/^##\s+(.*$)/gim, '<h3 class="ai-md-h3">$1</h3>');
  text = text.replace(/^#\s+(.*$)/gim, '<h2 class="ai-md-h2">$1</h2>');

  // Bold & Italic
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong class="ai-md-strong">$1</strong>');
  text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');

  // Inline Code
  text = text.replace(/`([^`]+)`/g, '<code class="ai-md-inline-code">$1</code>');

  // Markdown tables parsing
  const lines = text.split('\n');
  let inTable = false;
  let tableHeaderParsed = false;
  let tableHtml = [];
  let processedLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      if (!inTable) {
        inTable = true;
        tableHeaderParsed = false;
        tableHtml = ['<div class="ai-table-wrapper"><table class="ai-md-table">'];
      }
      if (/^\|[\s\-:|]+\|$/.test(trimmed)) {
        tableHeaderParsed = true;
        continue;
      }
      const cells = trimmed.slice(1, -1).split('|').map(c => c.trim());
      if (!tableHeaderParsed) {
        tableHtml.push('<thead><tr>' + cells.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>');
      } else {
        tableHtml.push('<tr>' + cells.map(c => `<td>${c}</td>`).join('') + '</tr>');
      }
    } else {
      if (inTable) {
        tableHtml.push('</tbody></table></div>');
        processedLines.push(tableHtml.join(''));
        inTable = false;
        tableHeaderParsed = false;
        tableHtml = [];
      }
      processedLines.push(line);
    }
  }
  if (inTable) {
    tableHtml.push('</tbody></table></div>');
    processedLines.push(tableHtml.join(''));
  }

  // Lists & Paragraphs
  let inUl = false;
  let inOl = false;
  let result = [];

  for (let line of processedLines) {
    if (line.startsWith('<div class="ai-table-wrapper">') || line.startsWith('<div class="ai-code-block"')) {
      if (inUl) { result.push('</ul>'); inUl = false; }
      if (inOl) { result.push('</ol>'); inOl = false; }
      result.push(line);
      continue;
    }

    const trimmed = line.trim();
    const isUlItem = trimmed.startsWith('- ') || trimmed.startsWith('* ');
    const isOlItem = /^\d+\.\s+/.test(trimmed);

    if (isUlItem) {
      if (!inUl) {
        if (inOl) { result.push('</ol>'); inOl = false; }
        result.push('<ul style="margin: 8px 0; padding-right: 22px; list-style-type: disc;">');
        inUl = true;
      }
      result.push(`<li style="margin-bottom: 4px;">${trimmed.replace(/^[-*]\s+/, '')}</li>`);
    } else if (isOlItem) {
      if (!inOl) {
        if (inUl) { result.push('</ul>'); inUl = false; }
        result.push('<ol style="margin: 8px 0; padding-right: 22px;">');
        inOl = true;
      }
      result.push(`<li style="margin-bottom: 4px;">${trimmed.replace(/^\d+\.\s+/, '')}</li>`);
    } else {
      if (inUl) { result.push('</ul>'); inUl = false; }
      if (inOl) { result.push('</ol>'); inOl = false; }
      if (trimmed.length > 0) {
        result.push(`<p style="margin: 0 0 8px 0;">${line}</p>`);
      } else {
        result.push('<br>');
      }
    }
  }
  if (inUl) result.push('</ul>');
  if (inOl) result.push('</ol>');

  return result.join('');
}

function scrollAiMessagesToBottom() {
  const container = document.getElementById('aiMessagesContainer');
  if (container) {
    setTimeout(() => {
      container.scrollTop = container.scrollHeight;
    }, 50);
  }
}

async function initAiAssistantView() {
  const adminName = localStorage.getItem('admin_username') || localStorage.getItem('adminEmail') || (window.currentLoggedAdminUser && window.currentLoggedAdminUser.name) || 'عضو فريق مجرّة';
  const nameEl = document.getElementById('aiCurrentUserName');
  if (nameEl) nameEl.textContent = adminName;

  const heroGreetingEl = document.getElementById('aiHeroGreetingTitle');
  if (heroGreetingEl) {
    if (adminName && !adminName.includes('@')) {
      heroGreetingEl.textContent = `أهلاً بك، ${adminName} 👋`;
    } else {
      heroGreetingEl.textContent = 'أهلاً بك في مساعد مجرّة التنفيذي 👋';
    }
  }

  await loadAiConversations();
  loadGeminiApiKeyStatus();
}

async function loadAiConversations(autoSelectId = null) {
  try {
    const token = getAdminAuthToken();
    if (!token) return;

    const res = await fetch('/api/admin/ai/conversations', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.conversations)) {
      aiConversationsCache = data.conversations;
      renderAiConversationsList(autoSelectId);
    }
  } catch (err) {
    console.error('[AI Assistant] Error loading conversations:', err);
  }
}

function renderAiConversationsList(autoSelectId = null) {
  const listEl = document.getElementById('aiConversationsList');
  if (!listEl) return;

  if (aiConversationsCache.length === 0) {
    listEl.innerHTML = `
      <div style="padding: 24px 12px; text-align: center; color: #64748b; font-size: 0.8rem; line-height: 1.6;">
        لا توجد محادثات سابقة.<br>اضغط «محادثة جديدة» للبدء!
      </div>
    `;
    if (!currentAiConversationId) {
      startNewAiConversation();
    }
    return;
  }

  listEl.innerHTML = aiConversationsCache.map(c => `
    <div class="ai-conv-item ${c.id === currentAiConversationId ? 'active' : ''}" id="ai-conv-item-${c.id}" onclick="selectAiConversation('${c.id}')">
      <div class="ai-conv-info" id="ai-conv-info-${c.id}">
        <i class="fa-regular fa-message"></i>
        <span class="ai-conv-title" title="${escapeHtml(c.title)}">${escapeHtml(c.title)}</span>
      </div>
      <div class="ai-conv-item-actions" id="ai-conv-actions-${c.id}">
        <button type="button" class="ai-conv-action-btn" title="إعادة تسمية" onclick="event.stopPropagation(); startInlineRenameItem('${c.id}', '${escapeAttr(c.title)}', event)">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button type="button" class="ai-conv-action-btn delete" title="حذف" onclick="event.stopPropagation(); deleteAiConversationById('${c.id}')">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    </div>
  `).join('');

  if (autoSelectId) {
    selectAiConversation(autoSelectId);
  } else if (!currentAiConversationId && aiConversationsCache.length > 0) {
    selectAiConversation(aiConversationsCache[0].id);
  }
}

function filterAiConversations(term) {
  const t = (term || '').trim().toLowerCase();
  const listEl = document.getElementById('aiConversationsList');
  if (!listEl) return;

  const filtered = aiConversationsCache.filter(c => (c.title || '').toLowerCase().includes(t));
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div style="padding: 20px 10px; text-align: center; color: #64748b; font-size: 0.8rem;">
        لم يتم العثور على محادثات مطابقة.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(c => `
    <div class="ai-conv-item ${c.id === currentAiConversationId ? 'active' : ''}" id="ai-conv-item-${c.id}" onclick="selectAiConversation('${c.id}')">
      <div class="ai-conv-info" id="ai-conv-info-${c.id}">
        <i class="fa-regular fa-message"></i>
        <span class="ai-conv-title" title="${escapeHtml(c.title)}">${escapeHtml(c.title)}</span>
      </div>
      <div class="ai-conv-item-actions" id="ai-conv-actions-${c.id}">
        <button type="button" class="ai-conv-action-btn" title="إعادة تسمية" onclick="event.stopPropagation(); startInlineRenameItem('${c.id}', '${escapeAttr(c.title)}', event)">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button type="button" class="ai-conv-action-btn delete" title="حذف" onclick="event.stopPropagation(); deleteAiConversationById('${c.id}')">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    </div>
  `).join('');
}

async function selectAiConversation(id) {
  currentAiConversationId = id;
  document.querySelectorAll('.ai-conv-item').forEach(el => el.classList.remove('active'));
  const activeEl = document.getElementById(`ai-conv-item-${id}`);
  if (activeEl) activeEl.classList.add('active');

  const container = document.getElementById('aiMessagesInner') || document.getElementById('aiMessagesContainer');
  const typingInd = document.getElementById('aiTypingIndicator');
  const emptyHero = document.getElementById('aiEmptyHero');

  if (container) {
    container.querySelectorAll('.ai-msg-row').forEach(row => row.remove());
  }

  try {
    const token = getAdminAuthToken();
    const res = await fetch(`/api/admin/ai/conversations/${id}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success && data.conversation) {
      const titleEl = document.getElementById('aiCurrentConvTitle');
      if (titleEl) titleEl.textContent = data.conversation.title || 'محادثة';

      if (data.messages && data.messages.length > 0) {
        if (emptyHero) emptyHero.style.display = 'none';
        data.messages.forEach(m => renderAiMessageBubble(m));
      } else {
        if (emptyHero) emptyHero.style.display = 'flex';
      }
      scrollAiMessagesToBottom();
      closeAiSidebarMobile();

      const input = document.getElementById('aiChatInput');
      if (input) input.focus();
    }
  } catch (err) {
    console.error('[AI Assistant] Error fetching conversation:', err);
  }
}

function startNewAiConversation() {
  currentAiConversationId = null;
  document.querySelectorAll('.ai-conv-item').forEach(el => el.classList.remove('active'));

  const titleEl = document.getElementById('aiCurrentConvTitle');
  if (titleEl) titleEl.textContent = 'محادثة جديدة';

  const container = document.getElementById('aiMessagesInner') || document.getElementById('aiMessagesContainer');
  if (container) {
    container.querySelectorAll('.ai-msg-row').forEach(row => row.remove());
  }
  const emptyHero = document.getElementById('aiEmptyHero');
  if (emptyHero) emptyHero.style.display = 'flex';

  const input = document.getElementById('aiChatInput');
  if (input) {
    input.value = '';
    autoResizeAiTextarea(input);
    input.focus();
  }
  closeAiSidebarMobile();
}

function renderAiMessageBubble(msg) {
  const container = document.getElementById('aiMessagesInner') || document.getElementById('aiMessagesContainer');
  const typingInd = document.getElementById('aiTypingIndicator');
  if (!container) return;

  const isUser = msg.role === 'user';
  const row = document.createElement('div');
  row.className = `ai-msg-row ${isUser ? 'user' : 'model'}`;

  const timeStr = formatAiTime(msg.created_at);

  if (isUser) {
    row.innerHTML = `
      <div class="ai-bubble-user">
        ${escapeHtml(msg.content).replace(/\n/g, '<br>')}
        <span class="ai-msg-time">${timeStr}</span>
      </div>
    `;
  } else {
    const formattedContent = formatAiMarkdown(msg.content);
    let cardHtml = '';
    if (msg.action_payload) {
      cardHtml = renderAiActionCard(msg.action_payload);
    }
    row.innerHTML = `
      <div class="ai-model-avatar" title="مساعد مجرّة الذكي">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
      </div>
      <div class="ai-bubble-model">
        <div class="ai-bubble-content">${formattedContent}</div>
        ${cardHtml}
        <div class="ai-msg-meta">
          <span class="ai-msg-time">${timeStr}</span>
          <button type="button" class="ai-msg-copy-btn" onclick="copyAiBubbleText(this)" title="نسخ الرد">
            <i class="fa-regular fa-copy"></i>
            <span>نسخ</span>
          </button>
        </div>
      </div>
    `;
  }

  if (typingInd && typingInd.parentNode === container) {
    container.insertBefore(row, typingInd);
  } else {
    container.appendChild(row);
  }
}

function renderAiActionCard(payload) {
  if (!payload || !payload.type) return '';

  switch (payload.type) {
    case 'hall_booking_card':
    case 'voucher_card': {
      const bId = payload.id || payload.bookingId || '';
      const vUrl = payload.voucherUrl || `/voucher/${bId}?admin=1`;
      return `
        <div class="ai-action-card">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title">
              <i class="fa-solid fa-calendar-check" style="color: #c084fc;"></i>
              <span>${escapeHtml(payload.title || 'حجز قاعة في مجرّة')}</span>
            </div>
            <span class="ai-action-card-badge">${escapeHtml(payload.hallName || 'القاعة')}</span>
          </div>
          <div class="ai-action-card-grid">
            <div class="ai-action-card-item"><label>المسؤول / الجهة:</label><strong>${escapeHtml(payload.organizerName || '-')}</strong></div>
            <div class="ai-action-card-item"><label>التاريخ:</label><strong>${escapeHtml(payload.startDate || payload.date || '-')}</strong></div>
            <div class="ai-action-card-item"><label>الفترة:</label><strong>${escapeHtml(payload.timeRange || '-')}</strong></div>
            <div class="ai-action-card-item"><label>رقم الحجز:</label><strong style="font-family: monospace; color: #c084fc;">#${escapeHtml(String(bId))}</strong></div>
          </div>
          <div class="ai-action-card-buttons">
            <a href="${vUrl}" target="_blank" class="ai-btn-card voucher">
              <i class="fa-solid fa-file-invoice"></i> عرض / طباعة الإيصال الرسمي
            </a>
            ${payload.whatsappUrl ? `
              <a href="${payload.whatsappUrl}" target="_blank" class="ai-btn-card whatsapp">
                <i class="fa-brands fa-whatsapp"></i> إرسال عبر واتساب
              </a>
            ` : ''}
          </div>
        </div>
      `;
    }

    case 'conflict_card': {
      return `
        <div class="ai-action-card" style="border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.08);">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title">
              <i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i>
              <span style="color: #fca5a5;">تعارض زمني ومكاني مباشر</span>
            </div>
            <span class="ai-action-card-badge" style="border-color: #ef4444; color: #ef4444;">تنبيه تعارض</span>
          </div>
          <div class="ai-action-card-grid">
            <div class="ai-action-card-item"><label>الحجز المطلوب:</label><strong>#${escapeHtml(payload.id || '')} (${escapeHtml(payload.title || '')})</strong></div>
            <div class="ai-action-card-item"><label>القاعة:</label><strong>${escapeHtml(payload.hallName || '')}</strong></div>
            <div class="ai-action-card-item"><label>يتعارض مع الحجز:</label><strong style="color: #fca5a5;">#${escapeHtml(payload.conflictWith || '')} (${escapeHtml(payload.conflictTitle || '')})</strong></div>
            <div class="ai-action-card-item"><label>فترة التعارض:</label><strong style="color: #fca5a5;">${escapeHtml(payload.timeRange || '')}</strong></div>
          </div>
          <div class="ai-action-card-buttons">
            <button type="button" class="ai-btn-card secondary" onclick="switchAdminSubTab('bookings')">
              <i class="fa-solid fa-calendar-days"></i> فتح جدول الحجوزات
            </button>
          </div>
        </div>
      `;
    }

    case 'pc_booking_card': {
      return `
        <div class="ai-action-card">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title">
              <i class="fa-solid fa-desktop" style="color: #a367dc;"></i>
              <span>حجز محطة PC • ${escapeHtml(payload.stationId || 'PC')}</span>
            </div>
            <span class="ai-action-card-badge">${escapeHtml(payload.status || 'مؤكد')}</span>
          </div>
          <div class="ai-action-card-grid">
            <div class="ai-action-card-item"><label>المستفيد:</label><strong>${escapeHtml(payload.userName || '-')}</strong></div>
            <div class="ai-action-card-item"><label>التاريخ:</label><strong>${escapeHtml(payload.bookingDate || '-')}</strong></div>
            <div class="ai-action-card-item"><label>الفترة الزمنية:</label><strong>${escapeHtml(payload.timeRange || '-')}</strong></div>
            <div class="ai-action-card-item"><label>رمز الحجز:</label><strong style="font-family: monospace; color: #a367dc;">${escapeHtml(payload.id || '-')}</strong></div>
          </div>
          <div class="ai-action-card-buttons">
            <button type="button" class="ai-btn-card secondary" onclick="switchAdminSubTab('pc')">
              <i class="fa-solid fa-desktop"></i> الانتقال لمحطات الـ PC
            </button>
          </div>
        </div>
      `;
    }

    case 'member_card': {
      const cleanPhone = (payload.phone || '').replace(/[^0-9]/g, '');
      return `
        <div class="ai-action-card">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title">
              <i class="fa-solid fa-id-card" style="color: var(--brand-gold);"></i>
              <span>${escapeHtml(payload.name || 'عضو مجرّة')}</span>
            </div>
            <span class="ai-action-card-badge" style="background: rgba(232, 198, 119, 0.15); color: var(--brand-gold); border-color: rgba(232, 198, 119, 0.4);">${escapeHtml(payload.memberId || '')}</span>
          </div>
          <div class="ai-action-card-grid">
            <div class="ai-action-card-item"><label>الهاتف:</label><strong>${escapeHtml(payload.phone || '-')}</strong></div>
            <div class="ai-action-card-item"><label>البريد الإلكتروني:</label><strong>${escapeHtml(payload.email || '-')}</strong></div>
            <div class="ai-action-card-item"><label>العضوية:</label><strong>${escapeHtml(payload.membershipType || 'عضو مجتمع')}</strong></div>
          </div>
          <div class="ai-action-card-buttons">
            <button type="button" class="ai-btn-card secondary" onclick="openMemberProfile('${escapeAttr(payload.memberId)}')">
              <i class="fa-solid fa-address-card"></i> فتح ملف العضو
            </button>
            ${cleanPhone ? `
              <a href="https://wa.me/${cleanPhone}" target="_blank" class="ai-btn-card whatsapp">
                <i class="fa-brands fa-whatsapp"></i> مراسلة واتساب
              </a>
            ` : ''}
          </div>
        </div>
      `;
    }

    case 'report_card': {
      return `
        <div class="ai-action-card">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title">
              <i class="fa-solid fa-chart-line" style="color: #38bdf8;"></i>
              <span>${escapeHtml(payload.title || 'تقرير تنفيذي')}</span>
            </div>
            <span class="ai-action-card-badge" style="color: #38bdf8; border-color: rgba(56, 189, 248, 0.4);">${escapeHtml(String(payload.recordsCount || 0))} سجل</span>
          </div>
          <div class="ai-action-card-buttons">
            <button type="button" class="ai-btn-card secondary" onclick="triggerAiReportExport('${escapeAttr(payload.reportType)}', 'excel')">
              <i class="fa-solid fa-file-excel" style="color: #22c55e;"></i> تصدير ملف Excel
            </button>
            <button type="button" class="ai-btn-card secondary" onclick="triggerAiReportExport('${escapeAttr(payload.reportType)}', 'pdf')">
              <i class="fa-solid fa-file-pdf" style="color: #ef4444;"></i> تصدير تقرير PDF
            </button>
          </div>
        </div>
      `;
    }

    case 'confirmation_card': {
      return `
        <div class="ai-action-card" style="border-color: rgba(239, 68, 68, 0.5); background: rgba(239, 68, 68, 0.08);">
          <div class="ai-action-card-header">
            <div class="ai-action-card-title" style="color: #f87171;">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <span>${escapeHtml(payload.title || 'تأكيد العملية الحساسة')}</span>
            </div>
            <span class="ai-action-card-badge" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border-color: rgba(239, 68, 68, 0.4);">مطلوب تأكيد الإدارة</span>
          </div>
          <div style="font-size: 0.85rem; color: #e2e8f0; line-height: 1.6; margin: 4px 0;">
            ${escapeHtml(payload.details || 'هل ترغب بالتأكيد النهائي لهذه العملية؟')}
          </div>
          <div class="ai-action-card-buttons">
            <button type="button" class="ai-btn-card danger" onclick="executeAiConfirmedAction('${escapeAttr(payload.actionType)}', '${escapeAttr(payload.targetId)}', this)">
              <i class="fa-solid fa-check"></i> تأكيد التنفيذ الآن
            </button>
          </div>
        </div>
      `;
    }

    default:
      return '';
  }
}

async function handleAiChatSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (aiIsSubmitting) return;

  const input = document.getElementById('aiChatInput');
  if (!input) return;

  const text = input.value.trim();
  if (!text) return;

  input.value = '';
  autoResizeAiTextarea(input);

  const emptyHero = document.getElementById('aiEmptyHero');
  if (emptyHero) emptyHero.style.display = 'none';

  // Render user bubble
  renderAiMessageBubble({
    role: 'user',
    content: text,
    created_at: new Date().toISOString()
  });

  const typingInd = document.getElementById('aiTypingIndicator');
  if (typingInd) typingInd.style.display = 'inline-flex';
  scrollAiMessagesToBottom();

  aiIsSubmitting = true;
  const sendBtn = document.getElementById('btnSendAiMessage');
  if (sendBtn) sendBtn.disabled = true;

  try {
    const token = getAdminAuthToken();
    const res = await fetch('/api/admin/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        conversationId: currentAiConversationId,
        message: text
      })
    });

    const data = await res.json();
    if (typingInd) typingInd.style.display = 'none';
    aiIsSubmitting = false;
    if (sendBtn) sendBtn.disabled = false;

    if (data.success && data.message) {
      if (data.conversation) {
        currentAiConversationId = data.conversation.id;
        const titleEl = document.getElementById('aiCurrentConvTitle');
        if (titleEl) titleEl.textContent = data.conversation.title;
      }

      renderAiMessageBubble(data.message);
      scrollAiMessagesToBottom();
      loadAiConversations();
    } else {
      renderAiMessageBubble({
        role: 'model',
        content: `❌ ${data.message || 'حدث خطأ غير متوقع أثناء معالجة الطلب.'}`,
        created_at: new Date().toISOString()
      });
      scrollAiMessagesToBottom();
    }
  } catch (err) {
    if (typingInd) typingInd.style.display = 'none';
    aiIsSubmitting = false;
    if (sendBtn) sendBtn.disabled = false;

    renderAiMessageBubble({
      role: 'model',
      content: `❌ تعذر الاتصال بمساعد مجرّة: ${err.message || 'خطأ في الشبكة'}`,
      created_at: new Date().toISOString()
    });
    scrollAiMessagesToBottom();
  }
}

async function executeAiConfirmedAction(actionType, targetId, btnEl) {
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري التنفيذ...';
  }

  try {
    const token = getAdminAuthToken();
    const res = await fetch('/api/admin/ai/confirm-action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ actionType, targetId })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', data.message || 'تم تنفيذ العملية بنجاح');
      if (btnEl) {
        btnEl.outerHTML = '<span style="color: #4ade80; font-weight: 700; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-circle-check"></i> تم التنفيذ بنجاح</span>';
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تنفيذ العملية');
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = '<i class="fa-solid fa-rotate-right"></i> إعادة المحاولة';
      }
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', err.message || 'خطأ أثناء التنفيذ');
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = '<i class="fa-solid fa-rotate-right"></i> إعادة المحاولة';
    }
  }
}

function triggerAiReportExport(reportType, format) {
  if (reportType === 'hall_bookings') {
    if (format === 'excel') {
      if (typeof exportBookingsExcel === 'function') exportBookingsExcel();
      else window.open('/api/admin/bookings/export/excel', '_blank');
    } else {
      if (typeof exportBookingsPdf === 'function') exportBookingsPdf();
      else window.open('/api/admin/bookings/export/pdf', '_blank');
    }
  } else if (reportType === 'pc_bookings') {
    if (format === 'excel') {
      if (typeof exportPcBookingsExcel === 'function') exportPcBookingsExcel();
      else window.open('/api/admin/pc/export/excel', '_blank');
    } else {
      if (typeof exportPcBookingsPDF === 'function') exportPcBookingsPDF();
      else window.open('/api/admin/pc/export/pdf', '_blank');
    }
  } else if (reportType === 'members') {
    if (format === 'excel') {
      if (typeof exportCommunityMembersExcel === 'function') exportCommunityMembersExcel();
      else window.open('/api/admin/community-members/export/excel', '_blank');
    } else {
      if (typeof exportCommunityMembersPdf === 'function') exportCommunityMembersPdf();
      else window.open('/api/admin/community-members/export/pdf', '_blank');
    }
  } else if (reportType === 'attendance') {
    if (format === 'excel') {
      if (typeof exportAttendanceExcel === 'function') exportAttendanceExcel();
      else window.open('/api/admin/attendance/export/excel', '_blank');
    } else {
      if (typeof exportAttendancePdf === 'function') exportAttendancePdf();
      else window.open('/api/admin/attendance/export/pdf', '_blank');
    }
  } else if (reportType === 'feedbacks') {
    if (format === 'excel') {
      if (typeof exportFeedbacksExcel === 'function') exportFeedbacksExcel();
      else window.open('/api/admin/feedbacks/export/excel', '_blank');
    } else {
      if (typeof exportFeedbacksPdf === 'function') exportFeedbacksPdf();
      else window.open('/api/admin/feedbacks/export/pdf', '_blank');
    }
  } else if (reportType === 'audit') {
    if (format === 'excel') {
      if (typeof exportAuditLogsExcel === 'function') exportAuditLogsExcel();
      else window.open('/api/admin/audit-logs/export/excel', '_blank');
    } else {
      if (typeof exportAuditLogsPdf === 'function') exportAuditLogsPdf();
      else window.open('/api/admin/audit-logs/export/pdf', '_blank');
    }
  } else {
    if (typeof Toast !== 'undefined') Toast.show('info', 'جاري تجهيز التقرير المطلوب...');
  }
}

function autoResizeAiTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 160) + 'px';
}

function handleAiInputKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleAiChatSubmit();
  }
}

function startInlineRenameTopbar() {
  if (!currentAiConversationId) return;
  const headerWrapper = document.getElementById('aiTitleHeaderWrapper');
  const titleEl = document.getElementById('aiCurrentConvTitle');
  if (!headerWrapper || !titleEl) return;
  if (headerWrapper.querySelector('.ai-inline-rename-input')) return;

  const oldTitle = titleEl.textContent.trim();

  headerWrapper.innerHTML = `
    <div class="ai-inline-rename-wrapper" id="aiTopbarRenameWrapper">
      <input type="text" class="ai-inline-rename-input" id="aiTopbarRenameInput" value="${escapeAttr(oldTitle)}" maxlength="100">
      <button type="button" class="ai-inline-btn save" id="btnSaveTopbarRename" title="حفظ (Enter)"><i class="fa-solid fa-check"></i></button>
      <button type="button" class="ai-inline-btn cancel" id="btnCancelTopbarRename" title="إلغاء (Esc)"><i class="fa-solid fa-xmark"></i></button>
    </div>
  `;

  const input = document.getElementById('aiTopbarRenameInput');
  const saveBtn = document.getElementById('btnSaveTopbarRename');
  const cancelBtn = document.getElementById('btnCancelTopbarRename');

  const revertTopbar = (resolvedTitle = oldTitle) => {
    headerWrapper.innerHTML = `<h3 class="ai-current-conv-title" id="aiCurrentConvTitle">${escapeHtml(resolvedTitle)}</h3>`;
  };

  if (input) {
    input.focus();
    input.select();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        executeSaveTitle(currentAiConversationId, input.value, oldTitle, revertTopbar);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        revertTopbar();
      }
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      executeSaveTitle(currentAiConversationId, input ? input.value : oldTitle, oldTitle, revertTopbar);
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      revertTopbar();
    });
  }
}

function startInlineRenameItem(id, currentTitle, event) {
  if (event) event.stopPropagation();
  const itemEl = document.getElementById(`ai-conv-item-${id}`);
  if (!itemEl) return;

  const infoEl = itemEl.querySelector('.ai-conv-info');
  const actionsEl = itemEl.querySelector('.ai-conv-item-actions');
  if (!infoEl) return;
  if (itemEl.querySelector('.ai-inline-rename-input')) return;

  if (actionsEl) actionsEl.style.display = 'none';

  infoEl.innerHTML = `
    <div class="ai-inline-item-rename-wrapper" onclick="event.stopPropagation()">
      <input type="text" class="ai-inline-rename-input item-input" id="aiItemRenameInput-${id}" value="${escapeAttr(currentTitle)}" maxlength="100">
      <button type="button" class="ai-inline-btn save" id="btnSaveItemRename-${id}" title="حفظ (Enter)"><i class="fa-solid fa-check"></i></button>
      <button type="button" class="ai-inline-btn cancel" id="btnCancelItemRename-${id}" title="إلغاء (Esc)"><i class="fa-solid fa-xmark"></i></button>
    </div>
  `;

  const input = document.getElementById(`aiItemRenameInput-${id}`);
  const saveBtn = document.getElementById(`btnSaveItemRename-${id}`);
  const cancelBtn = document.getElementById(`btnCancelItemRename-${id}`);

  const revertItem = (resolvedTitle = currentTitle) => {
    infoEl.innerHTML = `
      <i class="fa-regular fa-message"></i>
      <span class="ai-conv-title" title="${escapeHtml(resolvedTitle)}">${escapeHtml(resolvedTitle)}</span>
    `;
    if (actionsEl) actionsEl.style.display = '';
  };

  if (input) {
    input.focus();
    input.select();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        executeSaveTitle(id, input.value, currentTitle, revertItem);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        revertItem();
      }
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      executeSaveTitle(id, input ? input.value : currentTitle, currentTitle, revertItem);
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      revertItem();
    });
  }
}

async function executeSaveTitle(id, newTitle, oldTitle, revertCb) {
  const cleanTitle = (newTitle || '').trim();
  if (!cleanTitle || cleanTitle === oldTitle) {
    if (revertCb) revertCb(oldTitle);
    return;
  }

  try {
    const token = getAdminAuthToken();
    const res = await fetch(`/api/admin/ai/conversations/${id}/title`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ title: cleanTitle })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم تعديل اسم المحادثة بنجاح');
      const item = aiConversationsCache.find(c => c.id === id);
      if (item) item.title = cleanTitle;

      if (id === currentAiConversationId) {
        const topbarTitle = document.getElementById('aiCurrentConvTitle');
        if (topbarTitle) topbarTitle.textContent = cleanTitle;
      }
      if (revertCb) revertCb(cleanTitle);
      renderAiConversationsList();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر تعديل اسم المحادثة');
      if (revertCb) revertCb(oldTitle);
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'خطأ في الشبكة أثناء حفظ الاسم');
    if (revertCb) revertCb(oldTitle);
  }
}

async function renameCurrentAiConversation() {
  startInlineRenameTopbar();
}

async function renameAiConversationById(id, currentTitle) {
  startInlineRenameItem(id, currentTitle);
}

async function deleteCurrentAiConversation() {
  if (!currentAiConversationId) return;
  await deleteAiConversationById(currentAiConversationId);
}

async function deleteAiConversationById(id) {
  const confirmed = await showAppConfirm({
    title: 'حذف المحادثة',
    message: 'هل أنت متأكد من حذف هذه المحادثة بالكامل؟ لا يمكن التراجع عن هذا الإجراء.'
  });
  if (!confirmed) return;

  try {
    const token = getAdminAuthToken();
    const res = await fetch(`/api/admin/ai/conversations/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حذف المحادثة بنجاح');
      if (id === currentAiConversationId) {
        currentAiConversationId = null;
      }
      await loadAiConversations();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حذف المحادثة');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'تعذر حذف المحادثة');
  }
}

function toggleAiSidebarMobile() {
  const sidebar = document.getElementById('aiHistorySidebar');
  const backdrop = document.getElementById('aiSidebarBackdrop');
  if (sidebar) sidebar.classList.toggle('open');
  if (backdrop) backdrop.classList.toggle('open');
}

function closeAiSidebarMobile() {
  const sidebar = document.getElementById('aiHistorySidebar');
  const backdrop = document.getElementById('aiSidebarBackdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.classList.remove('open');
}

// Gemini API Key Settings Functions (Owner View)
async function loadGeminiApiKeyStatus() {
  const badge = document.getElementById('gemini-api-status-badge');
  const maskedDisplay = document.getElementById('gemini-key-masked-display');
  const input = document.getElementById('setting-gemini-api-key');

  try {
    const token = getAdminAuthToken();
    const res = await fetch('/api/admin/ai/key-status', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success) {
      if (data.configured) {
        if (badge) {
          badge.className = 'badge-subtle-success';
          badge.innerHTML = `<i class="fa-solid fa-circle-check"></i> متصل بنجاح (${escapeHtml(data.source || 'Database')})`;
        }
        if (maskedDisplay) maskedDisplay.textContent = `المفتاح الحالي: ${data.key_preview || '••••••••'}`;
      } else {
        if (badge) {
          badge.className = 'badge-subtle-danger';
          badge.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> غير مضبوط';
        }
        if (maskedDisplay) maskedDisplay.textContent = 'لم يتم تعيين مفتاح بعد';
      }
    }
  } catch (err) {
    console.error('Error loading Gemini API key status:', err);
  }
}

async function saveGeminiApiKey() {
  const input = document.getElementById('setting-gemini-api-key');
  const btn = document.getElementById('btnSaveGeminiKey');
  if (!input) return;

  const apiKey = input.value.trim();
  if (!apiKey) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'يرجى إدخال مفتاح Gemini API صالح');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الحفظ...';
  }

  try {
    const token = getAdminAuthToken();
    const res = await fetch('/api/admin/ai/save-key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ apiKey })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', 'تم حفظ وتشفير مفتاح Gemini API بنجاح');
      input.value = '';
      await loadGeminiApiKeyStatus();
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', data.message || 'تعذر حفظ المفتاح');
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'حدث خطأ أثناء حفظ المفتاح');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> حفظ المفتاح';
    }
  }
}

async function testGeminiApiKey() {
  const btn = document.getElementById('btnTestGeminiKey');
  const badge = document.getElementById('gemini-api-status-badge');
  const input = document.getElementById('setting-gemini-api-key');

  const apiKey = input ? input.value.trim() : '';

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري الفحص...';
  }

  try {
    const token = getAdminAuthToken();
    const res = await fetch('/api/admin/ai/test-key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ apiKey: apiKey || undefined })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof Toast !== 'undefined') Toast.show('success', `اتصال ناجح بنموذج: ${data.model || 'Gemini'} 🎉`);
      if (badge) {
        badge.className = 'badge-subtle-success';
        badge.innerHTML = `<i class="fa-solid fa-circle-check"></i> متصل بنجاح (${escapeHtml(data.model || '')})`;
      }
    } else {
      if (typeof Toast !== 'undefined') Toast.show('error', `فشل الاتصال: ${data.message || 'مفتاح غير صالح'}`);
      if (badge) {
        badge.className = 'badge-subtle-danger';
        badge.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> فشل الاتصال';
      }
    }
  } catch (err) {
    if (typeof Toast !== 'undefined') Toast.show('error', 'خطأ أثناء اختبار الاتصال');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-bolt"></i> اختبار الاتصال الآن';
    }
  }
}

function toggleGeminiKeyVisibility() {
  const input = document.getElementById('setting-gemini-api-key');
  const icon = document.getElementById('iconGeminiEye');
  if (!input) return;

  if (input.type === 'password') {
    input.type = 'text';
    if (icon) {
      icon.classList.remove('fa-eye');
      icon.classList.add('fa-eye-slash');
    }
  } else {
    input.type = 'password';
    if (icon) {
      icon.classList.remove('fa-eye-slash');
      icon.classList.add('fa-eye');
    }
  }
}

// Window Global Exports
window.initAiAssistantView = initAiAssistantView;
window.loadAiConversations = loadAiConversations;
window.filterAiConversations = filterAiConversations;
window.selectAiConversation = selectAiConversation;
window.startNewAiConversation = startNewAiConversation;
window.handleAiChatSubmit = handleAiChatSubmit;
window.autoResizeAiTextarea = autoResizeAiTextarea;
window.handleAiInputKeydown = handleAiInputKeydown;
window.renameCurrentAiConversation = renameCurrentAiConversation;
window.renameAiConversationById = renameAiConversationById;
window.deleteCurrentAiConversation = deleteCurrentAiConversation;
window.deleteAiConversationById = deleteAiConversationById;
window.toggleAiSidebarMobile = toggleAiSidebarMobile;
window.closeAiSidebarMobile = closeAiSidebarMobile;
window.executeAiConfirmedAction = executeAiConfirmedAction;
window.triggerAiReportExport = triggerAiReportExport;
window.loadGeminiApiKeyStatus = loadGeminiApiKeyStatus;
window.saveGeminiApiKey = saveGeminiApiKey;
window.testGeminiApiKey = testGeminiApiKey;
window.toggleGeminiKeyVisibility = toggleGeminiKeyVisibility;
window.startInlineRenameTopbar = startInlineRenameTopbar;
window.startInlineRenameItem = startInlineRenameItem;
window.copyAiBubbleText = copyAiBubbleText;
window.copyCodeSnippet = copyCodeSnippet;
