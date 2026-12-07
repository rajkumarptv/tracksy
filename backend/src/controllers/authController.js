const { query } = require('../db');

// GET /api/auth/me
const getMe = async (req, res) => {
  try {
    const result = await query(
      'SELECT id, first_name, last_name, email, currency, language, avatar_url, whatsapp_phone, is_premium, premium_expires_at, oauth_provider, is_admin, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/auth/profile
const updateProfile = async (req, res) => {
  try {
    const { first_name, last_name, currency, language } = req.body;
    const result = await query(`
      UPDATE users SET first_name=COALESCE($1, first_name), last_name=COALESCE($2, last_name),
        currency=COALESCE($3, currency), language=COALESCE($4, language), updated_at=NOW()
      WHERE id=$5
      RETURNING id, first_name, last_name, email, currency, language
    `, [first_name || null, last_name || null, currency || null, language || null, req.user.userId]);
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/auth/notification-preferences
const getNotificationPrefs = async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM notification_preferences WHERE user_id=$1',
      [req.user.userId]
    );
    if (!result.rows.length) {
      // create defaults if missing
      const ins = await query(
        'INSERT INTO notification_preferences (user_id) VALUES ($1) RETURNING *',
        [req.user.userId]
      );
      return res.json({ success: true, data: ins.rows[0] });
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/auth/notification-preferences
const updateNotificationPrefs = async (req, res) => {
  try {
    const { transaction_alerts, budget_warnings, weekly_summary, goal_milestones } = req.body;
    const result = await query(`
      INSERT INTO notification_preferences (user_id, transaction_alerts, budget_warnings, weekly_summary, goal_milestones)
      VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (user_id) DO UPDATE
        SET transaction_alerts=$2, budget_warnings=$3, weekly_summary=$4, goal_milestones=$5
      RETURNING *
    `, [req.user.userId, transaction_alerts, budget_warnings, weekly_summary, goal_milestones]);
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getMe, updateProfile, getNotificationPrefs, updateNotificationPrefs };
