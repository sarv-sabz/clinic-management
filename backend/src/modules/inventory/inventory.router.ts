import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, sqlite } from '../../config/database';
import { inventoryItems, inventoryTransactions } from '../../db/schema/inventory';
import { expenses } from '../../db/schema/expenses';
import { eq, and, desc } from 'drizzle-orm';
import { toStandardJalaliDbDate } from '../../utils/dateUtils';
import { sanitizeFreeText } from '../../utils/validation';
import moment from 'jalali-moment';

function getTodayJalaliStr(): string {
  return moment().locale('fa').format('YYYY-MM-DD');
}

const createItemSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, 'نام کالا الزامی است'),
  category: z.string().min(1, 'دسته‌بندی کالا الزامی است'),
  currentStock: z.number().min(0).optional().default(0),
  unit: z.string().min(1).optional().default('عدد'),
  minStockAlert: z.number().min(0).optional().default(5),
  practice: z.enum(['aesthetic', 'dental', 'unified']).optional().default('unified'),
  unitCost: z.number().min(0).optional().default(0),
  active: z.boolean().optional().default(true)
});

const updateItemSchema = createItemSchema.partial();

const recordTransactionSchema = z.object({
  itemId: z.string().min(1, 'شناسه کالا الزامی است'),
  type: z.enum(['in_purchase', 'out_consumption', 'adjustment']),
  quantity: z.number().min(1, 'تعداد باید بزرگتر از صفر باشد'),
  unitPrice: z.number().min(0).optional().default(0),
  date: z.string().optional(),
  recordedBy: z.string().min(1, 'ثبت‌کننده الزامی است'),
  recordAsExpense: z.boolean().optional().default(false),
  expenseCategory: z.string().optional().default('consumables'),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 500))
});

export async function inventoryRouter(fastify: FastifyInstance) {
  // GET /api/inventory/items
  fastify.get('/items', async (request, reply) => {
    try {
      const { category, practice, search, lowStockOnly } = request.query as {
        category?: string;
        practice?: string;
        search?: string;
        lowStockOnly?: string;
      };

      let items = db.select().from(inventoryItems).all();

      if (category && category !== 'all') {
        items = items.filter(i => i.category === category);
      }
      if (practice && practice !== 'unified') {
        items = items.filter(i => i.practice === practice || i.practice === 'unified');
      }
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        items = items.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
      }
      if (lowStockOnly === 'true') {
        items = items.filter(i => i.currentStock <= i.minStockAlert);
      }

      // Sort by low stock status first, then by name
      items.sort((a, b) => {
        const aLow = a.currentStock <= a.minStockAlert ? 0 : 1;
        const bLow = b.currentStock <= b.minStockAlert ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.name.localeCompare(b.name, 'fa');
      });

      return reply.send({
        success: true,
        data: items
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت اقلام انبار'
      });
    }
  });

  // GET /api/inventory/summary
  fastify.get('/summary', async (request, reply) => {
    try {
      const { practice } = request.query as { practice?: string };
      let items = db.select().from(inventoryItems).all();

      if (practice && practice !== 'unified') {
        items = items.filter(i => i.practice === practice || i.practice === 'unified');
      }

      const totalItemsCount = items.length;
      let totalStockUnits = 0;
      let totalStockValue = 0;
      let lowStockCount = 0;
      const lowStockItems: any[] = [];

      for (const item of items) {
        totalStockUnits += item.currentStock;
        totalStockValue += item.currentStock * item.unitCost;
        if (item.currentStock <= item.minStockAlert && item.active) {
          lowStockCount++;
          lowStockItems.push({
            id: item.id,
            name: item.name,
            category: item.category,
            currentStock: item.currentStock,
            minStockAlert: item.minStockAlert,
            unit: item.unit,
            practice: item.practice
          });
        }
      }

      return reply.send({
        success: true,
        data: {
          totalItemsCount,
          totalStockUnits,
          totalStockValue,
          lowStockCount,
          lowStockItems
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در محاسبه خلاصه انبار'
      });
    }
  });

  // POST /api/inventory/items (Create new inventory item)
  fastify.post('/items', async (request, reply) => {
    try {
      const result = createItemSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات کالای انبار معتبر نیست',
          details: result.error.format()
        });
      }

      const data = result.data;
      const id = data.id || `inv-${Date.now()}`;

      db.insert(inventoryItems).values({
        id,
        name: data.name,
        category: data.category,
        currentStock: data.currentStock,
        unit: data.unit,
        minStockAlert: data.minStockAlert,
        practice: data.practice,
        unitCost: data.unitCost,
        active: data.active
      }).run();

      const created = db.select().from(inventoryItems).where(eq(inventoryItems.id, id)).get();

      return reply.status(201).send({
        success: true,
        data: created
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در تعریف کالای جدید در انبار'
      });
    }
  });

  // PUT /api/inventory/items/:id (Update inventory item)
  fastify.put('/items/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const item = db.select().from(inventoryItems).where(eq(inventoryItems.id, id)).get();

      if (!item) {
        return reply.status(404).send({
          success: false,
          error: 'کالای مورد نظر یافت نشد'
        });
      }

      const result = updateItemSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات ویرایش کالا معتبر نیست',
          details: result.error.format()
        });
      }

      db.update(inventoryItems).set(result.data).where(eq(inventoryItems.id, id)).run();
      const updated = db.select().from(inventoryItems).where(eq(inventoryItems.id, id)).get();

      return reply.send({
        success: true,
        data: updated
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ویرایش کالا'
      });
    }
  });

  // GET /api/inventory/transactions
  fastify.get('/transactions', async (request, reply) => {
    try {
      const { itemId, type, practice } = request.query as {
        itemId?: string;
        type?: string;
        practice?: string;
      };

      const allItems = db.select().from(inventoryItems).all();
      const itemsMap = new Map(allItems.map(i => [i.id, i]));

      let txs = db.select().from(inventoryTransactions).all();

      if (itemId) {
        txs = txs.filter(t => t.itemId === itemId);
      }
      if (type) {
        txs = txs.filter(t => t.type === type);
      }
      if (practice && practice !== 'unified') {
        txs = txs.filter(t => {
          const it = itemsMap.get(t.itemId);
          return it?.practice === practice || it?.practice === 'unified';
        });
      }

      const enriched = txs.map(t => {
        const item = itemsMap.get(t.itemId);
        return {
          ...t,
          itemName: item?.name || 'کالای نامشخص',
          itemCategory: item?.category || '-',
          itemUnit: item?.unit || 'عدد',
          itemPractice: item?.practice || 'unified'
        };
      });

      enriched.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

      return reply.send({
        success: true,
        data: enriched
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت گردش انبار'
      });
    }
  });

  // POST /api/inventory/transactions (Record movement: in_purchase, out_consumption, adjustment)
  fastify.post('/transactions', async (request, reply) => {
    try {
      const result = recordTransactionSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات گردش انبار معتبر نیست',
          details: result.error.format()
        });
      }

      const data = result.data;
      const item = db.select().from(inventoryItems).where(eq(inventoryItems.id, data.itemId)).get();

      if (!item) {
        return reply.status(404).send({
          success: false,
          error: 'کالای مورد نظر در انبار یافت نشد'
        });
      }

      const txId = `invtx-${Date.now()}`;
      const todayStr = getTodayJalaliStr();
      const txDate = data.date ? toStandardJalaliDbDate(data.date) : todayStr;
      const unitPrice = data.unitPrice !== undefined ? data.unitPrice : item.unitCost;
      const totalPrice = data.quantity * unitPrice;

      let newStock = item.currentStock;
      if (data.type === 'in_purchase') {
        newStock += data.quantity;
      } else if (data.type === 'out_consumption') {
        if (item.currentStock < data.quantity) {
          return reply.status(400).send({
            success: false,
            error: `موجودی فعلی کالا (${item.currentStock} ${item.unit}) کمتر از مقدار مصرف درخواستی (${data.quantity} ${item.unit}) است.`
          });
        }
        newStock -= data.quantity;
      } else if (data.type === 'adjustment') {
        newStock = data.quantity; // Adjustment sets directly
      }

      let createdExpenseId: string | null = null;

      sqlite.transaction(() => {
        // If purchase and recordAsExpense is requested, create expense record (preventing double counting)
        if (data.type === 'in_purchase' && data.recordAsExpense && totalPrice > 0) {
          createdExpenseId = `exp-inv-${Date.now()}`;
          db.insert(expenses).values({
            id: createdExpenseId,
            title: `خرید اقلام انبار: ${item.name} (${data.quantity} ${item.unit})`,
            category: data.expenseCategory || 'consumables',
            amount: totalPrice,
            date: txDate,
            practice: item.practice,
            recordedBy: data.recordedBy,
            description: `فاکتور خرید کالا و شارژ انبار - ${data.notes || ''}`,
            receiptNumber: item.name
          }).run();
        }

        // Insert inventory transaction
        db.insert(inventoryTransactions).values({
          id: txId,
          itemId: data.itemId,
          type: data.type,
          quantity: data.quantity,
          unitPrice,
          totalPrice,
          date: txDate,
          recordedBy: data.recordedBy,
          expenseId: createdExpenseId,
          notes: data.notes || null,
          createdAt: todayStr
        }).run();

        // Update item stock and latest unitCost if provided
        db.update(inventoryItems).set({
          currentStock: newStock,
          unitCost: unitPrice > 0 ? unitPrice : item.unitCost
        }).where(eq(inventoryItems.id, data.itemId)).run();
      })();

      const updatedItem = db.select().from(inventoryItems).where(eq(inventoryItems.id, data.itemId)).get();

      return reply.status(201).send({
        success: true,
        data: {
          transactionId: txId,
          item: updatedItem,
          newStock,
          expenseId: createdExpenseId
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت گردش کالا'
      });
    }
  });
}
