> Document herite de NovaHub, partiellement obsolete (a reecrire).

# NovaHub API Documentation

## Base URL
```
http://localhost:3000/api
```

## Authentication
All protected endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <token>
```

## Response Format
All responses follow this format:
```json
{
  "success": true/false,
  "message": "Description",
  "data": { ... },
  "errors": [ ... ]
}
```

---

## Authentication Endpoints

### Register User
**POST** `/auth/register`

Request:
```json
{
  "firstName": "Jean",
  "lastName": "Dupont",
  "email": "jean@example.com",
  "phone": "+237123456789",
  "password": "SecurePassword123",
  "country": "Cameroon",
  "userType": "buyer"
}
```

Response:
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": 1,
      "firstName": "Jean",
      "lastName": "Dupont",
      "email": "jean@example.com",
      "userType": "buyer"
    },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

### Login
**POST** `/auth/login`

Request:
```json
{
  "email": "jean@example.com",
  "password": "SecurePassword123"
}
```

Response:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": { ... },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

### Get Current User
**GET** `/auth/me`

Headers: `Authorization: Bearer <token>`

Response:
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "firstName": "Jean",
      "email": "jean@example.com",
      "userType": "buyer",
      "isVerified": false
    }
  }
}
```

---

## Shops Endpoints

### Create Shop (Seller Only)
**POST** `/shops`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "name": "Tech Store Douala",
  "description": "Electronics and gadgets",
  "category": "electronics"
}
```

Response:
```json
{
  "success": true,
  "message": "Shop created successfully",
  "data": {
    "shop": {
      "id": 1,
      "userId": 1,
      "name": "Tech Store Douala",
      "slug": "tech-store-douala",
      "tier": "basic",
      "isVerified": false
    }
  }
}
```

### Get Shop by Slug
**GET** `/shops/slug/:slug`

Example: `/shops/slug/tech-store-douala`

Response:
```json
{
  "success": true,
  "data": {
    "shop": {
      "id": 1,
      "name": "Tech Store Douala",
      "slug": "tech-store-douala",
      "description": "Electronics and gadgets",
      "logo": "https://...",
      "banner": "https://...",
      "rating": 4.8,
      "totalReviews": 125,
      "isVerified": true,
      "tier": "verified"
    }
  }
}
```

### Update Shop
**PUT** `/shops/:shopId`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "name": "Tech Store Douala",
  "description": "Updated description",
  "logo": "https://...",
  "banner": "https://...",
  "category": "electronics"
}
```

---

## Products Endpoints

### Get All Products
**GET** `/products?category=electronics&minPrice=100&maxPrice=500&search=phone&page=1&limit=20`

Query Parameters:
- `category` - Filter by category
- `shopId` - Filter by shop
- `minPrice` - Minimum price
- `maxPrice` - Maximum price
- `search` - Search term
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)

Response:
```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": 1,
        "shopId": 1,
        "name": "Samsung Galaxy A55",
        "slug": "samsung-galaxy-a55",
        "price": 195000,
        "originalPrice": 220000,
        "stock": 50,
        "rating": 4.9,
        "totalReviews": 284,
        "category": "electronics",
        "images": ["https://..."]
      }
    ],
    "page": 1,
    "limit": 20
  }
}
```

### Get Product Details
**GET** `/products/:productId`

Response:
```json
{
  "success": true,
  "data": {
    "product": { ... },
    "variants": [
      {
        "id": 1,
        "type": "color",
        "value": "Red",
        "sku": "SAM-A55-RED",
        "price": 195000,
        "stock": 25,
        "image": "https://..."
      }
    ]
  }
}
```

### Create Product (Seller Only)
**POST** `/products`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "shopId": 1,
  "name": "Samsung Galaxy A55",
  "description": "Latest Samsung smartphone",
  "category": "electronics",
  "price": 195000,
  "stock": 50,
  "images": ["https://...", "https://..."]
}
```

### Update Product
**PUT** `/products/:productId`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "name": "Updated name",
  "price": 200000,
  "stock": 45
}
```

### Delete Product
**DELETE** `/products/:productId`

Headers: `Authorization: Bearer <token>`

---

## Orders Endpoints

### Create Order
**POST** `/orders`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "shopId": 1,
  "items": [
    {
      "productId": 1,
      "quantity": 2,
      "variants": {
        "color": "Red",
        "size": "M"
      }
    }
  ],
  "shippingAddress": {
    "fullName": "Jean Dupont",
    "phone": "+237123456789",
    "address": "123 Main Street",
    "city": "Douala",
    "postalCode": "2700",
    "country": "Cameroon"
  },
  "paymentMethod": "flutterwave"
}
```

Response:
```json
{
  "success": true,
  "message": "Order created successfully",
  "data": {
    "order": {
      "id": 1,
      "orderNumber": "ORD-1717699200000-a1b2c3d4",
      "buyerId": 1,
      "shopId": 1,
      "totalAmount": 390000,
      "status": "pending",
      "paymentStatus": "pending",
      "createdAt": "2026-06-06T10:00:00Z"
    }
  }
}
```

### Get User Orders
**GET** `/orders/user/me`

Headers: `Authorization: Bearer <token>`

Response:
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": 1,
        "orderNumber": "ORD-1717699200000-a1b2c3d4",
        "totalAmount": 390000,
        "status": "confirmed",
        "paymentStatus": "completed",
        "shopName": "Tech Store Douala",
        "createdAt": "2026-06-06T10:00:00Z"
      }
    ]
  }
}
```

### Get Order Details
**GET** `/orders/:orderId`

Headers: `Authorization: Bearer <token>`

Response:
```json
{
  "success": true,
  "data": {
    "order": { ... },
    "items": [
      {
        "id": 1,
        "productId": 1,
        "quantity": 2,
        "price": 195000,
        "variantSelections": { "color": "Red" }
      }
    ]
  }
}
```

### Update Order Status
**PUT** `/orders/:orderId/status`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "status": "shipped"
}
```

---

## Cart Endpoints

### Get Cart
**GET** `/cart`

Headers: `Authorization: Bearer <token>`

Response:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": 1,
        "productId": 1,
        "quantity": 2,
        "name": "Samsung Galaxy A55",
        "price": 195000,
        "shopName": "Tech Store Douala",
        "shopId": 1,
        "variantSelections": { "color": "Red" }
      }
    ]
  }
}
```

### Add to Cart
**POST** `/cart/add`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "productId": 1,
  "quantity": 2,
  "variantSelections": {
    "color": "Red",
    "size": "M"
  }
}
```

### Update Cart Item
**PUT** `/cart/:cartItemId`

Headers: `Authorization: Bearer <token>`

Request:
```json
{
  "quantity": 3
}
```

### Remove from Cart
**DELETE** `/cart/:cartItemId`

Headers: `Authorization: Bearer <token>`

---

## Error Codes

| Code | Message |
|------|----------|
| 400 | Bad Request - Missing or invalid parameters |
| 401 | Unauthorized - Invalid or expired token |
| 403 | Forbidden - Insufficient permissions |
| 404 | Not Found - Resource not found |
| 409 | Conflict - Resource already exists |
| 500 | Internal Server Error |

---

## Rate Limiting

API requests are limited to 100 requests per 15 minutes per IP address.

---

## Pagination

All list endpoints support pagination:
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20, max: 100)

Example:
```
GET /products?page=2&limit=50
```

