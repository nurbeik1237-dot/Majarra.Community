/* ==========================================================================
   MAJARRA COMMUNITY CENTER - BOOKING CONFLICT ENGINE
   - Hall collision normalization (Full Center vs Individual Halls)
   - Time intervals overlap detection (HH:MM)
   - Date range overlap detection (YYYY-MM-DD)
   ========================================================================== */

function normalizeHall(h) {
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

function doHallsConflict(hallA, hallB) {
  const normA = normalizeHall(hallA);
  const normB = normalizeHall(hallB);
  if (!normA || !normB) return false;

  // "المركز كلياً" (The Entire Center) reserves ALL halls & facilities:
  // It conflicts with ANY booking in any hall, and vice versa!
  if (normA === 'full' || normB === 'full') {
    return true;
  }

  // Individual halls only conflict if they are the exact same hall
  return normA === normB;
}

function parseTimeToMinutes(t) {
  if (!t) return 0;
  const parts = String(t).split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function doTimesOverlap(startA, endA, startB, endB, bufferMinutes = 0) {
  const sA = parseTimeToMinutes(startA);
  const eA = parseTimeToMinutes(endA) + (bufferMinutes || 0);
  const sB = parseTimeToMinutes(startB);
  const eB = parseTimeToMinutes(endB) + (bufferMinutes || 0);
  // Interval overlap: startA < endB && endA > startB
  return (sA < eB && eA > sB);
}

function doDatesOverlap(startDateA, endDateA, startDateB, endDateB) {
  const sA = startDateA;
  const eA = endDateA || startDateA;
  const sB = startDateB;
  const eB = endDateB || startDateB;
  return (sA <= eB && eA >= sB);
}

function isBookingConflict(bookingA, bookingB, options = {}) {
  if (!bookingA || !bookingB) return false;
  if (String(bookingA.id) === String(bookingB.id)) return false;

  if (!doDatesOverlap(bookingA.startDate, bookingA.endDate, bookingB.startDate, bookingB.endDate)) {
    return false;
  }
  const buffer = options.bufferMinutes || bookingA.bufferMinutes || bookingB.bufferMinutes || 0;
  if (!doTimesOverlap(bookingA.startTime, bookingA.endTime, bookingB.startTime, bookingB.endTime, buffer)) {
    return false;
  }
  return doHallsConflict(bookingA.hallName, bookingB.hallName);
}

function findBookingConflict(targetBooking, allBookings, options = {}) {
  const excludeId = options.excludeId || (targetBooking ? targetBooking.id : null);
  const onlyAccepted = options.onlyAccepted !== false;

  return allBookings.find(b => {
    if (excludeId && String(b.id) === String(excludeId)) return false;
    if (onlyAccepted && typeof b.status !== 'undefined' && b.status !== 'accepted') return false;
    if (!onlyAccepted && b.status === 'rejected') return false;
    return isBookingConflict(targetBooking, b, options);
  });
}

module.exports = {
  normalizeHall,
  doHallsConflict,
  parseTimeToMinutes,
  doTimesOverlap,
  doDatesOverlap,
  isBookingConflict,
  findBookingConflict
};
