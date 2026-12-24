import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { expenses } from './expenses';

export const inventoryItems = sqliteTable('inventory_items', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'ژل و فیلر' | 'بوتاکس' | 'مواد ترمیمی دندان' | 'مصرفی و بهداشتی' | 'تجهیزات و ابزار'
  currentStock: integer('current_stock').notNull().default(0),
  unit: text('unit').notNull().default('عدد'), // 'عدد' | 'ویال' | 'سرنگ' | 'بسته' | 'جعبه'
  minStockAlert: integer('min_stock_alert').notNull().default(5),
  practice: text('practice').notNull().default('unified'), // 'aesthetic' | 'dental' | 'unified'
  unitCost: integer('unit_cost').notNull().default(0), // In Tomans
  active: integer('active', { mode: 'boolean' }).notNull().default(true)
});

export const inventoryTransactions = sqliteTable('inventory_transactions', {
  id: text('id').primaryKey(),
  itemId: text('item_id').notNull().references(() => inventoryItems.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'in_purchase' | 'out_consumption' | 'adjustment'
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull().default(0), // In Tomans
  totalPrice: integer('total_price').notNull().default(0), // In Tomans
  date: text('date').notNull(), // Jalali YYYY-MM-DD
  recordedBy: text('recorded_by').notNull(),
  expenseId: text('expense_id').references(() => expenses.id),
  notes: text('notes'),
  createdAt: text('created_at').notNull() // Jalali YYYY-MM-DD
});
