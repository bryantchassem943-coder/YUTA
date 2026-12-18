-- OBSOLETE : ne correspond plus a la base reelle (messages, reviews, kyc_submissions, payments absents ; cartItems/order_items incoherents).
-- Source de verite : pg_dump --schema-only de la base Supabase -> migrations/0000_baseline.sql. Les DROP ont ete neutralises.

-- DROP TABLE IF EXISTS wallets CASCADE;
-- DROP TABLE IF EXISTS cartItems CASCADE;
-- DROP TABLE IF EXISTS order_items CASCADE;
-- DROP TABLE IF EXISTS orders CASCADE;
-- DROP TABLE IF EXISTS products CASCADE;
-- DROP TABLE IF EXISTS shops CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email VARCHAR(320) UNIQUE NOT NULL,
  phone VARCHAR(20),
  password TEXT,
  country VARCHAR(100),
  user_type VARCHAR(20) DEFAULT 'buyer',
  avatar TEXT,
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE wallets (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  balance DECIMAL(12,2) DEFAULT 0,
  total_earnings DECIMAL(12,2) DEFAULT 0,
  total_withdrawn DECIMAL(12,2) DEFAULT 0
);

CREATE TABLE shops (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(200) UNIQUE NOT NULL,
  description TEXT,
  logo TEXT,
  banner TEXT,
  category VARCHAR(100),
  rating DECIMAL(3,2) DEFAULT 0,
  total_reviews INT DEFAULT 0,
  is_verified BOOLEAN DEFAULT false,
  tier VARCHAR(20) DEFAULT 'basic',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  shop_id INT REFERENCES shops(id) ON DELETE CASCADE,
  name VARCHAR(300) NOT NULL,
  slug VARCHAR(300),
  description TEXT,
  category VARCHAR(100),
  price DECIMAL(12,2) NOT NULL,
  original_price DECIMAL(12,2),
  stock INT DEFAULT 0,
  images JSONB DEFAULT '[]',
  rating DECIMAL(3,2) DEFAULT 0,
  total_reviews INT DEFAULT 0,
  is_featured BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(50) UNIQUE NOT NULL,
  buyer_id INT REFERENCES users(id) ON DELETE CASCADE,
  shop_id INT REFERENCES shops(id) ON DELETE CASCADE,
  total_amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  payment_status VARCHAR(20) DEFAULT 'pending',
  payment_method VARCHAR(50),
  shipping_address JSONB DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE cart_items (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  product_id INT REFERENCES products(id) ON DELETE CASCADE,
  quantity INT DEFAULT 1,
  variant_selections JSONB DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW()
);