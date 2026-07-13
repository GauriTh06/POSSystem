import pg from 'pg';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const { Pool } = pg;

const __dirname = dirname(fileURLToPath(import.meta.url));

const ALGORITHM = 'aes-256-cbc';
const SECRET_KEY = crypto.scryptSync('RestroPOSSecretKey123!', 'salt', 32);
const IV = Buffer.alloc(16, 0); // Fixed IV for deterministic local encryption

export const encrypt = (text) => {
  const cipher = crypto.createCipheriv(ALGORITHM, SECRET_KEY, IV);
  let encrypted = cipher.update(text.trim(), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
};

export const decrypt = (encryptedText) => {
  const decipher = crypto.createDecipheriv(ALGORITHM, SECRET_KEY, IV);
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn('WARNING: DATABASE_URL is not set. PostgreSQL queries will fail.');
}

// PostgreSQL Connection Pool
export const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false // Required for Neon serverless connections
  }
});

// Helper function to convert SQLite '?' placeholders to PostgreSQL '$1', '$2', etc.
function convertPlaceholders(sql) {
  let index = 1;
  return sql.replace(/\?/g, () => `$${index++}`);
}

// Helper functions wrapping Pool queries to match sqlite3 API
export const dbRun = async (sql, params = []) => {
  const trimmed = sql.trim().toUpperCase();
  // Ignore SQLite-specific commands that are irrelevant/syntax errors in PostgreSQL
  if (trimmed.startsWith('PRAGMA') || 
      trimmed === 'BEGIN TRANSACTION' || 
      trimmed === 'BEGIN' || 
      trimmed === 'COMMIT' || 
      trimmed === 'ROLLBACK') {
    return {};
  }
  
  const pgSql = convertPlaceholders(sql);
  const res = await pool.query(pgSql, params);
  
  return {
    lastID: res.rows[0]?.id || null,
    changes: res.rowCount
  };
};

export const dbGet = async (sql, params = []) => {
  const pgSql = convertPlaceholders(sql);
  const res = await pool.query(pgSql, params);
  return res.rows[0];
};

export const dbAll = async (sql, params = []) => {
  const pgSql = convertPlaceholders(sql);
  const res = await pool.query(pgSql, params);
  return res.rows;
};

export const dbExec = async (sql) => {
  const pgSql = convertPlaceholders(sql);
  await pool.query(pgSql);
};

// Initialize Tables
export const initDB = async () => {
  // ==================== LICENSING SYSTEM ====================
  // Create licenses table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS licenses (
      key TEXT PRIMARY KEY,
      plan TEXT NOT NULL,
      categories_limit INTEGER NOT NULL,
      products_limit INTEGER NOT NULL,
      duration_days INTEGER NOT NULL,
      status TEXT DEFAULT 'Unused'
    )
  `);

  // Seed licenses table from keys.txt if it is empty
  const licensesCount = await dbGet('SELECT COUNT(*)::int as count FROM licenses');
  if (licensesCount.count === 0) {
    console.log('Seeding licenses table from keys.txt...');
    try {
      const keysPath = join(__dirname, 'keys.txt');
      if (fs.existsSync(keysPath)) {
        const fileContent = fs.readFileSync(keysPath, 'utf8');
        const lines = fileContent.split(/\r?\n/);
        const regex = /^POS-(TRL|BSC|RST|PRM)-C(\d{2})-P(\d{3,4})-(\d{2})(D|M)-([A-Z0-9]{8})$/;
        
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const match = regex.exec(trimmed);
            if (match) {
              const [_, planCode, catLimit, prodLimit, durVal, durUnit, suffix] = match;
              
              let planName = 'Trial';
              if (planCode === 'BSC') planName = 'Basic';
              else if (planCode === 'RST') planName = 'Restaurant';
              else if (planCode === 'PRM') planName = 'Premium';
              
              const categories = parseInt(catLimit, 10);
              const products = parseInt(prodLimit, 10);
              const durationValue = parseInt(durVal, 10);
              
              let durationDays = durationValue;
              if (durUnit === 'M') {
                durationDays = durationValue * 30;
              }
              
              const encryptedKey = encrypt(trimmed);
              await client.query(
                `INSERT INTO licenses (key, plan, categories_limit, products_limit, duration_days, status)
                 VALUES ($1, $2, $3, $4, $5, 'Unused')
                 ON CONFLICT (key) DO NOTHING`,
                [encryptedKey, planName, categories, products, durationDays]
              );
            }
          }
          await client.query('COMMIT');
          console.log('Licenses table successfully seeded!');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
        
        // Securely delete keys.txt after successful seeding
        try {
          fs.unlinkSync(keysPath);
          console.log('keys.txt securely deleted from the workspace.');
        } catch (delErr) {
          console.error('Error deleting keys.txt:', delErr.message);
        }
      } else {
        console.warn('keys.txt not found at:', keysPath);
      }
    } catch (err) {
      console.error('Failed to seed licenses:', err.message);
    }
  }

  // ==================== RESTAURANT TABLES ====================
  // Create Orders table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      table_no TEXT NOT NULL,
      subtotal DOUBLE PRECISION NOT NULL,
      tax DOUBLE PRECISION NOT NULL,
      total DOUBLE PRECISION NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT DEFAULT 'Completed',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Run migrations to add columns if they don't exist
  try {
    await dbRun('ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_phone TEXT');
  } catch (err) {
    // Ignore error
  }

  try {
    await dbRun("ALTER TABLE orders ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Completed'");
  } catch (err) {
    // Ignore error
  }

  // Create Order Items table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      price DOUBLE PRECISION NOT NULL,
      quantity INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    )
  `);

  // ==================== GROCERY TABLES ====================
  // Create Grocery Orders table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS grocery_orders (
      id SERIAL PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      table_no TEXT NOT NULL,
      subtotal DOUBLE PRECISION NOT NULL,
      tax DOUBLE PRECISION NOT NULL,
      total DOUBLE PRECISION NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT DEFAULT 'Completed',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Run migrations to add columns if they don't exist
  try {
    await dbRun('ALTER TABLE grocery_orders ADD COLUMN IF NOT EXISTS customer_phone TEXT');
  } catch (err) {
    // Ignore error
  }

  try {
    await dbRun("ALTER TABLE grocery_orders ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Completed'");
  } catch (err) {
    // Ignore error
  }

  // Create Grocery Order Items table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS grocery_order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      price DOUBLE PRECISION NOT NULL,
      quantity DOUBLE PRECISION NOT NULL,
      FOREIGN KEY (order_id) REFERENCES grocery_orders(id) ON DELETE CASCADE
    )
  `);

  // Seed historical grocery orders if database is empty
  const groceryOrdersCount = await dbGet('SELECT COUNT(*)::int as count FROM grocery_orders');
  if (groceryOrdersCount.count === 0) {
    console.log('Seeding initial grocery orders...');
    const today = new Date();
    
    // Seed 28 days of historical data so all periods work
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 28; i >= 0; i--) {
        const orderDate = new Date();
        orderDate.setDate(today.getDate() - i);
        const dateStr = orderDate.toISOString().split('T')[0];
        
        // Order 1 (Cash)
        const order1Result = await client.query(
          `INSERT INTO grocery_orders (customer_name, customer_phone, table_no, subtotal, tax, total, payment_method, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          ['Rahul Sharma', '9876500001', 'N/A', 480, 24, 504, 'Cash', 'Completed', `${dateStr} 11:30:00`]
        );
        const order1Id = order1Result.rows[0].id;
        await client.query(
          `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order1Id, 'g1', 'Basmati Rice Premium', 220, 2]
        );
        await client.query(
          `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order1Id, 'g3', 'Amul Butter block', 40, 1]
        );

        // Order 2 (Card)
        const order2Result = await client.query(
          `INSERT INTO grocery_orders (customer_name, customer_phone, table_no, subtotal, tax, total, payment_method, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          ['Priya Patel', '9876500002', 'N/A', 140, 7, 147, 'Card', 'Completed', `${dateStr} 15:45:00`]
        );
        const order2Id = order2Result.rows[0].id;
        await client.query(
          `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order2Id, 'g4', 'Organic Roma Tomatoes', 60, 2]
        );
        await client.query(
          `INSERT INTO grocery_order_items (order_id, product_id, product_name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order2Id, 'g5', 'Coca-Cola 1.25L', 20, 1]
        );
      }
      await client.query('COMMIT');
      console.log('Grocery orders table successfully seeded!');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Failed to seed grocery orders:', err.message);
    } finally {
      client.release();
    }
  }

  console.log('PostgreSQL database tables initialized successfully.');
};
