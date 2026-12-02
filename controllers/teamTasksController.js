/* ==========================================================================
   MAJARRA COMMUNITY CENTER - TEAM TASKS & COORDINATION HUB CONTROLLER
   - Notion-Style Team Tasks Board (CRUD, completion toggle, assignee selection)
   - Live Center Status Bar Mode ('auto' | 'open' | 'closed') synced with Public Bio Hub
   ========================================================================== */

const { dbAll, dbGet, dbRun } = require('../config/database');
const { writeAuditLog } = require('./authController');
const { attachChecklistItems } = require('./monthlyActivitiesController');

function computeLiveCenterStatus(modeStr, opHours) {
  const mode = ['auto', 'open', 'closed'].includes(modeStr) ? modeStr : 'auto';
  const openTime = (opHours && opHours.openTime) ? opHours.openTime : '11:00';
  const closeTime = (opHours && opHours.closeTime) ? opHours.closeTime : '19:00';
  const workingHoursAr = (opHours && (opHours.workingHoursTextAr || opHours.workingHours)) || 'يومياً 11:00 ص - 07:00 م';

  const [openH, openM] = openTime.split(':').map(Number);
  const [closeH, closeM] = closeTime.split(':').map(Number);
  const openMinutes = openH * 60 + (openM || 0);
  const closeMinutes = closeH * 60 + (closeM || 0);

  const nowUTC = new Date();
  const istanbulHours = (nowUTC.getUTCHours() + 3) % 24;
  const istanbulMinutes = nowUTC.getUTCMinutes();
  const totalMinutes = istanbulHours * 60 + istanbulMinutes;
  const isAutoOpen = totalMinutes >= openMinutes && totalMinutes < closeMinutes;

  let isOpen = isAutoOpen;
  if (mode === 'open') isOpen = true;
  else if (mode === 'closed') isOpen = false;

  return {
    mode,
    isOpen,
    isAutoOpen,
    labelAr: isOpen ? 'مفتوح الآن' : 'مغلق حالياً',
    workingHoursAr
  };
}

// GET /api/admin/team-tasks
exports.getTeamTasksDashboard = async (req, res, next) => {
  try {
    // 1. Live Center Status Mode
    const statusRow = await dbGet(`SELECT value FROM settings WHERE key = 'center_status_mode'`);
    const statusMode = statusRow && statusRow.value ? String(statusRow.value).trim() : 'auto';
    const opHoursRow = await dbGet(`SELECT value FROM settings WHERE key = 'operating_hours'`);
    let opHours = null;
    if (opHoursRow && opHoursRow.value) {
      try { opHours = JSON.parse(opHoursRow.value); } catch (e) {}
    }
    const centerStatus = computeLiveCenterStatus(statusMode, opHours);

    // 2. Team Members for Assignee Select Dropdown (ONLY real working accounts)
    const usersRows = await dbAll(
      `SELECT id, name, email, role FROM admin_users WHERE is_active = 1 ORDER BY id ASC`
    );
    const teamMembers = (usersRows || [])
      .filter((u) => String(u.email || '').toLowerCase().trim() !== 'nur.beik1237@gmail.com')
      .map((u) => {
        let cleanName = String(u.name || '').trim();
        if (cleanName.includes('(')) {
          cleanName = cleanName.split('(')[0].trim();
        }
        return {
          id: u.id,
          name: cleanName || (u.email ? u.email.split('@')[0] : 'عضو فريق'),
          email: u.email,
          role: u.role
        };
      });

    // 3. Direct Team Tasks
    const tasksRows = await dbAll(
      `SELECT * FROM team_tasks ORDER BY is_completed ASC, id DESC`
    );
    const directTasks = (tasksRows || []).map((t) => ({
      id: String(t.id),
      raw_id: t.id,
      activity_id: null,
      source: 'team_task',
      task_text: t.task_text,
      assignee_name: t.assignee_name || 'الجميع',
      assignee_email: t.assignee_email || 'all',
      creator_name: t.creator_name || 'الإدارة',
      creator_email: t.creator_email || '',
      is_completed: Boolean(t.is_completed),
      priority: t.priority || 'normal',
      due_date: t.due_date || null,
      category: t.category || 'general',
      created_at: t.created_at,
      activity_title: null,
      month_key: null
    }));

    // 4. Monthly Activity Prep Items (Two-Way Unified Sync)
    const actItemsRows = await dbAll(
      `SELECT 
         mi.id,
         mi.activity_id,
         mi.item_text,
         mi.assignee_name,
         mi.is_completed,
         mi.created_at,
         mi.priority,
         mi.due_date,
         ma.title as activity_title,
         ma.month_key,
         ma.responsible_name as activity_responsible
       FROM monthly_activity_items mi
       JOIN monthly_activities ma ON ma.id = mi.activity_id
       ORDER BY mi.is_completed ASC, mi.id DESC`
    );

    const activityTasks = (actItemsRows || []).map((item) => {
      const aName = String(item.assignee_name || '').trim();
      let aEmail = '';
      if (aName) {
        const matched = teamMembers.find(
          (m) => m.name.toLowerCase() === aName.toLowerCase() ||
                 m.name.toLowerCase().includes(aName.toLowerCase()) ||
                 aName.toLowerCase().includes(m.name.toLowerCase())
        );
        if (matched) aEmail = matched.email;
      }

      return {
        id: `act_${item.activity_id}_${item.id}`,
        raw_id: item.id,
        activity_id: item.activity_id,
        source: 'activity_item',
        task_text: item.item_text,
        assignee_name: aName || 'غير محدد',
        assignee_email: aEmail,
        creator_name: item.activity_responsible || 'خطة الأنشطة',
        creator_email: '',
        is_completed: Boolean(item.is_completed),
        priority: item.priority || 'normal',
        due_date: item.due_date || null,
        category: 'activity',
        created_at: item.created_at,
        activity_title: item.activity_title,
        month_key: item.month_key
      };
    });

    const tasks = [...directTasks, ...activityTasks];
    tasks.sort((a, b) => {
      if (a.is_completed !== b.is_completed) {
        return a.is_completed ? 1 : -1;
      }
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      if (timeA !== timeB) return timeB - timeA;
      return String(b.id).localeCompare(String(a.id));
    });

    res.json({
      success: true,
      centerStatus,
      teamMembers,
      tasks
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/team-tasks/center-status
exports.updateCenterStatusMode = async (req, res, next) => {
  try {
    const { mode } = req.body || {};
    if (!['auto', 'open', 'closed'].includes(mode)) {
      return res.status(400).json({
        success: false,
        message: 'وضع الحالة غير صالح (auto | open | closed)'
      });
    }

    await dbRun(
      `INSERT INTO settings (key, value) VALUES ('center_status_mode', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [mode]
    );

    const opHoursRow = await dbGet(`SELECT value FROM settings WHERE key = 'operating_hours'`);
    let opHours = null;
    if (opHoursRow && opHoursRow.value) {
      try { opHours = JSON.parse(opHoursRow.value); } catch (e) {}
    }
    const centerStatus = computeLiveCenterStatus(mode, opHours);

    await writeAuditLog({
      actorEmail: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'superadmin',
      action: 'CENTER_STATUS_CHANGED',
      targetEmail: mode,
      details: { mode, isOpen: centerStatus.isOpen },
      ip: req.ip || '127.0.0.1'
    });

    res.json({
      success: true,
      message: 'تم تحديث حالة المركز في صفحة البايو العامة فوراً',
      centerStatus
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/admin/team-tasks
exports.createTeamTask = async (req, res, next) => {
  try {
    const { task_text, assignee_name, assignee_email, creator_name, activity_id, priority, due_date, category } = req.body || {};

    if (!task_text || !String(task_text).trim()) {
      return res.status(400).json({
        success: false,
        message: 'يرجى كتابة نص المهمة أو الملاحظة'
      });
    }

    const userEmail = req.user ? req.user.email : '';
    let resolvedCreatorName = String(creator_name || '').trim();
    if (!resolvedCreatorName && userEmail) {
      const uRow = await dbGet(`SELECT name FROM admin_users WHERE LOWER(email) = LOWER(?)`, [userEmail]);
      if (uRow && uRow.name) {
        resolvedCreatorName = uRow.name.split('(')[0].trim();
      }
    }
    if (!resolvedCreatorName || resolvedCreatorName === 'منشئ النظام' || resolvedCreatorName === 'منشئ النظام (حساب خفي)') {
      resolvedCreatorName = userEmail === 'nur.beik1237@gmail.com' ? 'إدارة المركز' : (userEmail ? userEmail.split('@')[0] : 'الإدارة');
    }

    const cleanAssigneeName = String(assignee_name || 'الجميع').trim() || 'الجميع';
    const cleanAssigneeEmail = String(assignee_email || 'all').trim() || 'all';
    const cleanPriority = ['urgent', 'medium', 'normal', 'low'].includes(priority) ? priority : 'normal';
    const cleanDueDate = due_date ? String(due_date).trim() : null;
    const cleanCategory = category ? String(category).trim() : 'general';

    // 1. If activity_id is provided, attach to that monthly activity
    if (activity_id && !isNaN(Number(activity_id)) && Number(activity_id) > 0) {
      const actId = Number(activity_id);
      const actRow = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [actId]);
      if (actRow) {
        const maxSort = await dbGet(`SELECT MAX(sort_order) as m FROM monthly_activity_items WHERE activity_id = ?`, [actId]);
        const nextSort = (maxSort && maxSort.m ? maxSort.m : 0) + 1;
        const itemAssignee = cleanAssigneeName === 'الجميع' ? '' : cleanAssigneeName;

        const insertRes = await dbRun(
          `INSERT INTO monthly_activity_items (activity_id, item_text, assignee_name, is_completed, sort_order, priority, due_date)
           VALUES (?, ?, ?, 0, ?, ?, ?)`,
          [actId, String(task_text).trim(), itemAssignee, nextSort, cleanPriority, cleanDueDate]
        );

        const updatedActRow = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [actId]);
        const [updatedActivity] = updatedActRow ? await attachChecklistItems([updatedActRow]) : [null];

        return res.status(201).json({
          success: true,
          activity: updatedActivity,
          task: {
            id: `act_${actId}_${insertRes.id}`,
            raw_id: insertRes.id,
            activity_id: actId,
            source: 'activity_item',
            task_text: String(task_text).trim(),
            assignee_name: itemAssignee || 'غير محدد',
            assignee_email: cleanAssigneeEmail,
            creator_name: updatedActRow.responsible_name || resolvedCreatorName,
            creator_email: userEmail,
            is_completed: false,
            priority: cleanPriority,
            due_date: cleanDueDate,
            category: 'activity',
            created_at: new Date().toISOString(),
            activity_title: updatedActRow.title,
            month_key: updatedActRow.month_key
          }
        });
      }
    }

    // 2. Direct General Team Task
    const insertRes = await dbRun(
      `INSERT INTO team_tasks (task_text, assignee_name, assignee_email, creator_name, creator_email, is_completed, priority, due_date, category)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [String(task_text).trim(), cleanAssigneeName, cleanAssigneeEmail, resolvedCreatorName, userEmail, cleanPriority, cleanDueDate, cleanCategory]
    );

    const created = await dbGet(`SELECT * FROM team_tasks WHERE id = ?`, [insertRes.id]);

    res.status(201).json({
      success: true,
      task: {
        id: String(created.id),
        raw_id: created.id,
        activity_id: null,
        source: 'team_task',
        task_text: created.task_text,
        assignee_name: created.assignee_name,
        assignee_email: created.assignee_email,
        creator_name: created.creator_name,
        creator_email: created.creator_email,
        is_completed: Boolean(created.is_completed),
        priority: created.priority || 'normal',
        due_date: created.due_date || null,
        category: created.category || 'general',
        created_at: created.created_at,
        activity_title: null,
        month_key: null
      }
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/team-tasks/:id
exports.updateTeamTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_completed, task_text, assignee_name, assignee_email, priority, due_date, category, source, activity_id } = req.body || {};

    // 1. Support updating activity prep items
    if (String(id).startsWith('act_') || source === 'activity_item') {
      let actId = activity_id;
      let itemId = id;
      if (String(id).startsWith('act_')) {
        const parts = String(id).split('_');
        actId = parts[1];
        itemId = parts[2];
      }

      const existingItem = await dbGet(
        `SELECT * FROM monthly_activity_items WHERE id = ? AND activity_id = ?`,
        [itemId, actId]
      );
      if (!existingItem) {
        return res.status(404).json({ success: false, message: 'التزام النشاط غير موجود' });
      }

      const nextCompleted = is_completed !== undefined ? (is_completed ? 1 : 0) : existingItem.is_completed;
      const nextText = task_text !== undefined && String(task_text).trim() ? String(task_text).trim() : existingItem.item_text;
      const nextAssignee = assignee_name !== undefined ? String(assignee_name).trim() : (existingItem.assignee_name || '');
      const nextPriority = priority !== undefined ? String(priority).trim() : (existingItem.priority || 'normal');
      const nextDueDate = due_date !== undefined ? (due_date ? String(due_date).trim() : null) : (existingItem.due_date || null);

      await dbRun(
        `UPDATE monthly_activity_items
         SET is_completed = ?, item_text = ?, assignee_name = ?, priority = ?, due_date = ?
         WHERE id = ? AND activity_id = ?`,
        [nextCompleted, nextText, nextAssignee, nextPriority, nextDueDate, itemId, actId]
      );

      const updatedItem = await dbGet(
        `SELECT mi.*, ma.title as activity_title, ma.month_key, ma.responsible_name as activity_responsible
         FROM monthly_activity_items mi
         JOIN monthly_activities ma ON ma.id = mi.activity_id
         WHERE mi.id = ?`,
        [itemId]
      );

      const updatedActRow = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [actId]);
      const [updatedActivity] = updatedActRow ? await attachChecklistItems([updatedActRow]) : [null];

      return res.json({
        success: true,
        activity: updatedActivity,
        task: {
          id: `act_${actId}_${itemId}`,
          raw_id: Number(itemId),
          activity_id: Number(actId),
          source: 'activity_item',
          task_text: updatedItem.item_text,
          assignee_name: updatedItem.assignee_name || 'غير محدد',
          assignee_email: '',
          creator_name: updatedItem.activity_responsible || 'خطة الأنشطة',
          creator_email: '',
          is_completed: Boolean(updatedItem.is_completed),
          priority: updatedItem.priority || 'normal',
          due_date: updatedItem.due_date || null,
          category: 'activity',
          created_at: updatedItem.created_at,
          activity_title: updatedItem.activity_title,
          month_key: updatedItem.month_key
        }
      });
    }

    // 2. Direct team task
    const existing = await dbGet(`SELECT * FROM team_tasks WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'المهمة غير موجودة' });
    }

    const nextCompleted = is_completed !== undefined ? (is_completed ? 1 : 0) : existing.is_completed;
    const nextText = task_text !== undefined && String(task_text).trim() ? String(task_text).trim() : existing.task_text;
    const nextAssigneeName = assignee_name !== undefined ? String(assignee_name).trim() : existing.assignee_name;
    const nextAssigneeEmail = assignee_email !== undefined ? String(assignee_email).trim() : existing.assignee_email;
    const nextPriority = priority !== undefined ? String(priority).trim() : (existing.priority || 'normal');
    const nextDueDate = due_date !== undefined ? (due_date ? String(due_date).trim() : null) : (existing.due_date || null);
    const nextCategory = category !== undefined ? String(category).trim() : (existing.category || 'general');

    await dbRun(
      `UPDATE team_tasks
       SET is_completed = ?,
           task_text = ?,
           assignee_name = ?,
           assignee_email = ?,
           priority = ?,
           due_date = ?,
           category = ?,
           completed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE id = ?`,
      [nextCompleted, nextText, nextAssigneeName, nextAssigneeEmail, nextPriority, nextDueDate, nextCategory, nextCompleted, id]
    );

    const updated = await dbGet(`SELECT * FROM team_tasks WHERE id = ?`, [id]);

    res.json({
      success: true,
      task: {
        id: String(updated.id),
        raw_id: updated.id,
        activity_id: null,
        source: 'team_task',
        task_text: updated.task_text,
        assignee_name: updated.assignee_name,
        assignee_email: updated.assignee_email,
        creator_name: updated.creator_name,
        creator_email: updated.creator_email,
        is_completed: Boolean(updated.is_completed),
        priority: updated.priority || 'normal',
        due_date: updated.due_date || null,
        category: updated.category || 'general',
        created_at: updated.created_at,
        activity_title: null,
        month_key: null
      }
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/team-tasks/:id
exports.deleteTeamTask = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (String(id).startsWith('act_')) {
      const parts = String(id).split('_');
      const actId = parts[1];
      const itemId = parts[2];
      await dbRun(`DELETE FROM monthly_activity_items WHERE id = ? AND activity_id = ?`, [itemId, actId]);
      const updatedActRow = await dbGet(`SELECT * FROM monthly_activities WHERE id = ?`, [actId]);
      const [updatedActivity] = updatedActRow ? await attachChecklistItems([updatedActRow]) : [null];
      return res.json({
        success: true,
        activity: updatedActivity,
        message: 'تم حذف الالتزام من النشاط بنجاح'
      });
    }

    await dbRun(`DELETE FROM team_tasks WHERE id = ?`, [id]);
    res.json({
      success: true,
      message: 'تم حذف المهمة بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/team-tasks/completed/all
exports.clearCompletedTeamTasks = async (req, res, next) => {
  try {
    await dbRun(`DELETE FROM team_tasks WHERE is_completed = 1`);
    await dbRun(`DELETE FROM monthly_activity_items WHERE is_completed = 1`);
    res.json({
      success: true,
      message: 'تم مسح كافة المهام المكتملة بنجاح'
    });
  } catch (err) {
    next(err);
  }
};

