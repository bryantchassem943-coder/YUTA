> Document herite de NovaHub, partiellement obsolete (a reecrire).

# NovaHub Installation Guide

## Prerequisites

- Node.js 16+ ([Download](https://nodejs.org/))
- PostgreSQL 12+ ([Download](https://www.postgresql.org/download/))
- npm or yarn
- Git
- VS Code (recommended)

## Frontend Setup

### Option 1: Using Live Server (Recommended for Development)

1. Open the `frontend` folder in VS Code
2. Install the "Live Server" extension by Ritwick Dey
3. Right-click on `index.html` → "Open with Live Server"
4. The frontend will open at `http://localhost:5500`

### Option 2: Using Python HTTP Server

```bash
cd frontend
python -m http.server 8000
```

Access at `http://localhost:8000`

### Option 3: Using Node.js HTTP Server

```bash
cd frontend
npx http-server -p 8000
```

## Backend Setup

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Setup PostgreSQL Database

#### On Windows:
```bash
# Open PostgreSQL command line
psql -U postgres

# Create database
CREATE DATABASE novahub;

# Exit
\\q
```

#### On macOS/Linux:
```bash
# Create database
creatdb novahub

# Or using psql
psql postgres
CREATE DATABASE novahub;
\\q
```

### 3. Initialize Database Schema

```bash
# Copy schema file
cp database/schema.sql /tmp/novahub_schema.sql

# Run schema
psql -U postgres -d novahub -f /tmp/novahub_schema.sql
```

### 4. Configure Environment Variables

```bash
# Copy example env file
cp .env.example .env

# Edit .env with your settings
```

Example `.env`:
```env
NODE_ENV=development
PORT=3000
FRONTEND_URL=http://localhost:8000

DB_HOST=localhost
DB_PORT=5432
DB_NAME=novahub
DB_USER=postgres
DB_PASSWORD=postgres

JWT_SECRET=your-super-secret-key-change-this
JWT_EXPIRE=7d

FLUTTERWAVE_PUBLIC_KEY=pk_test_xxxxx
FLUTTERWAVE_SECRET_KEY=sk_test_xxxxx
```

### 5. Start Backend Server

```bash
npm run dev
```

Server will run at `http://localhost:3000`

## Testing the Application

### 1. Register a New User

**Frontend**: Click "Mon Compte" → "Inscription"

**API**:
```bash
curl -X POST http://localhost:3000/api/auth/register \\
  -H "Content-Type: application/json" \\
  -d '{
    "firstName": "Jean",
    "lastName": "Dupont",
    "email": "jean@example.com",
    "phone": "+237123456789",
    "password": "Password123",
    "country": "Cameroon",
    "userType": "buyer"
  }'
```

### 2. Login

**API**:
```bash
curl -X POST http://localhost:3000/api/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{
    "email": "jean@example.com",
    "password": "Password123"
  }'
```

Save the returned `token` for authenticated requests.

### 3. Create a Shop (Seller)

```bash
curl -X POST http://localhost:3000/api/shops \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <token>" \\
  -d '{
    "name": "My Tech Store",
    "description": "Electronics and gadgets",
    "category": "electronics"
  }'
```

### 4. Create a Product

```bash
curl -X POST http://localhost:3000/api/products \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <token>" \\
  -d '{
    "shopId": 1,
    "name": "Samsung Galaxy A55",
    "description": "Latest smartphone",
    "category": "electronics",
    "price": 195000,
    "stock": 50,
    "images": ["https://images.unsplash.com/photo-1511707171634-5f897ff02aa9"]
  }'
```

### 5. Get Products

```bash
curl http://localhost:3000/api/products?category=electronics&page=1&limit=20
```

### 6. Add to Cart

```bash
curl -X POST http://localhost:3000/api/cart/add \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <token>" \\
  -d '{
    "productId": 1,
    "quantity": 2,
    "variantSelections": {
      "color": "Red"
    }
  }'
```

## Troubleshooting

### Database Connection Error

**Error**: `connect ECONNREFUSED 127.0.0.1:5432`

**Solution**:
1. Ensure PostgreSQL is running
2. Check DB credentials in `.env`
3. Verify database exists: `psql -l`

### Port Already in Use

**Error**: `Error: listen EADDRINUSE :::3000`

**Solution**:
```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>

# Or change port in .env
PORT=3001
```

### CORS Error

**Error**: `Access to XMLHttpRequest blocked by CORS policy`

**Solution**:
1. Ensure `FRONTEND_URL` in `.env` matches your frontend URL
2. Check backend CORS configuration in `server.js`

### JWT Token Invalid

**Error**: `Invalid or expired token`

**Solution**:
1. Generate new token by logging in again
2. Ensure token is passed correctly in Authorization header
3. Check `JWT_SECRET` is same in `.env`

## Development Workflow

### Frontend Development

1. Edit HTML/CSS/JS files in `frontend/`
2. Live Server auto-refreshes on save
3. Check browser console for errors

### Backend Development

1. Edit files in `backend/routes/`, `backend/middleware/`, etc.
2. Nodemon auto-restarts server on save
3. Check terminal for server logs

### Database Changes

1. Update schema in `backend/database/schema.sql`
2. Re-run schema: `psql -U postgres -d novahub -f backend/database/schema.sql`
3. Or manually execute SQL in PostgreSQL CLI

## Useful Commands

```bash
# Backend
cd backend
npm run dev          # Start development server
npm start            # Start production server
npm test             # Run tests
npm run lint         # Check code quality

# Database
psql -U postgres -d novahub  # Connect to database
\\dt                          # List tables
\\d users                     # Describe table
SELECT * FROM users;         # Query data
```

## Next Steps

1. **Configure Payment Gateway**: Add Flutterwave credentials
2. **Setup Email**: Configure SMTP for notifications
3. **Upload Images**: Setup Cloudinary for image storage
4. **Enable WhatsApp**: Configure WhatsApp Business API
5. **Deploy**: Follow deployment guide

## Support

For issues or questions:
1. Check logs in terminal
2. Review API documentation in `docs/API.md`
3. Check browser console for frontend errors
4. Consult PostgreSQL documentation

