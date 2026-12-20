require('dotenv').config();
const jwt = require('jsonwebtoken');
const { initRedis, getCache, setCache, invalidateCache } = require('./redisClient');
const { initRabbitMQ, publishReservationEvent } = require('./rabbitClient');
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const MOTORCYCLES_CACHE_KEY = 'motorcycles:all';
const JWT_SECRET = process.env.JWT_SECRET || 'catarmanmoto-dev-secret-change-in-prod';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

function signAuthToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ message: 'Missing authorization token' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(403).json({ message: 'Invalid or expired JWT token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient role permissions' });
    }
    return next();
  };
}

const useSsl =
  process.env.DB_SSL === 'true' ||
  (process.env.DB_HOST && process.env.DB_HOST.includes('tidbcloud.com'));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 4000,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '241122',
  database: process.env.DB_NAME || 'catarman_moto_db',
  ...(useSsl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
  waitForConnections: true,
  connectionLimit: 10,
});

const DEFAULT_MOTORCYCLES = [
  [
    'Honda Click 160', '742-ABC', 'Honda', 'scooter', '160 cc power', '2024',
    450.0, 'Available', '/motorcycles/honda-click-160.jpg',
    'GPS-CMR-001', 'Online', 12.498900, 124.637700, 'Catarman Town Proper, Northern Samar',
  ],
  [
    'Yamaha NMAX 155', '819-DEF', 'Yamaha', 'maxi-scooter', '155 cc power', '2024',
    900.0, 'Available', '/motorcycles/yamaha-nmax.jpg',
    'GPS-CMR-002', 'Online', 12.509400, 124.664700, 'UEP University Town, Catarman',
  ],
  [
    'Honda XR 150 CC Trail', '504-GHI', 'Honda', 'sport', '149 cc power', '2024',
    650.0, 'Available', '/motorcycles/honda-xr.jpg',
    'GPS-CMR-003', 'Online', 12.494500, 124.646200, 'Brgy. Dalakit, Catarman, Northern Samar',
  ],
  [
    'Kawasaki Ninja 250 SL', '928-JKL', 'Kawasaki', 'sport', '250 cc power', '2024',
    1000.0, 'Available', '/motorcycles/kawasaki-ninja.jpg',
    'GPS-CMR-004', 'Online', 12.502400, 124.635800, 'Catarman Airport Road, Northern Samar',
  ],
  [
    'Honda Click 125i', '361-MNO', 'Honda', 'scooter', '125 cc power', '2024',
    450.0, 'Available', '/motorcycles/honda-click-125i.jpg',
    'GPS-CMR-005', 'Online', 12.487200, 124.639100, 'Brgy. Macagtas, Catarman, Northern Samar',
  ],
  [
    'Yamaha YBR 125', '675-PQR', 'Yamaha', 'motorcycles', '125 cc power', '2024',
    700.0, 'Available', '/motorcycles/yamaha-ybr-125.jpg',
    'GPS-CMR-006', 'Online', 12.497600, 124.635200, 'Catarman Public Market Hub, Northern Samar',
  ],
];

async function ensureUsersTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        phone VARCHAR(40) DEFAULT '',
        address VARCHAR(255) DEFAULT '',
        date_of_birth VARCHAR(30) DEFAULT '',
        age INT DEFAULT NULL,
        id_mode VARCHAR(100) DEFAULT '',
        id_type VARCHAR(100) DEFAULT '',
        license_number VARCHAR(80) DEFAULT '',
        restriction_code VARCHAR(80) DEFAULT '',
        id_expiry_date VARCHAR(30) DEFAULT '',
        verification_status VARCHAR(100) DEFAULT 'Pending',
        password VARCHAR(255) DEFAULT '',
        role VARCHAR(30) DEFAULT 'customer',
        status VARCHAR(30) DEFAULT 'Active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const extraColumns = [
      "ADD COLUMN IF NOT EXISTS address VARCHAR(255) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS date_of_birth VARCHAR(30) DEFAULT ''",
      'ADD COLUMN IF NOT EXISTS age INT DEFAULT NULL',
      "ADD COLUMN IF NOT EXISTS id_mode VARCHAR(100) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS id_type VARCHAR(100) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS license_number VARCHAR(80) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS restriction_code VARCHAR(80) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS id_expiry_date VARCHAR(30) DEFAULT ''",
      "ADD COLUMN IF NOT EXISTS verification_status VARCHAR(100) DEFAULT 'Pending'",
    ];

    for (const colDef of extraColumns) {
      await pool.query(`ALTER TABLE users ${colDef}`).catch(() => {});
    }
  } catch (err) {
    console.warn('Could not ensure users table yet (check DB):', err.message);
  }
}

async function ensureBillingAndReturnTables() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id VARCHAR(50) PRIMARY KEY,
        reservation_id VARCHAR(50) NOT NULL,
        payment_method VARCHAR(30) NOT NULL DEFAULT 'Cash',
        gcash_ref_number VARCHAR(100) NULL,
        gcash_sender_number VARCHAR(30) NULL,
        rental_subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        reservation_fee DECIMAL(10, 2) NOT NULL DEFAULT 150.00,
        security_deposit DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
        total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        verification_status VARCHAR(40) NOT NULL DEFAULT 'Pending Verification',
        verified_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_payments_reservation_id (reservation_id)
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS rental_returns (
        id VARCHAR(50) PRIMARY KEY,
        reservation_id VARCHAR(50) NOT NULL,
        pickup_date VARCHAR(30) NULL,
        pickup_time VARCHAR(30) NULL,
        scheduled_return_date VARCHAR(30) NULL,
        scheduled_return_time VARCHAR(30) NULL,
        actual_return_at TIMESTAMP NULL,
        return_condition VARCHAR(60) NOT NULL DEFAULT 'Pending Return',
        security_deposit DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
        damage_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        additional_charge DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        deposit_status VARCHAR(50) NOT NULL DEFAULT 'Held',
        refund_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        refund_date DATE NULL,
        telemetry_before JSON NULL,
        telemetry_after JSON NULL,
        offenses JSON NULL,
        notes TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_returns_reservation_id (reservation_id)
      )
    `);

    const returnExtraColumns = [
      'ADD COLUMN IF NOT EXISTS security_deposit DECIMAL(10, 2) NOT NULL DEFAULT 500.00',
      'ADD COLUMN IF NOT EXISTS damage_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00',
      'ADD COLUMN IF NOT EXISTS additional_charge DECIMAL(10, 2) NOT NULL DEFAULT 0.00',
      'ADD COLUMN IF NOT EXISTS refund_date DATE NULL',
      'ADD COLUMN IF NOT EXISTS telemetry_before JSON NULL',
      'ADD COLUMN IF NOT EXISTS telemetry_after JSON NULL',
      'ADD COLUMN IF NOT EXISTS offenses JSON NULL',
    ];
    for (const colDef of returnExtraColumns) {
      await pool.query(`ALTER TABLE rental_returns ${colDef}`).catch(() => {});
    }

    const reservationImageColumns = [
      'ADD COLUMN IF NOT EXISTS gcash_screenshot LONGTEXT NULL',
      'ADD COLUMN IF NOT EXISTS id_image LONGTEXT NULL',
    ];
    for (const colDef of reservationImageColumns) {
      await pool.query(`ALTER TABLE reservations ${colDef}`).catch(() => {});
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS reporting (
        report_id INT AUTO_INCREMENT PRIMARY KEY,
        report_title VARCHAR(150) NOT NULL,
        report_type VARCHAR(50) NOT NULL DEFAULT 'Full Summary',
        period_start DATE NULL,
        period_end DATE NULL,
        total_rentals INT NOT NULL DEFAULT 0,
        total_revenue DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        total_deposits_held DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        total_deposits_refunded DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        total_damage_charges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        generated_by VARCHAR(100) NULL,
        reservation_id VARCHAR(50) NULL,
        notes TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } catch (err) {
    console.warn('Could not ensure payments/rental_returns/reporting tables yet:', err.message);
  }
}

async function seedMotorcyclesIfEmpty() {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) AS count FROM motorcycles');
    if (rows[0].count === 0) {
      await pool.query(
        `INSERT INTO motorcycles (
          name, plate_number, brand, category, power, model_year,
          daily_rate, status, image_url, gps_device_id, gps_status,
          last_latitude, last_longitude, last_location_label
        ) VALUES ?`,
        [DEFAULT_MOTORCYCLES]
      );
      console.log('Seeded default motorcycles into catarman_moto_db');
      await invalidateCache(MOTORCYCLES_CACHE_KEY);
    }
  } catch (err) {
    console.warn('Could not seed motorcycles yet (check DB/table):', err.message);
  }
}

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'CatarmanMoto API' });
});

// --- AUTH & USER ENDPOINTS ---

app.post('/api/auth/register', async (req, res) => {
  try {
    const u = req.body;
    const id = u.id || `USR-${Math.floor(100 + Math.random() * 900)}`;
    const fullName = (u.fullName || u.full_name || 'Rider').trim();
    const email = (u.email || '').trim();
    const phone = (u.phone || u.phone_number || '').trim();
    const address = (u.address || '').trim();
    const dateOfBirth = u.dateOfBirth || u.date_of_birth || '';
    const age = u.age ?? null;
    const idMode = u.idMode || u.id_mode || '';
    const idType = u.idType || u.id_type || '';
    const licenseNumber = String(u.licenseNumber || u.license_number || '').trim().toUpperCase();
    const restrictionCode = u.restrictionCode || u.restriction_code || '';
    const idExpiryDate = u.idExpiryDate || u.id_expiry_date || '';
    const verificationStatus =
      u.verificationStatus || u.verification_status || 'Pending Physical ID Check';
    const password = u.password || '';
    const role = u.role || 'customer';

    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    await pool.query(
      `INSERT INTO users (
        id, full_name, email, phone, address, date_of_birth, age,
        id_mode, id_type, license_number, restriction_code, id_expiry_date,
        verification_status, password, role, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')
      ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name),
        phone = VALUES(phone),
        address = VALUES(address),
        date_of_birth = VALUES(date_of_birth),
        age = VALUES(age),
        id_mode = VALUES(id_mode),
        id_type = VALUES(id_type),
        license_number = VALUES(license_number),
        restriction_code = VALUES(restriction_code),
        id_expiry_date = VALUES(id_expiry_date),
        verification_status = VALUES(verification_status),
        password = IF(VALUES(password) <> '', VALUES(password), password)`,
      [
        id, fullName, email, phone, address, dateOfBirth, age,
        idMode, idType, licenseNumber, restrictionCode, idExpiryDate,
        verificationStatus, password, role,
      ]
    );

    const userRecord = {
      id,
      fullName,
      email,
      phone,
      address,
      dateOfBirth,
      age,
      idMode,
      idType,
      licenseNumber,
      restrictionCode,
      idExpiryDate,
      verificationStatus,
      role,
      status: 'Active',
    };

    const token = signAuthToken({ sub: id, email, role });

    res.status(201).json({
      message: 'Account created',
      token,
      tokenType: 'Bearer',
      user: userRecord,
    });
  } catch (err) {
    console.error('POST /api/auth/register error:', err);
    res.status(500).json({ message: 'Failed to register user' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = (req.body.email || '').trim();
    const password = req.body.password || '';

    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const dbUser = rows[0];
    if (dbUser.password && dbUser.password !== password) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const role = dbUser.role || 'customer';
    const token = signAuthToken({
      sub: dbUser.id,
      email: dbUser.email,
      role,
    });

    return res.json({
      token,
      tokenType: 'Bearer',
      user: {
        id: dbUser.id,
        fullName: dbUser.full_name,
        email: dbUser.email,
        phone: dbUser.phone,
        address: dbUser.address,
        dateOfBirth: dbUser.date_of_birth,
        age: dbUser.age,
        idMode: dbUser.id_mode,
        idType: dbUser.id_type,
        licenseNumber: dbUser.license_number,
        restrictionCode: dbUser.restriction_code,
        idExpiryDate: dbUser.id_expiry_date,
        verificationStatus: dbUser.verification_status,
        role,
        status: dbUser.status || 'Active',
      },
    });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    res.status(500).json({ message: 'Login failed' });
  }
});

app.post('/api/auth/admin/login', async (req, res) => {
  try {
    const email = (req.body.email || '').trim();
    const password = req.body.password || '';
    const expectedPassword = process.env.ADMIN_PASSWORD || 'Admin@2026';

    if (password !== expectedPassword) {
      return res.status(401).json({ message: 'Invalid admin email or password.' });
    }

    const adminEmail = email || 'admin@catarmanmoto.ph';
    const token = signAuthToken({
      sub: 'ADMIN-001',
      email: adminEmail,
      role: 'admin',
    });

    res.json({
      adminToken: token,
      token,
      tokenType: 'Bearer',
      user: {
        fullName: 'System Admin',
        email: adminEmail,
        role: 'admin',
      },
    });
  } catch (err) {
    console.error('POST /api/auth/admin/login error:', err);
    res.status(500).json({ message: 'Admin login failed' });
  }
});

app.get('/api/auth/me', verifyToken, (req, res) => {
  res.json({ valid: true, user: req.user });
});

app.get('/api/users', async (req, res) => {
  try {
    const { email } = req.query;
    if (email) {
      const [rows] = await pool.query(
        'SELECT id, full_name, email, phone, address, date_of_birth, age, id_mode, id_type, license_number, restriction_code, id_expiry_date, verification_status, role, status, created_at FROM users WHERE LOWER(email) = LOWER(?)',
        [email]
      );
      return res.json(rows);
    }
    const [rows] = await pool.query(
      'SELECT id, full_name, email, phone, address, date_of_birth, age, id_mode, id_type, license_number, restriction_code, id_expiry_date, verification_status, role, status, created_at FROM users ORDER BY created_at DESC'
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /api/users error:', err);
    res.status(500).json({ error: 'Failed to load users' });
  }
});

app.get('/api/users/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, full_name, email, phone, address, date_of_birth, age, id_mode, id_type, license_number, restriction_code, id_expiry_date, verification_status, role, status, created_at FROM users WHERE id = ? LIMIT 1',
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('GET /api/users/:id error:', err);
    res.status(500).json({ error: 'Failed to load user' });
  }
});

app.patch('/api/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const u = req.body;
    const fields = [];
    const values = [];

    const fullName = u.fullName ?? u.full_name;
    const phone = u.phone ?? u.phone_number;
    const dateOfBirth = u.dateOfBirth ?? u.date_of_birth;
    const idMode = u.idMode ?? u.id_mode;
    const idType = u.idType ?? u.id_type;
    const rawLicense = u.licenseNumber ?? u.license_number;
    const licenseNumber =
      rawLicense !== undefined ? String(rawLicense).trim().toUpperCase() : undefined;
    const restrictionCode = u.restrictionCode ?? u.restriction_code;
    const idExpiryDate = u.idExpiryDate ?? u.id_expiry_date;
    const verificationStatus = u.verificationStatus ?? u.verification_status;

    if (fullName !== undefined) { fields.push('full_name = ?'); values.push(fullName); }
    if (u.email !== undefined) { fields.push('email = ?'); values.push(u.email); }
    if (phone !== undefined) { fields.push('phone = ?'); values.push(phone); }
    if (u.address !== undefined) { fields.push('address = ?'); values.push(u.address); }
    if (u.password) { fields.push('password = ?'); values.push(u.password); }
    if (dateOfBirth !== undefined) { fields.push('date_of_birth = ?'); values.push(dateOfBirth); }
    if (u.age !== undefined) { fields.push('age = ?'); values.push(u.age); }
    if (idMode !== undefined) { fields.push('id_mode = ?'); values.push(idMode); }
    if (idType !== undefined) { fields.push('id_type = ?'); values.push(idType); }
    if (licenseNumber !== undefined) { fields.push('license_number = ?'); values.push(licenseNumber); }
    if (restrictionCode !== undefined) { fields.push('restriction_code = ?'); values.push(restrictionCode); }
    if (idExpiryDate !== undefined) { fields.push('id_expiry_date = ?'); values.push(idExpiryDate); }
    if (verificationStatus !== undefined) { fields.push('verification_status = ?'); values.push(verificationStatus); }

    if (fields.length > 0) {
      values.push(id);
      await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    res.json({ message: 'User updated', id });
  } catch (err) {
    console.error('PATCH /api/users/:id error:', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, message } = req.body;
    console.log('Contact message received:', { name, email, message });
    res.status(201).json({ message: 'Message received' });
  } catch (err) {
    console.error('POST /api/contact error:', err);
    res.status(500).json({ error: 'Failed to submit contact message' });
  }
});

// --- MOTORCYCLE ENDPOINTS ---

app.get('/api/motorcycles', async (req, res) => {
  try {
    const cached = await getCache(MOTORCYCLES_CACHE_KEY);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    const [rows] = await pool.query('SELECT * FROM motorcycles ORDER BY id ASC');
    await setCache(MOTORCYCLES_CACHE_KEY, rows, 120);
    res.set('X-Cache', 'MISS');
    res.json(rows);
  } catch (err) {
    console.error('GET /api/motorcycles error:', err);
    res.status(500).json({ error: 'Failed to load motorcycles' });
  }
});

app.post('/api/motorcycles', async (req, res) => {
  try {
    const b = req.body;
    await pool.query(
      `INSERT INTO motorcycles (
        name, plate_number, brand, category, power, model_year,
        daily_rate, status, image_url, gps_device_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.name,
        b.plateNumber,
        b.brand || 'Honda',
        b.category || 'scooter',
        b.power || '150 cc power',
        b.year || '2024',
        Number(b.price) || 450,
        b.status || 'Available',
        b.image || '/vespa-blue.png',
        b.gpsDeviceId || null,
      ]
    );
    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.status(201).json({ message: 'Motorcycle added' });
  } catch (err) {
    console.error('POST /api/motorcycles error:', err);
    res.status(500).json({ error: 'Failed to add motorcycle' });
  }
});

app.patch('/api/motorcycles/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const b = req.body;
    const fields = [];
    const values = [];

    if (b.name !== undefined) { fields.push('name = ?'); values.push(b.name); }
    if (b.plateNumber !== undefined) { fields.push('plate_number = ?'); values.push(b.plateNumber); }
    if (b.brand !== undefined) { fields.push('brand = ?'); values.push(b.brand); }
    if (b.category !== undefined) { fields.push('category = ?'); values.push(b.category); }
    if (b.power !== undefined) { fields.push('power = ?'); values.push(b.power); }
    if (b.year !== undefined) { fields.push('model_year = ?'); values.push(b.year); }
    if (b.price !== undefined) { fields.push('daily_rate = ?'); values.push(Number(b.price)); }
    if (b.status !== undefined) { fields.push('status = ?'); values.push(b.status); }
    if (b.image !== undefined) { fields.push('image_url = ?'); values.push(b.image); }

    if (fields.length > 0) {
      values.push(id);
      await pool.query(`UPDATE motorcycles SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.json({ message: 'Motorcycle updated', id });
  } catch (err) {
    console.error('PATCH /api/motorcycles/:id error:', err);
    res.status(500).json({ error: 'Failed to update motorcycle' });
  }
});

app.delete('/api/motorcycles/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM motorcycles WHERE id = ?', [req.params.id]);
    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.json({ message: 'Motorcycle deleted' });
  } catch (err) {
    console.error('DELETE /api/motorcycles/:id error:', err);
    res.status(500).json({ error: 'Failed to delete motorcycle' });
  }
});

// --- RESERVATION ENDPOINTS ---

app.post('/api/reservations', verifyToken, async (req, res) => {
  try {
    const r = req.body;
    const gcashScreenshot =
      r.gcashScreenshot ?? r.gcash_screenshot ?? r.receiptImage ?? null;
    const idImage =
      r.idImage ?? r.id_image ?? r.riderDetails?.idImage ?? r.riderDetails?.id_image ?? null;

    await pool.query(
      `INSERT INTO reservations (
        id, customer_name, email, phone, motorcycle_name, plate_number,
        pickup_date, return_date, pickup_time, return_time, days, daily_rate,
        rental_subtotal, reservation_fee, security_deposit, total_amount,
        deposit_status, refund_amount, payment_method, system_ref,
        gcash_ref_number, gcash_sender_number, gcash_screenshot, id_image,
        payment_verification_status, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id,
        r.customerName || r.customer_name,
        r.email || r.customer_email,
        r.phone,
        r.motorcycle || r.motorcycle_name,
        r.plateNumber || r.plate_number,
        r.pickupDate || r.pickup_date,
        r.returnDate || r.return_date,
        r.pickupTime || r.pickup_time,
        r.returnTime || r.return_time,
        r.days,
        r.dailyRate ?? r.daily_rate,
        r.rentalSubtotal ?? r.rental_subtotal,
        r.reservationFee ?? r.reservation_fee,
        r.securityDeposit ?? r.security_deposit,
        r.totalAmount ?? r.total_amount,
        r.depositStatus || r.deposit_status || 'Held',
        r.refundAmount ?? r.refund_amount ?? 0,
        r.paymentMethod || r.payment_method,
        r.systemRef || r.system_ref,
        r.gcashRefNumber || r.gcash_ref_number,
        r.gcashSenderNumber || r.gcash_sender_number || null,
        gcashScreenshot,
        idImage,
        r.paymentVerificationStatus || r.payment_verification_status,
        r.status || 'Pending',
        r.notes || '',
      ]
    );

    const paymentId = `PAY-${r.id}`;
    const returnRecordId = `RET-${r.id}`;
    const depositAmt = Number(r.securityDeposit ?? r.security_deposit ?? 500);

    await pool.query(
      `INSERT IGNORE INTO payments
        (id, reservation_id, payment_method, gcash_ref_number, gcash_sender_number,
         rental_subtotal, reservation_fee, security_deposit, total_amount, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        r.id,
        r.paymentMethod || r.payment_method || 'Cash',
        r.gcashRefNumber || r.gcash_ref_number || null,
        r.gcashSenderNumber || r.gcash_sender_number || null,
        Number(r.rentalSubtotal ?? r.rental_subtotal ?? 0),
        Number(r.reservationFee ?? r.reservation_fee ?? 150),
        depositAmt,
        Number(r.totalAmount ?? r.total_amount ?? 0),
        r.paymentVerificationStatus || r.payment_verification_status || 'Pending Verification',
      ]
    );

    await pool.query(
      `INSERT IGNORE INTO rental_returns
        (id, reservation_id, pickup_date, pickup_time, scheduled_return_date, scheduled_return_time,
         return_condition, security_deposit, deposit_status, refund_amount, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'Awaiting Pickup', ?, ?, ?, ?)`,
      [
        returnRecordId,
        r.id,
        r.pickupDate || r.pickup_date || null,
        r.pickupTime || r.pickup_time || null,
        r.returnDate || r.return_date || null,
        r.returnTime || r.return_time || null,
        depositAmt,
        r.depositStatus || r.deposit_status || 'Held',
        Number(r.refundAmount ?? r.refund_amount ?? 0),
        r.notes || null,
      ]
    );

    await invalidateCache(MOTORCYCLES_CACHE_KEY);

    await publishReservationEvent('reservation.created', {
      reservationId: r.id,
      customerName: r.customerName || r.customer_name,
      email: r.email || r.customer_email,
      motorcycle: r.motorcycle || r.motorcycle_name,
      plateNumber: r.plateNumber || r.plate_number,
      pickupDate: r.pickupDate || r.pickup_date,
      returnDate: r.returnDate || r.return_date,
      totalAmount: r.totalAmount ?? r.total_amount,
      depositAmount: depositAmt,
      paymentMethod: r.paymentMethod || r.payment_method,
      status: r.status || 'Pending',
      simulateFailure: Boolean(r.simulateFailure),
    });

    res.status(201).json({ message: 'Reservation saved to database', id: r.id });
  } catch (err) {
    console.error('POST /api/reservations error:', err);
    res.status(500).json({ error: 'Failed to create reservation' });
  }
});

app.get('/api/reservations', async (req, res) => {
  try {
    const { email } = req.query;
    if (email) {
      const [rows] = await pool.query(
        'SELECT * FROM reservations WHERE LOWER(email) = LOWER(?) ORDER BY created_at DESC',
        [email]
      );
      return res.json(rows);
    }
    const [rows] = await pool.query('SELECT * FROM reservations ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('GET /api/reservations error:', err);
    res.status(500).json({ error: 'Failed to load reservations' });
  }
});

app.patch('/api/reservations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const { status, paymentVerificationStatus, payment_verification_status } = updates;
    const verif = paymentVerificationStatus ?? payment_verification_status;

    if (status && verif) {
      await pool.query(
        'UPDATE reservations SET status = ?, payment_verification_status = ? WHERE id = ?',
        [status, verif, id]
      );
    } else if (status) {
      await pool.query('UPDATE reservations SET status = ? WHERE id = ?', [status, id]);
    } else if (verif) {
      await pool.query(
        'UPDATE reservations SET payment_verification_status = ? WHERE id = ?',
        [verif, id]
      );
    }

    if (verif) {
      await pool.query(
        `UPDATE payments
         SET verification_status = ?,
             verified_at = CASE WHEN ? = 'Verified' THEN NOW() ELSE verified_at END
         WHERE reservation_id = ?`,
        [verif, verif, id]
      );
    }

    const nextDeposit = updates.depositStatus ?? updates.deposit_status ?? null;
    const nextRefund = updates.refundAmount ?? updates.refund_amount ?? null;
    const nextRefundDate = updates.refundDate ?? updates.refund_date ?? null;
    const nextDamageTotal = updates.damageTotal ?? updates.damage_total ?? null;
    const nextAdditionalCharge = updates.additionalCharge ?? updates.additional_charge ?? null;
    const nextReturnCondition = updates.returnCondition ?? updates.return_condition ?? null;
    const nextInspectionNote = updates.returnInspectionNote ?? updates.inspection_note ?? null;
    const telemetryBefore = updates.telemetryBefore ?? updates.telemetry_before ?? null;
    const telemetryAfter = updates.telemetryAfter ?? updates.telemetry_after ?? null;
    const offenses = updates.offenses ?? null;

    if (
      status ||
      nextDeposit !== null ||
      nextRefund !== null ||
      nextDamageTotal !== null ||
      nextReturnCondition !== null
    ) {
      const nextStatus = status || '';
      const isReturned = ['Returned', 'Completed'].includes(nextStatus);
      const conditionValue =
        nextReturnCondition ||
        (isReturned ? 'Good Condition' : ['Rented', 'Active'].includes(nextStatus) ? 'On Road' : null);

      await pool.query(
        `UPDATE rental_returns
         SET return_condition = COALESCE(?, return_condition),
             actual_return_at = CASE WHEN ? THEN COALESCE(actual_return_at, NOW()) ELSE actual_return_at END,
             deposit_status = COALESCE(?, deposit_status),
             refund_amount = COALESCE(?, refund_amount),
             refund_date = COALESCE(?, refund_date),
             damage_total = COALESCE(?, damage_total),
             additional_charge = COALESCE(?, additional_charge),
             telemetry_before = COALESCE(?, telemetry_before),
             telemetry_after = COALESCE(?, telemetry_after),
             offenses = COALESCE(?, offenses),
             notes = COALESCE(?, notes)
         WHERE reservation_id = ?`,
        [
          conditionValue,
          isReturned ? 1 : 0,
          nextDeposit,
          nextRefund,
          nextRefundDate,
          nextDamageTotal,
          nextAdditionalCharge,
          telemetryBefore ? JSON.stringify(telemetryBefore) : null,
          telemetryAfter ? JSON.stringify(telemetryAfter) : null,
          offenses ? JSON.stringify(offenses) : null,
          nextInspectionNote,
          id,
        ]
      );

      if (nextDeposit !== null || nextRefund !== null) {
        await pool.query(
          `UPDATE reservations
           SET deposit_status = COALESCE(?, deposit_status),
               refund_amount = COALESCE(?, refund_amount)
           WHERE id = ?`,
          [nextDeposit, nextRefund, id]
        ).catch(() => {});
      }
    }

    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.json({ message: 'Reservation updated', id });
  } catch (err) {
    console.error('PATCH /api/reservations/:id error:', err);
    res.status(500).json({ error: 'Failed to update reservation' });
  }
});

app.delete('/api/reservations', async (req, res) => {
  try {
    await pool.query('DELETE FROM reservations');
    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.json({ message: 'All reservations cleared' });
  } catch (err) {
    console.error('DELETE /api/reservations error:', err);
    res.status(500).json({ error: 'Failed to clear reservations' });
  }
});

// --- GPS ENDPOINT (NO motorcycle_id) ---

app.get('/api/gps', async (req, res) => {
  try {
    const [bikes] = await pool.query(
      `SELECT id, name, plate_number, status, gps_device_id, gps_status,
              last_latitude, last_longitude, last_location_label
       FROM motorcycles ORDER BY id ASC`
    );
    const [logs] = await pool.query(
      `SELECT log_id AS id, reservation_id, latitude, longitude,
              speed_kmh, location_label, recorded_at
       FROM gps_tracking_logs ORDER BY recorded_at DESC LIMIT 30`
    );
    res.json({ bikes, logs });
  } catch (err) {
    console.error('GET /api/gps error:', err);
    res.status(500).json({ error: 'Failed to load GPS telemetry' });
  }
});

app.post('/api/gps/ping', async (req, res) => {
  try {
    const {
      gpsDeviceId,
      plateNumber,
      reservationId,
      latitude,
      longitude,
      speedKmh,
      locationLabel,
    } = req.body;

    if (gpsDeviceId) {
      await pool.query(
        `UPDATE motorcycles
         SET last_latitude = ?, last_longitude = ?, last_location_label = ?, gps_status = 'Online'
         WHERE gps_device_id = ?`,
        [latitude, longitude, locationLabel, gpsDeviceId]
      );
    } else if (plateNumber) {
      await pool.query(
        `UPDATE motorcycles
         SET last_latitude = ?, last_longitude = ?, last_location_label = ?, gps_status = 'Online'
         WHERE plate_number = ?`,
        [latitude, longitude, locationLabel, plateNumber]
      );
    }

    await pool.query(
      `INSERT INTO gps_tracking_logs (reservation_id, latitude, longitude, speed_kmh, location_label)
       VALUES (?, ?, ?, ?, ?)`,
      [reservationId || null, latitude, longitude, speedKmh || 0, locationLabel]
    );

    await invalidateCache(MOTORCYCLES_CACHE_KEY);
    res.status(201).json({ message: 'GPS telemetry logged' });
  } catch (err) {
    console.error('POST /api/gps/ping error:', err);
    res.status(500).json({ error: 'Failed to log GPS ping' });
  }
});

// --- REPORTING ENDPOINTS ---

app.get('/api/reports', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM reporting ORDER BY created_at DESC LIMIT 50');
    res.json(rows);
  } catch (err) {
    console.error('GET /api/reports error:', err);
    res.status(500).json({ error: 'Failed to load reports' });
  }
});

app.post('/api/reports/generate', async (req, res) => {
  try {
    const { reportTitle, reportType, generatedBy, notes } = req.body || {};

    const [[resStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_rentals,
        COALESCE(SUM(CASE WHEN status IN ('Completed', 'Returned') THEN total_amount ELSE 0 END), 0) AS total_revenue,
        MIN(pickup_date) AS period_start,
        MAX(return_date) AS period_end
      FROM reservations
    `);

    const [[retStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN deposit_status = 'Held' THEN security_deposit ELSE 0 END), 0) AS total_deposits_held,
        COALESCE(SUM(refund_amount), 0) AS total_deposits_refunded,
        COALESCE(SUM(damage_total), 0) AS total_damage_charges
      FROM rental_returns
    `);

    const [insertResult] = await pool.query(
      `INSERT INTO reporting (
        report_title, report_type, period_start, period_end,
        total_rentals, total_revenue, total_deposits_held,
        total_deposits_refunded, total_damage_charges, generated_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reportTitle || 'CatarmanMoto Summary Report',
        reportType || 'Full Summary',
        resStats.period_start || null,
        resStats.period_end || null,
        Number(resStats.total_rentals || 0),
        Number(resStats.total_revenue || 0),
        Number(retStats.total_deposits_held || 0),
        Number(retStats.total_deposits_refunded || 0),
        Number(retStats.total_damage_charges || 0),
        generatedBy || 'Admin',
        notes || null,
      ]
    );

    res.status(201).json({
      message: 'Summary report generated',
      reportId: insertResult.insertId,
    });
  } catch (err) {
    console.error('POST /api/reports/generate error:', err);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
  await initRedis();
  await initRabbitMQ();
  await ensureUsersTable();
  await ensureBillingAndReturnTables();
  await seedMotorcyclesIfEmpty();
  console.log(`CatarmanMoto API running on port ${PORT}`);
});