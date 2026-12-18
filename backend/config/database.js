import pgPromise from 'pg-promise';
import dotenv from 'dotenv';

dotenv.config();

const initOptions = {
  error: (error, context) => {
    console.error('Database error:', error);
    console.error('Context:', context);
  }
};

const pgp = pgPromise(initOptions);

const connection = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'novahub',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
};

const db = pgp(connection);

// Test connection
db.connect()
  .then(obj => {
    console.log('âœ“ Database connection successful');
    obj.done();
  })
  .catch(error => {
    console.error('âœ— Database connection failed:', error.message);
  });

export default db;
export { pgp };

