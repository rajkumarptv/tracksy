const { query } = require('../db');

// Validates a category link for a transaction/budget.
// Returns an error message, or null when the link is fine (or there is none).
//  - the category must belong to the user (or be a default)
//  - its type must match the entry type ('both' matches anything)
const checkCategory = async (userId, categoryId, entryType) => {
  if (!categoryId) return null;
  let rows;
  try {
    ({ rows } = await query(
      'SELECT type FROM categories WHERE id=$1 AND (user_id=$2 OR is_default=true)',
      [categoryId, userId]
    ));
  } catch {
    return 'Invalid category';
  }
  if (!rows.length) return 'Category not found';
  const ct = rows[0].type;
  if (entryType && ct !== 'both' && ct !== entryType) {
    return `This is ${ct === 'income' ? 'an income' : 'an expense'} category and can't be used for ${entryType === 'income' ? 'income' : 'expenses'}`;
  }
  return null;
};

module.exports = { checkCategory };
