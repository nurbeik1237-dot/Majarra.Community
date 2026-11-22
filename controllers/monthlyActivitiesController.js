/* ==========================================================================
   MAJARRA COMMUNITY CENTER - MONTHLY ACTIVITIES & PREP CHECKLIST CONTROLLER
   - Full CRUD for Monthly Activities (month_key, title, responsible_name, tentative_date, suggested_hall, notes)
   - Full-Page Checklist Builder & Interactive Execution View (supports item assignee_name, is_completed)
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { writeAuditLog } = require('./authController');

async function attachChecklistItems(activities) {
  if (!activities || activities.length === 0) return [];
  const ids = activities.map((a) => a.id);
  const placeholders = ids.map(() => '?').join(',');
  const allItems = await dbAll(
    `SELECT * FROM monthly_activity_items WHERE activity_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
    ids
  );

  const itemsByActivity = {};
  (allItems || []).forEach((item) => {
    if (!itemsByActivity[item.activity_id]) itemsByActivity[item.activity_id] = [];
    itemsByActivity[item.activity_id].push({
      id: item.id,
      activity_id: item.activity_id,
      item_text: item.item_text,
      assignee_name: item.assignee_name || '',
      is_completed: Boolean(item.is_completed),
      sort_order: item.sort_order,
      created_at: item.created_at
    });
  });

  return activities.map((act) => {
    const items = itemsByActivity[act.id] || [];
    const totalItems = items.length;
    const completedItems = items.filter((i) => i.is_completed).length;
    return {
      ...act,
      items,
      totalItems,
      completedItems
    };
  });
}

async function syncActivityItemsList(activityId, rawItems) {
  if (!Array.isArray(rawItems)) return;
  await dbRun(`DELETE FROM monthly_activity_items WHERE activity_id = ?`, [activityId]);
  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    if (!entry) continue;
    const text = typeof entry === 'string' ? entry.trim() : String(entry.item_text || '').trim();
    if (!text) continue;
    const assignee = typeof entry === 'object' && entry.assignee_name ? String(entry.assignee_name).trim() : '';
    const isCompleted = typeof entry === 'object' && entry.is_completed ? 1 : 0;
    await dbRun(
      `INSERT INTO monthly_activity_items (activity_id, item_text, assignee_name, is_completed, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [activityId, text, assignee, isCompleted, i + 1]
    );
  }
}

// GET /api/admin/monthly-activities?month=YYYY-MM
exports.getMonthlyActivities = async (req, res, next) => {
  try {
    const { month } = req.query;
    let sql = `SELECT * FROM monthly_activities`;
    const params = [];

    if (month && month !== 'all') {
      sql += ` WHERE month_key = ?`;
      params.push(String(month).trim());
    }

    sql += ` ORDER BY id DESC`;
    const rows = await dbAll(sql, params);
    const activities = await attachChecklistItems(rows);

    // Also return active team members for the responsible/assignee dropdowns (ONLY real working accounts)
    const usersRows = await dbAll(
      `SELECT id, name, email, role FROM admin_users WHERE is_active = 1 ORDER BY id ASC`
    );
    const teamMembers = (usersRows || [])
      .filter((u) => String(u.email || '').toLowerCase().trim() !== 'nur.beik1237@gmail.com')
      .map((u) => {
        let cleanName = String(u.name || '').trim();
        if (cleanName.includes('(')) cleanName = cleanName.split('(')[0].trim();
        return { id: u.id, name: cleanName || (u.email ? u.email.split('@')[0] : 'عضو فريق'), email: u.email, role: u.role };
      });

    res.json({
      success: true,
      count: activities.length,
      activities,
      teamMembers
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/monthly-activities/:id
exports.getMonthlyActivityById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    if (!row) {
      return res.status(404).json({ success: false, message: 'النشاط غير موجود' });
    }
    const [activity] = await attachChecklistItems([row]);
    res.json({ success: true, activity });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/monthly-activities
exports.createMonthlyActivity = async (req, res, next) => {
  try {
    const { month_key, title, responsible_name, tentative_date, suggested_hall, notes, initial_items, items } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال اسم النشاط / الفعالية'
      });
    }

    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cleanMonth = (month_key && String(month_key).trim()) || defaultMonth;

    const result = await dbRun(
      `INSERT INTO monthly_activities (month_key, title, responsible_name, tentative_date, suggested_hall, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        cleanMonth,
        String(title).trim(),
        String(responsible_name || '').trim(),
        String(tentative_date || '').trim(),
        String(suggested_hall || '').trim(),
        String(notes || '').trim()
      ]
    );

    const itemsPayload = Array.isArray(items) ? items : (Array.isArray(initial_items) ? initial_items : []);
    if (itemsPayload.length > 0) {
      await syncActivityItemsList(result.id, itemsPayload);
    }

    const row = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [result.id]);
    const [activity] = await attachChecklistItems([row]);

    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'MONTHLY_ACTIVITY_CREATED',
      targetEmail: String(result.id),
      details: { id: result.id, title: activity.title, month_key: cleanMonth, itemsCount: activity.totalItems },
      ip: req.ip || '127.0.0.1'
    });

    res.status(201).json({
      success: true,
      message: 'تم حفظ النشاط والالتزامات في الخطة الشهرية بنجاح',
      activity
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/monthly-activities/:id
exports.updateMonthlyActivity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { month_key, title, responsible_name, tentative_date, suggested_hall, notes, items, initial_items } = req.body || {};

    const existing = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'النشاط غير موجود' });
    }

    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'اسم النشاط مطلوب' });
    }

    await dbRun(
      `UPDATE monthly_activities
       SET month_key = ?,
           title = ?,
           responsible_name = ?,
           tentative_date = ?,
           suggested_hall = ?,
           notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        month_key !== undefined ? String(month_key).trim() : existing.month_key,
        title !== undefined ? String(title).trim() : existing.title,
        responsible_name !== undefined ? String(responsible_name).trim() : existing.responsible_name,
        tentative_date !== undefined ? String(tentative_date).trim() : existing.tentative_date,
        suggested_hall !== undefined ? String(suggested_hall).trim() : existing.suggested_hall,
        notes !== undefined ? String(notes).trim() : existing.notes,
        id
      ]
    );

    const itemsPayload = Array.isArray(items) ? items : (Array.isArray(initial_items) ? initial_items : null);
    if (itemsPayload !== null) {
      await syncActivityItemsList(id, itemsPayload);
    }

    const updated = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    const [activity] = await attachChecklistItems([updated]);

    res.json({
      success: true,
      message: 'تم تحديث بيانات النشاط والالتزامات بنجاح',
      activity
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/monthly-activities/:id
exports.deleteMonthlyActivity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'النشاط غير موجود' });
    }

    await dbRun(`DELETE FROM monthly_activity_items WHERE activity_id = ?`, [id]);
    await dbRun(`DELETE FROM monthly_activities WHERE id = ?`, [id]);

    res.json({
      success: true,
      message: 'تم حذف النشاط وجميع التزاماته بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/monthly-activities/:id/items - Add a prep checklist item
exports.addChecklistItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { item_text, assignee_name } = req.body || {};

    if (!item_text || !String(item_text).trim()) {
      return res.status(400).json({ success: false, message: 'يرجى كتابة نص الالتزام أو المهمة' });
    }

    const existing = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'النشاط غير موجود' });
    }

    const maxOrderRow = await dbGet(
      `SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM monthly_activity_items WHERE activity_id = ?`,
      [id]
    );
    const nextOrder = (maxOrderRow ? maxOrderRow.maxOrder : 0) + 1;

    const insertRes = await dbRun(
      `INSERT INTO monthly_activity_items (activity_id, item_text, assignee_name, is_completed, sort_order)
       VALUES (?, ?, ?, 0, ?)`,
      [id, String(item_text).trim(), String(assignee_name || '').trim(), nextOrder]
    );

    const updated = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    const [activity] = await attachChecklistItems([updated]);

    res.status(201).json({
      success: true,
      itemId: insertRes.id,
      activity
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/monthly-activities/:id/items/:itemId - Toggle or edit a checklist item
exports.updateChecklistItem = async (req, res, next) => {
  try {
    const { id, itemId } = req.params;
    const { is_completed, item_text, assignee_name } = req.body || {};

    const item = await dbGet(
      `SELECT * FROM monthly_activity_items WHERE id = ? AND activity_id = ?`,
      [itemId, id]
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'البند غير موجود' });
    }

    const newCompleted = is_completed !== undefined ? (is_completed ? 1 : 0) : item.is_completed;
    const newText = item_text !== undefined && String(item_text).trim() ? String(item_text).trim() : item.item_text;
    const newAssignee = assignee_name !== undefined ? String(assignee_name).trim() : (item.assignee_name || '');

    await dbRun(
      `UPDATE monthly_activity_items SET is_completed = ?, item_text = ?, assignee_name = ? WHERE id = ? AND activity_id = ?`,
      [newCompleted, newText, newAssignee, itemId, id]
    );

    const updated = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    const [activity] = await attachChecklistItems([updated]);

    res.json({
      success: true,
      activity
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/monthly-activities/:id/items/:itemId
exports.deleteChecklistItem = async (req, res, next) => {
  try {
    const { id, itemId } = req.params;
    await dbRun(`DELETE FROM monthly_activity_items WHERE id = ? AND activity_id = ?`, [itemId, id]);

    const updated = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [id]);
    const [activity] = updated ? await attachChecklistItems([updated]) : [null];

    res.json({
      success: true,
      activity
    });
  } catch (err) {
    next(err);
  }
};

exports.attachChecklistItems = attachChecklistItems;
