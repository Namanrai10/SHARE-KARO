const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'sharekaro',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sharekaro',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: String(process.env.DB_SSL).toLowerCase() === 'true' ? {} : undefined,
  allowPublicKeyRetrieval: String(process.env.DB_SSL).toLowerCase() !== 'true',
  timezone: 'Z',
  dateStrings: true,
});

module.exports = { pool };
