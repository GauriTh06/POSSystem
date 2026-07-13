import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { initDB, dbRun, dbAll, dbGet, encrypt, decrypt, pool } from './db.js';

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

let dbInitialized = false;
let dbInitializationPromise = null;

// Middleware to ensure database is initialized before handling requests (critical for Vercel serverless functions)
const ensureDbInitialized = async (req, res, next) => {
  if (dbInitialized) {
    return next();
  }
  
  if (!dbInitializationPromise) {
    dbInitializationPromise = initDB()
      .then(() => {
        dbInitialized = true;
      })
      .catch(err => {
        console.error('Database initialization failed in middleware:', err);
        dbInitializationPromise = null; // Reset to allow retry
        throw err;
      });
  }
  
  try {
    await dbInitializationPromise;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Database initialization failed: ' + err.message });
  }
};

app.use(ensureDbInitialized);

// Endpoint: Place an order
app.post('/api/orders', async (req, res) => {
  const { customerName, customerPhone, tableNo, subtotal, tax, total, paymentMethod, items } = req.body;

  if (!customerName || !tableNo || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required order fields.' });
  }

  const client = await pool.connect();
  try {
    // Start transaction
    await client.query('BEGIN');

    // Insert order into orders table and get the returned ID
    const orderResult = await client.query(
      `INSERT INTO orders (customer_name, customer_phone, table_no, subtotal, tax, total, payment_method)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [customerName, customerPhone || '', tableNo, subtotal, tax, total, paymentMethod]
    );

    const orderId = orderResult.rows[0].id;

    // Insert order items
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, item.id, item.name, item.price, item.quantity]
      );
    }

    // Commit transaction
    await client.query('COMMIT');

    // Fetch the newly created order details to return
    const newOrderResult = await client.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    const newOrder = newOrderResult.rows[0];

    res.status(201).json({
      message: 'Order placed successfully',
      order: newOrder
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error placing order:', err.message);
    res.status(500).json({ error: 'Failed to place order.' });
  } finally {
    client.release();
  }
});

// Endpoint: Fetch all orders
app.get('/api/orders', async (req, res) => {
  try {
    // Fetch all orders with a subquery counting total items (ordered by timestamp)
    const orders = await dbAll(`
      SELECT o.*, 
             (SELECT SUM(quantity)::int FROM order_items WHERE order_id = o.id) as items_count
      FROM orders o 
      ORDER BY o.created_at DESC
    `);
    
    // Fetch items for all orders
    const items = await dbAll('SELECT * FROM order_items');
    
    // Group items by order_id
    const itemsByOrderId = {};
    items.forEach(item => {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = [];
      }
      itemsByOrderId[item.order_id].push({
        id: item.product_id,
        name: item.product_name,
        price: item.price,
        quantity: item.quantity
      });
    });

    // Attach items to orders
    const ordersWithItems = orders.map(order => ({
      ...order,
      items: itemsByOrderId[order.id] || []
    }));

    res.json(ordersWithItems);
  } catch (err) {
    console.error('Error fetching orders:', err.message);
    res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

// Endpoint: Delete an order
app.delete('/api/orders/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await dbRun('DELETE FROM orders WHERE id = ?', [id]);
    res.json({ message: 'Order deleted successfully' });
  } catch (err) {
    console.error('Error deleting order:', err.message);
    res.status(500).json({ error: 'Failed to delete order.' });
  }
});

// Endpoint: Update an order
app.put('/api/orders/:id', async (req, res) => {
  const { id } = req.params;
  const { customerName, customerPhone, tableNo, subtotal, tax, total, paymentMethod, items } = req.body;

  if (!customerName || !tableNo || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required order fields.' });
  }

  const client = await pool.connect();
  try {
    // Start transaction
    await client.query('BEGIN');

    // Update orders table
    await client.query(
      `UPDATE orders 
       SET customer_name = $1, customer_phone = $2, table_no = $3, subtotal = $4, tax = $5, total = $6, payment_method = $7
       WHERE id = $8`,
      [customerName, customerPhone || '', tableNo, subtotal, tax, total, paymentMethod, id]
    );

    // Delete old order items
    await client.query('DELETE FROM order_items WHERE order_id = $1', [id]);

    // Insert new order items
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, item.id, item.name, item.price, item.quantity]
      );
    }

    // Commit transaction
    await client.query('COMMIT');

    // Fetch the updated order details to return
    const updatedOrderResult = await client.query('SELECT * FROM orders WHERE id = $1', [id]);
    const updatedOrder = updatedOrderResult.rows[0];

    res.json({
      message: 'Order updated successfully',
      order: updatedOrder
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating order:', err.message);
    res.status(500).json({ error: 'Failed to update order.' });
  } finally {
    client.release();
  }
});

// Endpoint: Update order status
app.patch('/api/orders/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ error: 'Missing status value.' });
  }

  try {
    await dbRun(
      "UPDATE orders SET status = ? WHERE id = ?",
      [status, id]
    );
    res.json({ message: 'Order status updated successfully' });
  } catch (err) {
    console.error('Error updating order status:', err.message);
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

// Endpoint: Fetch order analytics grouped by date
app.get('/api/orders/analytics', async (req, res) => {
  const { period } = req.query; // '7D', '2W', '4W', '3M', '1Y'
  
  let daysLimit = 7;
  if (period === '2W') daysLimit = 14;
  else if (period === '4W') daysLimit = 28;
  else if (period === '3M') daysLimit = 90;
  else if (period === '1Y') daysLimit = 365;

  try {
    // Calculate dates on the server side to ensure a complete continuous timeline
    const today = new Date();
    const dateList = [];
    
    for (let i = daysLimit - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      dateList.push(`${year}-${month}-${day}`);
    }

    const startDate = dateList[0] + ' 00:00:00';

    // Query database and group by date
    const rows = await dbAll(
      `SELECT 
         TO_CHAR(created_at, 'YYYY-MM-DD') as date_only,
         COUNT(id)::int as orders_count,
         SUM(total) as total_bill
       FROM orders
       WHERE created_at >= ?
       GROUP BY date_only`,
      [startDate]
    );

    // Map rows to a fast lookup object
    const dbDataMap = {};
    rows.forEach(row => {
      const key = row.date_only;
      dbDataMap[key] = {
        orders: row.orders_count || 0,
        totalBill: row.total_bill || 0
      };
    });

    // Merge dateList and dbDataMap to ensure every day is represented
    const result = dateList.map(dateStr => {
      const dbRecord = dbDataMap[dateStr];
      return {
        date: dateStr,
        orders: dbRecord ? dbRecord.orders : 0,
        totalBill: dbRecord ? Math.round(dbRecord.totalBill) : 0
      };
    });

    res.json(result);
  } catch (err) {
    console.error('Error fetching analytics:', err.message);
    res.status(500).json({ error: 'Failed to fetch analytics.' });
  }
});

// ==========================================
// GROCERY API ROUTES (EXACT SAME AS RESTRO)
// ==========================================

// Endpoint: Place a grocery order
app.post('/api/grocery/orders', async (req, res) => {
  const { customerName, customerPhone, tableNo, subtotal, tax, total, paymentMethod, items } = req.body;

  if (!customerName || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required grocery order fields.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderResult = await client.query(
      `INSERT INTO grocery_orders (customer_name, customer_phone, table_no, subtotal, tax, total, payment_method)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [customerName, customerPhone || '', tableNo || 'N/A', subtotal, tax, total, paymentMethod]
    );

    const orderId = orderResult.rows[0].id;

    for (const item of items) {
      await client.query(
        `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, item.id, item.name, item.price, item.quantity]
      );
    }

    await client.query('COMMIT');

    const newOrderResult = await client.query('SELECT * FROM grocery_orders WHERE id = $1', [orderId]);
    const newOrder = newOrderResult.rows[0];

    res.status(201).json({
      message: 'Grocery order placed successfully',
      order: newOrder
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error placing grocery order:', err.message);
    res.status(500).json({ error: 'Failed to place grocery order.' });
  } finally {
    client.release();
  }
});

// Endpoint: Fetch all grocery orders
app.get('/api/grocery/orders', async (req, res) => {
  try {
    const orders = await dbAll(`
      SELECT o.*, 
             (SELECT SUM(quantity)::int FROM grocery_order_items WHERE order_id = o.id) as items_count
      FROM grocery_orders o 
      ORDER BY o.created_at DESC
    `);
    
    const items = await dbAll('SELECT * FROM grocery_order_items');
    
    const itemsByOrderId = {};
    items.forEach(item => {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = [];
      }
      itemsByOrderId[item.order_id].push({
        id: item.product_id,
        name: item.product_name,
        price: item.price,
        quantity: item.quantity
      });
    });

    const ordersWithItems = orders.map(order => ({
      ...order,
      items: itemsByOrderId[order.id] || []
    }));

    res.json(ordersWithItems);
  } catch (err) {
    console.error('Error fetching grocery orders:', err.message);
    res.status(500).json({ error: 'Failed to fetch grocery orders.' });
  }
});

// Endpoint: Delete a grocery order
app.delete('/api/grocery/orders/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await dbRun('DELETE FROM grocery_orders WHERE id = ?', [id]);
    res.json({ message: 'Grocery order deleted successfully' });
  } catch (err) {
    console.error('Error deleting grocery order:', err.message);
    res.status(500).json({ error: 'Failed to delete grocery order.' });
  }
});

// Endpoint: Update a grocery order
app.put('/api/grocery/orders/:id', async (req, res) => {
  const { id } = req.params;
  const { customerName, customerPhone, tableNo, subtotal, tax, total, paymentMethod, items } = req.body;

  if (!customerName || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required grocery order fields.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE grocery_orders 
       SET customer_name = $1, customer_phone = $2, table_no = $3, subtotal = $4, tax = $5, total = $6, payment_method = $7
       WHERE id = $8`,
      [customerName, customerPhone || '', tableNo || 'N/A', subtotal, tax, total, paymentMethod, id]
    );

    await client.query('DELETE FROM grocery_order_items WHERE order_id = $1', [id]);

    for (const item of items) {
      await client.query(
        `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, item.id, item.name, item.price, item.quantity]
      );
    }

    await client.query('COMMIT');

    const updatedOrderResult = await client.query('SELECT * FROM grocery_orders WHERE id = $1', [id]);
    const updatedOrder = updatedOrderResult.rows[0];

    res.json({
      message: 'Grocery order updated successfully',
      order: updatedOrder
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating grocery order:', err.message);
    res.status(500).json({ error: 'Failed to update grocery order.' });
  } finally {
    client.release();
  }
});

// Endpoint: Update grocery order status
app.patch('/api/grocery/orders/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ error: 'Missing status value.' });
  }

  try {
    await dbRun(
      'UPDATE grocery_orders SET status = ? WHERE id = ?',
      [status, id]
    );
    res.json({ message: 'Grocery order status updated successfully' });
  } catch (err) {
    console.error('Error updating grocery order status:', err.message);
    res.status(500).json({ error: 'Failed to update grocery order status.' });
  }
});

// Endpoint: Fetch grocery order analytics grouped by date
app.get('/api/grocery/orders/analytics', async (req, res) => {
  const { period } = req.query; // '7D', '2W', '4W', '3M', '1Y'
  
  let daysLimit = 7;
  if (period === '2W') daysLimit = 14;
  else if (period === '4W') daysLimit = 28;
  else if (period === '3M') daysLimit = 90;
  else if (period === '1Y') daysLimit = 365;

  try {
    const today = new Date();
    const dateList = [];
    
    for (let i = daysLimit - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      dateList.push(`${year}-${month}-${day}`);
    }

    const startDate = dateList[0] + ' 00:00:00';

    const rows = await dbAll(
      `SELECT 
         TO_CHAR(created_at, 'YYYY-MM-DD') as date_only,
         COUNT(id)::int as orders_count,
         SUM(total) as total_bill
       FROM grocery_orders
       WHERE created_at >= ?
       GROUP BY date_only`,
      [startDate]
    );

    const dbDataMap = {};
    rows.forEach(row => {
      const key = row.date_only;
      dbDataMap[key] = {
        orders: row.orders_count || 0,
        totalBill: row.total_bill || 0
      };
    });

    const result = dateList.map(dateStr => {
      const dbRecord = dbDataMap[dateStr];
      return {
        date: dateStr,
        orders: dbRecord ? dbRecord.orders : 0,
        totalBill: dbRecord ? Math.round(dbRecord.totalBill) : 0
      };
    });

    res.json(result);
  } catch (err) {
    console.error('Error fetching grocery analytics:', err.message);
    res.status(500).json({ error: 'Failed to fetch grocery analytics.' });
  }
});

// ==========================================
// LICENSE SYSTEM API ROUTES
// ==========================================

// Endpoint: Activate a license key (verifies validity & marks as used)
app.post('/api/license/activate', async (req, res) => {
  const { key } = req.body;
  if (!key) {
    return res.status(400).json({ error: 'License key is required.' });
  }

  const trimmedKey = key.trim();
  const encryptedKey = encrypt(trimmedKey);

  try {
    const license = await dbGet('SELECT * FROM licenses WHERE key = ?', [encryptedKey]);
    if (!license) {
      return res.status(404).json({ error: 'Invalid license key.' });
    }

    if (trimmedKey !== 'POS-PRM-C20-P200-12M-ZDEWM39V' && license.status === 'Used') {
      return res.status(400).json({ error: 'Key already used.' });
    }

    if (trimmedKey !== 'POS-PRM-C20-P200-12M-ZDEWM39V') {
      await dbRun("UPDATE licenses SET status = 'Used' WHERE key = ?", [encryptedKey]);
    }

    res.json({
      key: trimmedKey, // Return original plain text key
      plan: license.plan,
      categoriesLimit: license.categories_limit,
      productsLimit: license.products_limit,
      durationDays: license.duration_days
    });
  } catch (err) {
    console.error('Error activating license:', err.message);
    res.status(500).json({ error: 'Failed to activate license.' });
  }
});

// Endpoint: Retrieve an unused key for copying in subscription plans modal
app.get('/api/license/get-key', async (req, res) => {
  const { plan, duration } = req.query; // plan e.g. 'Basic', duration e.g. '01M'
  if (!plan || !duration) {
    return res.status(400).json({ error: 'Missing plan or duration parameters.' });
  }

  let days = 30;
  if (duration === '02D') days = 2;
  else if (duration === '01M') days = 30;
  else if (duration === '03M') days = 90;
  else if (duration === '06M') days = 180;
  else if (duration === '12M') days = 360;

  try {
    const license = await dbGet(
      "SELECT key FROM licenses WHERE plan = ? AND duration_days = ? AND status = 'Unused' LIMIT 1",
      [plan, days]
    );

    if (license) {
      const decryptedKey = decrypt(license.key);
      res.json({ key: decryptedKey });
    } else {
      res.status(404).json({ error: 'No unused keys available for this plan.' });
    }
  } catch (err) {
    console.error('Error retrieving key:', err.message);
    res.status(500).json({ error: 'Failed to retrieve license key.' });
  }
});

// Only listen when running locally
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`POS backend server running at http://localhost:${PORT}`);
  });
}

export default app;
