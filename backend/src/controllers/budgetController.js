const { query } = require('../db');
const { parseAmount } = require('../utils/validate');
const { checkCategory } = require('../utils/categoryCheck');

// GET /api/budgets
const getAll = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { month, year } = req.query;
    const now = new Date();
    const pm = parseInt(month);
    const m = pm >= 1 && pm <= 12 ? pm : now.getMonth() + 1;
    const y = parseInt(year) || now.getFullYear();
    const iso = d => d.toISOString().slice(0, 10);
    const monthStart = `${y}-${String(m).padStart(2,'0')}-01`;
    const monthEnd = m === 12 ? `${y+1}-01-01` : `${y}-${String(m+1).padStart(2,'0')}-01`;
    // weekly budgets track the current Mon–Sun week; yearly budgets the whole selected year
    const wk = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    wk.setUTCDate(wk.getUTCDate() - ((wk.getUTCDay() + 6) % 7));
    const weekStart = iso(wk);
    wk.setUTCDate(wk.getUTCDate() + 7);
    const weekEnd = iso(wk);
    const yearStart = `${y}-01-01`;
    const yearEnd = `${y+1}-01-01`;

    const result = await query(`
      SELECT b.*, c.name AS category_name, c.emoji AS category_emoji,
        COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.user_id=b.user_id AND t.category_id=b.category_id
            AND t.type=COALESCE(b.type,'expense') AND t.status='completed'
            AND t.transaction_date >= (CASE b.period WHEN 'weekly' THEN $4::date WHEN 'yearly' THEN $6::date ELSE $2::date END)
            AND t.transaction_date <  (CASE b.period WHEN 'weekly' THEN $5::date WHEN 'yearly' THEN $7::date ELSE $3::date END)
        ), 0) AS spent
      FROM budgets b
      LEFT JOIN categories c ON b.category_id = c.id
      WHERE b.user_id = $1
      ORDER BY b.created_at
    `, [userId, monthStart, monthEnd, weekStart, weekEnd, yearStart, yearEnd]);

    res.json({ success: true, data: result.rows.map(b => ({
      ...b,
      spent: parseFloat(b.spent),
      amount: parseFloat(b.amount),
      remaining: parseFloat(b.amount) - parseFloat(b.spent),
      percentage: b.amount > 0 ? Math.min(100, (parseFloat(b.spent) / parseFloat(b.amount)) * 100).toFixed(1) : 0
    })) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/budgets
const create = async (req, res) => {
  try {
    const { category_id, name, amount, period, start_date, emoji, color, type } = req.body;
    if (parseAmount(amount) === null) {
      return res.status(400).json({ success: false, message: 'Please enter a valid amount' });
    }
    const catErr = await checkCategory(req.user.userId, category_id, type === 'income' ? 'income' : 'expense');
    if (catErr) return res.status(400).json({ success: false, message: catErr });
    const result = await query(`
      INSERT INTO budgets (user_id, category_id, name, amount, period, start_date, emoji, color, type)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *
    `, [
      req.user.userId,
      category_id || null,
      name || 'Budget',
      parseFloat(amount),
      period || 'monthly',
      start_date || new Date().toISOString().slice(0, 8) + '01',
      emoji || '📌',
      color || '#6c5ce7',
      type === 'income' ? 'income' : 'expense',
    ]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/budgets/:id
const update = async (req, res) => {
  try {
    const { name, amount, emoji, color, category_id, type, period, start_date } = req.body;
    if (parseAmount(amount) === null) {
      return res.status(400).json({ success: false, message: 'Please enter a valid amount' });
    }
    // category_id: omitted => keep current; '' / null => unlink; value => link
    const hasCategory = Object.prototype.hasOwnProperty.call(req.body, 'category_id');
    if (hasCategory && category_id) {
      let bType = type;
      if (!bType) {
        const cur = await query('SELECT type FROM budgets WHERE id=$1 AND user_id=$2', [req.params.id, req.user.userId]);
        bType = cur.rows[0]?.type;
      }
      const catErr = await checkCategory(req.user.userId, category_id, bType === 'income' ? 'income' : 'expense');
      if (catErr) return res.status(400).json({ success: false, message: catErr });
    }
    const result = await query(`
      UPDATE budgets SET name=$1, amount=$2, emoji=$3, color=$4,
        category_id = CASE WHEN $7::boolean THEN $8::uuid ELSE category_id END,
        type = COALESCE($9, type),
        period = COALESCE($10, period),
        start_date = COALESCE($11::date, start_date),
        updated_at=NOW()
      WHERE id=$5 AND user_id=$6 RETURNING *
    `, [name || 'Budget', parseFloat(amount), emoji || '📌', color || '#6c5ce7', req.params.id, req.user.userId,
        hasCategory, category_id || null, type ? (type === 'income' ? 'income' : 'expense') : null,
        ['weekly','monthly','yearly'].includes(period) ? period : null, start_date || null]);
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Budget not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/budgets/:id
const remove = async (req, res) => {
  try {
    const result = await query('DELETE FROM budgets WHERE id=$1 AND user_id=$2 RETURNING id', [req.params.id, req.user.userId]);
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Budget not found' });
    res.json({ success: true, message: 'Budget deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getAll, create, update, remove };
