/* ==========================================================================
   MAJARRA COMMUNITY CENTER - REAL-TIME SETTINGS SYNC CLIENT ENGINE v4.0
   - Connects to SSE /api/public/settings-stream
   - Auto-reconnect with exponential backoff (1s -> 30s)
   - 30s Polling fallback using ETag / 304 Not Modified
   - Tab focus refetch via visibilitychange
   - Dynamic DOM bindings for site name, contact, status, announcement, hours
   - Purges stale localStorage settings caches on version bump
   ========================================================================== */

(function () {
  'use strict';

  // State
  let currentVersion = 0;
  let currentEtag = '';
  let isFetching = false;
  let sseRetryDelay = 1000;
  let sseInstance = null;
  let pollingTimer = null;
  const updateCallbacks = [];

  // Clean out obsolete localStorage caches that cause state drift
  function purgeStaleLocalStorageCaches() {
    try {
      const keysToPurge = [
        'majarra_pricing_table',
        'majarra_booking_fields',
        'majarra_halls_config',
        'majarra_site_config',
        'majarra_operating_hours'
      ];
      keysToPurge.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
  }

  // Universal DOM Auto-Binder
  function applyGlobalDOMBindings(settings) {
    if (!settings || !settings.success) return;

    const site = settings.site || {};
    const contact = settings.contact || {};
    const hours = settings.operatingHours || {};
    const status = settings.centerStatus || {};

    // 1. Site Title & Brand Name
    const siteName = site.siteName || settings.siteName || 'مركز مجرّة المجتمعي';
    document.querySelectorAll('[data-setting="siteName"], .brand-site-name, .booking-brand-name').forEach(el => {
      el.textContent = siteName;
    });

    // 2. Tagline
    const tagline = site.tagline || settings.tagline || '';
    document.querySelectorAll('[data-setting="tagline"]').forEach(el => {
      el.textContent = tagline;
    });

    // 3. Logo URLs
    const logoUrl = site.logoUrl || 'assets/majarra_official_icon.png';
    document.querySelectorAll('[data-setting="logoUrl"], .brand-logo-img, .booking-brand-logo').forEach(el => {
      if (el.tagName === 'IMG' && el.src !== logoUrl) {
        el.src = logoUrl;
      }
    });

    // 4. Contact Phone & WhatsApp
    const phone = contact.adminPhone || settings.adminPhone || '+90 501 647 72 28';
    const waPhone = contact.whatsappNumber || phone;
    const cleanWa = waPhone.replace(/[^\d]/g, '');

    document.querySelectorAll('[data-setting="adminPhone"]').forEach(el => {
      el.textContent = phone;
    });

    document.querySelectorAll('a[href^="tel:"]').forEach(el => {
      el.href = `tel:${phone.replace(/[\s-]/g, '')}`;
    });

    document.querySelectorAll('a[href*="wa.me"]').forEach(el => {
      try {
        const u = new URL(el.href);
        const textVal = u.searchParams.get('text');
        el.href = `https://wa.me/${cleanWa}${textVal ? '?text=' + encodeURIComponent(textVal) : ''}`;
      } catch (e) {
        el.href = `https://wa.me/${cleanWa}`;
      }
      el.setAttribute('title', `تواصل مباشر عبر الواتساب (${phone})`);
    });

    // 5. Contact Email
    const email = contact.adminEmail || settings.adminEmail || 'majarracommunity@gmail.com';
    document.querySelectorAll('[data-setting="adminEmail"]').forEach(el => {
      el.textContent = email;
    });

    document.querySelectorAll('a[href^="mailto:"]').forEach(el => {
      el.href = `mailto:${email}`;
      el.setAttribute('title', `إرسال بريد إلكتروني (${email})`);
    });

    // 6. Social Links (Instagram / Facebook / Telegram)
    const insta = contact.instagramUrl || settings.adminInstagram || '';
    if (insta) {
      document.querySelectorAll('a[href*="instagram.com"], [data-setting="instagramUrl"]').forEach(el => {
        el.href = insta;
      });
    }

    const fb = contact.facebookUrl || settings.adminFacebook || '';
    if (fb) {
      document.querySelectorAll('a[href*="facebook.com"], [data-setting="facebookUrl"]').forEach(el => {
        el.href = fb;
      });
    }

    const telegram = contact.telegramUrl || '';
    if (telegram) {
      document.querySelectorAll('a[href*="t.me"], [data-setting="telegramUrl"]').forEach(el => {
        el.href = telegram;
      });
    }

    // 7. Address
    const address = site.addressText || settings.addressText || '';
    if (address) {
      document.querySelectorAll('[data-setting="addressText"]').forEach(el => {
        el.textContent = address;
      });
    }

    const addressUrl = site.addressUrl || settings.addressUrl || '';
    if (addressUrl) {
      document.querySelectorAll('[data-setting="addressUrl"], a[href*="google.com/maps"]').forEach(el => {
        el.href = addressUrl;
      });
    }

    // 8. Working Hours Text
    const workingHoursAr = hours.workingHoursTextAr || settings.workingHoursAr || '';
    if (workingHoursAr) {
      document.querySelectorAll('[data-setting="workingHours"]').forEach(el => {
        el.textContent = workingHoursAr;
      });
    }

    // 9. Real-time Center Status Pill
    const isOpen = Boolean(status.isOpen);
    document.querySelectorAll('[data-setting="centerStatusBadge"]').forEach(el => {
      el.className = `status-badge ${isOpen ? 'status-open' : 'status-closed'}`;
      el.innerHTML = isOpen
        ? `<i class="fa-solid fa-circle" style="color: #10B981; font-size: 8px;"></i> المركز مفتوح الآن`
        : `<i class="fa-solid fa-circle" style="color: #EF4444; font-size: 8px;"></i> المركز مغلق حالياً`;
    });

    // 10. Announcement Banner
    const bannerEl = document.getElementById('announcementBanner') || document.querySelector('.announcement-banner-container');
    if (bannerEl) {
      if (site.announcementEnabled && site.announcementBanner) {
        bannerEl.style.display = 'block';
        const textEl = bannerEl.querySelector('.announcement-text') || bannerEl;
        textEl.textContent = site.announcementBanner;
      } else {
        bannerEl.style.display = 'none';
      }
    }
  }

  // Fetch settings with ETag
  async function fetchSettings(force = false) {
    if (isFetching) return;
    isFetching = true;

    try {
      const headers = {};
      if (!force && currentEtag) {
        headers['If-None-Match'] = currentEtag;
      }

      const res = await fetch('/api/public/settings', {
        headers,
        cache: 'no-cache'
      });

      if (res.status === 304) {
        // Not modified, zero action needed
        isFetching = false;
        return;
      }

      if (res.ok) {
        const data = await res.json();
        const etag = res.headers.get('ETag');
        if (etag) currentEtag = etag;

        const newVersion = Number(data.version) || 0;
        const versionChanged = newVersion !== currentVersion;
        currentVersion = newVersion;

        window.__MAJARRA_SETTINGS__ = data;
        applyGlobalDOMBindings(data);

        if (versionChanged) {
          purgeStaleLocalStorageCaches();
        }

        // Notify custom page listeners
        updateCallbacks.forEach(cb => {
          try { cb(data, versionChanged); } catch (e) { console.warn('Settings listener error:', e); }
        });
      }
    } catch (err) {
      console.warn('MajarraSettingsSync fetch warning:', err);
    } finally {
      isFetching = false;
    }
  }

  // Initialize Server-Sent Events (SSE) Stream
  function initSSE() {
    if (!('EventSource' in window)) {
      startPolling();
      return;
    }

    if (sseInstance) {
      try { sseInstance.close(); } catch (e) {}
    }

    try {
      sseInstance = new EventSource('/api/public/settings-stream');

      sseInstance.onopen = () => {
        sseRetryDelay = 1000; // Reset backoff on successful connect
      };

      sseInstance.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const type = payload.type || payload.event;
          if (type === 'connected') {
            const v = Number(payload.version) || 0;
            if (v && v !== currentVersion) {
              fetchSettings();
            }
          } else if (type === 'settings_updated') {
            fetchSettings();
          }
        } catch (e) {}
      };

      sseInstance.onerror = () => {
        try { sseInstance.close(); } catch (e) {}
        sseInstance = null;
        startPolling();

        // Exponential backoff reconnect: 1s, 2s, 4s, 8s, up to max 30s
        setTimeout(() => {
          initSSE();
        }, sseRetryDelay);
        sseRetryDelay = Math.min(sseRetryDelay * 2, 30000);
      };
    } catch (e) {
      startPolling();
    }
  }

  // Polling fallback (30s)
  function startPolling() {
    if (pollingTimer) return;
    pollingTimer = setInterval(() => {
      fetchSettings();
    }, 30000);
  }

  function stopPolling() {
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  // Window unload / pagehide cleanup to free browser HTTP sockets immediately
  function closeSSEStream() {
    if (sseInstance) {
      try { sseInstance.close(); } catch (e) {}
      sseInstance = null;
    }
    stopPolling();
  }
  window.addEventListener('beforeunload', closeSSEStream);
  window.addEventListener('pagehide', closeSSEStream);

  // Tab visibility change listener
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      fetchSettings();
    }
  });

  // Window focus listener
  window.addEventListener('focus', () => {
    fetchSettings();
  });

  // Export Global API
  window.MajarraSettingsSync = {
    fetch: fetchSettings,
    onUpdate: (fn) => {
      if (typeof fn === 'function') {
        updateCallbacks.push(fn);
        if (window.__MAJARRA_SETTINGS__) {
          try { fn(window.__MAJARRA_SETTINGS__, false); } catch (e) {}
        }
      }
    },
    getVersion: () => currentVersion,
    getSettings: () => window.__MAJARRA_SETTINGS__ || null,
    close: closeSSEStream
  };
  window.SettingsClientSync = window.MajarraSettingsSync;

  // Auto-init on script load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      purgeStaleLocalStorageCaches();
      fetchSettings(true);
      initSSE();
    });
  } else {
    purgeStaleLocalStorageCaches();
    fetchSettings(true);
    initSSE();
  }
})();
