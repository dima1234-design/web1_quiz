const express = require('express');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function generateReference() {
  return 'BK-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function getAllWorkshops() {
  return db.prepare(`
    SELECT
      w.id,
      w.title,
      w.room,
      w.capacity,
      i.name AS instructor,
      COUNT(b.id) AS booked,
      (w.capacity - COUNT(b.id)) AS available
    FROM workshops w
    LEFT JOIN instructors i ON i.id = w.instructor_id
    LEFT JOIN bookings b ON b.workshop_id = w.id
    GROUP BY w.id
    ORDER BY w.id ASC
  `).all();
}

// 1. POST /api/auth/signup (inputs: username, password, role -> returns JSON user object)
app.post('/api/auth/signup', (req, res) => {
  const { username, password, role } = req.body || {};
  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const cleanRole = role === 'admin' ? 'admin' : role === 'student' ? 'student' : null;

  if (!cleanUsername || typeof password !== 'string' || password.trim().length < 3 || !cleanRole) {
    return res.status(400).json({
      error: 'Username, password (min 3 chars), and valid role (student or admin) are required.'
    });
  }

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(cleanUsername);
  if (existing) {
    return res.status(409).json({ error: 'Username is already taken.' });
  }

  try {
    const result = db.prepare(`
      INSERT INTO users (username, password_hash, role)
      VALUES (?, ?, ?)
    `).run(cleanUsername, hashPassword(password), cleanRole);

    return res.status(201).json({
      user: {
        id: result.lastInsertRowid,
        username: cleanUsername,
        role: cleanRole
      }
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

// 2. POST /api/auth/login (inputs: username, password, role -> returns JSON user object)
app.post('/api/auth/login', (req, res) => {
  const { username, password, role } = req.body || {};
  const cleanUsername = typeof username === 'string' ? username.trim() : '';

  if (!cleanUsername || typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const user = db.prepare(`
    SELECT id, username, password_hash, role
    FROM users
    WHERE LOWER(username) = LOWER(?)
  `).get(cleanUsername);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  if (role && (role === 'student' || role === 'admin') && user.role !== role) {
    return res.status(403).json({
      error: `This account is registered as "${user.role}", not "${role}".`
    });
  }

  return res.status(200).json({
    user: {
      id: user.id,
      username: user.username,
      role: user.role
    }
  });
});

// 3. GET /api/workshops (lists all workshops, even when full)
app.get('/api/workshops', (req, res) => {
  try {
    return res.status(200).json(getAllWorkshops());
  } catch (err) {
    console.error('Error loading workshops:', err);
    return res.status(500).json({ error: 'Failed to load workshops.' });
  }
});

// Atomic last-seat booking transaction: first request succeeds (201), second is rejected (409)
const bookSeatTx = db.transaction((workshopId, cleanName, userId) => {
  const workshop = db.prepare(`
    SELECT
      w.id,
      w.title,
      w.room,
      w.capacity,
      COUNT(b.id) AS booked,
      (w.capacity - COUNT(b.id)) AS available
    FROM workshops w
    LEFT JOIN bookings b ON b.workshop_id = w.id
    WHERE w.id = ?
    GROUP BY w.id
  `).get(workshopId);

  if (!workshop) {
    return { status: 404, error: 'Workshop not found.' };
  }

  if (workshop.available <= 0) {
    return { status: 409, error: 'This workshop is full. No seats available.' };
  }

  const reference = generateReference();
  db.prepare(`
    INSERT INTO bookings (reference, workshop_id, student_name, user_id)
    VALUES (?, ?, ?, ?)
  `).run(reference, workshopId, cleanName, userId);

  return {
    status: 201,
    data: {
      message: 'Seat booked successfully.',
      booking: {
        reference,
        workshopId: workshop.id,
        studentName: cleanName,
        userId
      },
      workshop: {
        id: workshop.id,
        title: workshop.title,
        room: workshop.room,
        capacity: workshop.capacity,
        booked: workshop.booked + 1,
        available: workshop.available - 1
      }
    }
  };
});

// 4. POST /api/workshops/:id/bookings (reserve one seat in selected workshop)
app.post('/api/workshops/:id/bookings', (req, res) => {
  const workshopId = Number(req.params.id);
  if (!Number.isInteger(workshopId) || workshopId <= 0) {
    return res.status(400).json({ error: 'Invalid workshop ID.' });
  }

  const { studentName, userId } = req.body || {};
  if (typeof studentName !== 'string' || studentName.trim().length === 0) {
    return res.status(400).json({ error: 'Student name is required and cannot be blank.' });
  }

  const cleanName = studentName.trim();
  const validUserId = Number.isInteger(Number(userId)) && Number(userId) > 0 ? Number(userId) : null;

  try {
    const result = bookSeatTx(workshopId, cleanName, validUserId);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json(result.data);
  } catch (err) {
    console.error('Booking error:', err);
    return res.status(500).json({ error: 'Failed to book seat.' });
  }
});

// 5. GET /api/my-bookings (inputs: username and userId -> returns student's registered workshops)
app.get('/api/my-bookings', (req, res) => {
  const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
  const rawUserId = Number(req.query.userId);
  const userId = Number.isInteger(rawUserId) && rawUserId > 0 ? rawUserId : -1;

  if (!username && userId === -1) {
    return res.status(400).json({ error: 'Provide username or userId.' });
  }

  try {
    const rows = db.prepare(`
      SELECT
        b.reference,
        b.student_name,
        b.user_id,
        b.created_at,
        w.id AS workshop_id,
        w.title,
        w.room,
        i.name AS instructor
      FROM bookings b
      JOIN workshops w ON w.id = b.workshop_id
      LEFT JOIN instructors i ON i.id = w.instructor_id
      LEFT JOIN users u ON u.id = b.user_id
      WHERE (b.user_id = ? OR LOWER(b.student_name) = LOWER(?) OR LOWER(u.username) = LOWER(?))
      ORDER BY b.id DESC
    `).all(userId, username, username);

    return res.status(200).json(rows);
  } catch (err) {
    console.error('Error loading student bookings:', err);
    return res.status(500).json({ error: 'Failed to load registered workshops.' });
  }
});

// 6. GET /api/admin/overview (all workshops, registered students/bookings, and instructors)
app.get('/api/admin/overview', (req, res) => {
  try {
    const workshops = getAllWorkshops();

    const bookings = db.prepare(`
      SELECT
        b.id,
        b.reference,
        b.student_name,
        b.user_id,
        b.created_at,
        w.id AS workshop_id,
        w.title AS workshop_title,
        w.room
      FROM bookings b
      JOIN workshops w ON w.id = b.workshop_id
      ORDER BY b.id DESC
    `).all();

    const students = db.prepare(`
      SELECT id, username, role, created_at
      FROM users
      WHERE role = 'student'
      ORDER BY username ASC
    `).all();

    const instructors = db.prepare(`
      SELECT id, name, specialty
      FROM instructors
      ORDER BY id ASC
    `).all();

    return res.status(200).json({
      workshops,
      bookings,
      students,
      instructors
    });
  } catch (err) {
    console.error('Error loading admin overview:', err);
    return res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.listen(PORT, () => {
  console.log(`Campus Workshop Bookings running at http://localhost:${PORT}`);
});