# SmartHawker POS — System Architecture & Technical Analysis

> **Project Title:** SmartHawker — A Cloud-Connected Point-of-Sale System for Hawker Stalls  
> **Document Type:** Technical Architecture & Analysis Report  
> **Prepared By:** Project Development Team  
> **Platform:** Android (Expo / React Native) + Node.js Backend + Microsoft SQL Server  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Project Background & Motivation](#2-project-background--motivation)
3. [System Overview & Goals](#3-system-overview--goals)
4. [Technology Stack](#4-technology-stack)
5. [High-Level System Architecture](#5-high-level-system-architecture)
6. [Frontend Architecture (Mobile App)](#6-frontend-architecture-mobile-app)
7. [Backend Architecture (REST API Server)](#7-backend-architecture-rest-api-server)
8. [Database Design & Schema](#8-database-design--schema)
9. [API Design & Endpoint Reference](#9-api-design--endpoint-reference)
10. [Printing Subsystem Architecture](#10-printing-subsystem-architecture)
11. [Payment Integration Architecture](#11-payment-integration-architecture)
12. [Security Architecture](#12-security-architecture)
13. [Multi-Outlet & Role-Based Access](#13-multi-outlet--role-based-access)
14. [Performance & Scalability Design](#14-performance--scalability-design)
15. [Deployment Architecture](#15-deployment-architecture)
16. [Key Module Deep Dives](#16-key-module-deep-dives)
17. [Data Flow Diagrams](#17-data-flow-diagrams)
18. [Challenges & Solutions](#18-challenges--solutions)
19. [Future Enhancements](#19-future-enhancements)
20. [Conclusion](#20-conclusion)

---

## 1. Executive Summary

SmartHawker is a full-stack, cloud-connected Point-of-Sale (POS) system purpose-built for hawker stalls and small food-service businesses in Singapore. The system replaces paper-based order taking and cash-register workflows with a modern, real-time digital platform capable of running on Android tablet hardware (including dedicated Sunmi POS terminals) and connecting over the internet to a centralised backend server.

The solution comprises three tiers:

| Tier | Technology | Purpose |
|------|-----------|---------|
| **Mobile Client** | React Native (Expo), TypeScript | Cashier-facing POS interface |
| **REST API Backend** | Node.js, Express 5, Microsoft SQL Server | Business logic, data persistence, licensing |
| **Admin Panel** | Single-page HTML/JS | Owner/admin web dashboard |

The system supports multi-outlet operations, role-based access control (owner vs. staff), multiple payment modes (cash, PayNow QR, UPI QR, YeahPay card terminal), thermal receipt printing (Sunmi built-in, Bluetooth, and USB), day-end financial reporting, and a software license management system — making it commercially deployable.

---

## 2. Project Background & Motivation

### 2.1 Problem Statement

Singapore's hawker culture is a national heritage icon; however, most hawker stalls continue to operate with antiquated processes:

- Orders written on paper slips — prone to errors and loss
- Manual cash counting at the end of every shift
- No digital records of sales, making accounting and GST filing laborious
- Inability to track popular items, peak hours, or revenue trends
- No mechanism to accept digital payments (PayNow, card) efficiently

The absence of affordable, hardware-compatible POS software designed specifically for hawker-scale operations (low volumes, single operator, limited IT knowledge) means most stall owners either use expensive enterprise POS systems or forgo digital tools entirely.

### 2.2 Why SmartHawker?

SmartHawker was designed to fill this gap with the following design principles:

1. **Affordable** — SaaS licensing model with a low monthly subscription
2. **Familiar hardware** — Works on Sunmi T2 Mini / V2 Pro POS terminals (common in Singapore) and any Android tablet
3. **Offline-first resilience** — Core sales operations work even if internet is interrupted
4. **Multi-language support** — English, Chinese, Malay, Tamil — essential for Singapore's diverse hawker community
5. **Instant digital payments** — PayNow QR, UPI QR, and YeahPay card terminal integration
6. **Zero IT expertise required** — One-tap login, auto-sync, plug-and-print

---

## 3. System Overview & Goals

### 3.1 Core Functional Requirements

| # | Requirement | Status |
|---|-------------|--------|
| FR-01 | Cashier login with role-based access | ✅ Implemented |
| FR-02 | Menu browsing by category with image thumbnails | ✅ Implemented |
| FR-03 | Add items to cart, adjust quantities, apply discounts | ✅ Implemented |
| FR-04 | Multiple payment modes (cash, PayNow, UPI, YeahPay) | ✅ Implemented |
| FR-05 | Generate and print thermal receipts | ✅ Implemented |
| FR-06 | Day-end reconciliation and cash drawer tracking | ✅ Implemented |
| FR-07 | Sales reports (daily, date-range) | ✅ Implemented |
| FR-08 | Menu item CRUD with photo upload | ✅ Implemented |
| FR-09 | Multi-outlet management | ✅ Implemented |
| FR-10 | Software license validation and expiry | ✅ Implemented |
| FR-11 | Admin web panel for owner management | ✅ Implemented |
| FR-12 | Email notifications (receipts, alerts) | ✅ Implemented |

### 3.2 Non-Functional Requirements

| # | Requirement | Design Decision |
|---|-------------|-----------------|
| NFR-01 | Support up to 600 concurrent users | DB pool of 100 connections, Redis caching |
| NFR-02 | API response time < 500ms (95th percentile) | Rate limiting, query optimisation, indexing |
| NFR-03 | Secure authentication | JWT tokens, bcrypt password hashing, session management |
| NFR-04 | Cross-platform printing | Universal Printer abstraction layer |
| NFR-05 | Data integrity during payment failures | Transaction-level DB writes, idempotent APIs |

---

## 4. Technology Stack

### 4.1 Frontend (Mobile Application)

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Runtime | React Native (Expo) | Expo ~54.0.0 | Cross-platform Android app |
| Language | TypeScript | ~5.9.2 | Type safety, code quality |
| Navigation | React Navigation v7 | ^7.1.28 | Screen routing (stack + tabs) |
| State Management | React Context API | Built-in | Auth, settings, currency |
| HTTP Client | Axios | ^1.13.5 | REST API calls with interceptors |
| Secure Storage | Expo Secure Store | ~15.0.8 | Encrypted JWT token storage |
| Local Storage | AsyncStorage | 2.2.0 | User preferences, offline cache |
| PDF Generation | Expo Print | ~15.0.8 | PDF bill generation |
| Image Handling | Expo Image Picker | ~17.0.10 | Menu item photo uploads |
| QR Code | react-native-qrcode-svg | ^6.3.21 | PayNow & UPI QR rendering |
| Printing (Sunmi) | sunmi-printer-expo | ^1.0.0 | Native Sunmi thermal printer |
| Printing (Bluetooth) | react-native-thermal-printer | ^2.3.6 | Bluetooth thermal printers |
| Animations | react-native-reanimated | ~4.1.1 | Smooth UI transitions |
| Drag & Drop | react-native-draggable-flatlist | ^4.0.3 | Menu reordering |
| File Sharing | Expo Sharing | ~14.0.8 | PDF bill sharing |
| Icons | react-native-vector-icons | ^10.3.0 | UI icon library |

### 4.2 Backend (API Server)

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Runtime | Node.js | LTS | JavaScript server runtime |
| Framework | Express | ^5.2.1 | HTTP server and routing |
| Database Driver | mssql | ^12.2.0 | Microsoft SQL Server connectivity |
| Authentication | jsonwebtoken | ^9.0.3 | JWT token generation/validation |
| Password Hashing | bcryptjs | ^3.0.3 | Secure password storage |
| Rate Limiting | express-rate-limit | ^8.3.1 | API abuse protection |
| Speed Limiting | express-slow-down | ^3.0.1 | Progressive request slowdown |
| Caching | node-cache | ^5.1.2 | In-memory response caching |
| Queue | bull | ^4.16.5 | Background job processing |
| Redis | ioredis / redis | ^5.x | Bull queue backend, session store |
| Email | nodemailer | ^9.0.3 | Transactional email dispatch |
| File Upload | multer | ^2.1.1 | Multipart form / image uploads |
| Scheduling | node-cron | ^4.2.1 | Automated background tasks |
| Security | helmet | ^8.1.0 | HTTP security headers |
| Timezone | moment-timezone | ^0.6.2 | Singapore time handling |
| Monitoring | express-status-monitor | ^1.3.4 | Built-in server dashboard |

### 4.3 Database

| Technology | Purpose |
|-----------|---------|
| Microsoft SQL Server | Primary relational database |
| SQL Connection Pooling | Max 100, Min 20 connections |
| Redis | Queue persistence, optional session caching |

### 4.4 Admin Panel

| Technology | Purpose |
|-----------|---------|
| HTML5 / Vanilla JS | Owner management dashboard (single-file SPA) |
| Hosted inline | `admin-panel/index.html` — portable, zero-dependency |

### 4.5 Build & DevOps

| Tool | Purpose |
|------|---------|
| Expo EAS Build | Cloud Android APK/AAB compilation |
| Expo Dev Client | On-device development builds |
| nodemon | Hot reload for backend development |
| patch-package | Patches third-party npm packages |
| dotenv | Environment variable management |
| .gitignore | Source control hygiene |

---

## 5. High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                     │
│                                                                          │
│  ┌─────────────────────────┐      ┌──────────────────────────────────┐  │
│  │   Android / Sunmi POS   │      │       Web Admin Panel            │  │
│  │  React Native (Expo)    │      │  (HTML5 SPA — index.html)        │  │
│  │  TypeScript + Axios     │      │  Owner management interface      │  │
│  └────────────┬────────────┘      └─────────────┬────────────────────┘  │
│               │ HTTPS/REST                       │ HTTPS/REST            │
└───────────────┼──────────────────────────────────┼─────────────────────-┘
                │                                  │
                ▼                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                        API LAYER (Node.js / Express 5)                   │
│                                                                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐ │
│  │  Auth    │ │  Sales   │ │  Menu    │ │  Outlet  │ │  Admin/Owner  │ │
│  │  Routes  │ │  Routes  │ │  Routes  │ │  Routes  │ │  Routes       │ │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └───────────────┘ │
│                                                                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐ │
│  │ PayNow   │ │ YeahPay  │ │ Day-End  │ │ Email    │ │  Company Cfg  │ │
│  │ Routes   │ │ Routes   │ │ Routes   │ │ Routes   │ │  Routes       │ │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └───────────────┘ │
│                                                                           │
│  Middleware: JWT Auth → Rate Limiter → Speed Limiter → Session Tracker   │
│  Caching: node-cache  |  Queue: Bull + Redis  |  Cron: node-cron        │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    │
                                    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                         DATA LAYER                                        │
│                                                                           │
│         ┌──────────────────────────┐   ┌──────────────────────┐         │
│         │  Microsoft SQL Server     │   │     Redis             │         │
│         │  (Primary Database)       │   │  (Queue + Cache)      │         │
│         │  Pool: max 100 / min 20   │   │  (ioredis + bull)     │         │
│         └──────────────────────────┘   └──────────────────────┘         │
└──────────────────────────────────────────────────────────────────────────┘

EXTERNAL INTEGRATIONS:
  ┌──────────────┐  ┌─────────────────┐  ┌────────────────────┐
  │  PayNow QR   │  │  UPI QR (India) │  │  YeahPay Terminal  │
  │  (Singapore) │  │  Payment        │  │  Card + PayNow     │
  └──────────────┘  └─────────────────┘  └────────────────────┘
```

---

## 6. Frontend Architecture (Mobile Application)

### 6.1 Application Entry Point & Providers

The app entry point is `App.js`. It wraps the entire application in a layered provider hierarchy, following React's Context pattern for global state sharing:

```
<SafeAreaProvider>          — Safe area insets (notch, nav bar)
  <SettingsProvider>        — Theme, language preferences
    <AuthProvider>          — User authentication state & session
      <CurrencyProvider>    — Currency formatting & symbol
        <CallbackSetter />  — Navigation-aware logout callback
        <NavigationContainer>
          <AppNavigator />  — Login ↔ POS screen routing
        </NavigationContainer>
      </CurrencyProvider>
    </AuthProvider>
  </SettingsProvider>
</SafeAreaProvider>
```

**Session Security in App.js:**  
The `AppNavigator` monitors `AppState` (active/background/inactive) events. If the app is moved to the background for more than **5 minutes**, the user is automatically logged out. During image picker operations, an extended **2-minute** timeout is granted to prevent accidental logouts.

### 6.2 Screen Architecture

The application has three primary screens:

| Screen | File | Purpose |
|--------|------|---------|
| `LoginScreen` | `src/screens/LoginScreen.tsx` | Authentication, "Remember Me" |
| `OutletSelector` | `src/screens/OutletSelector.tsx` | Outlet selection for multi-outlet owners |
| `PosScreen` | `src/screens/PosScreen.tsx` | Core POS operations (6,448 lines) |

`PosScreen.tsx` is the application's core and hosts all major POS workflows through in-screen modals and conditional rendering, rather than additional screen navigation. This design choice avoids navigation state complexity during active transaction flows.

### 6.3 Context Providers (Global State)

| Context | File | State Managed |
|---------|------|---------------|
| `AuthContext` | `src/context/AuthContext.tsx` | User object, JWT token, login/logout methods |
| `SettingsContext` | `src/context/SettingsContext.tsx` | Theme (dark/light), language, company settings |
| `CurrencyContext` | `src/context/CurrencyContext.tsx` | Currency symbol, formatting function (`formatPrice`) |
| `LicenseContext` | `src/context/LicenseContext.tsx` | License validity, expiry state |

### 6.4 Custom Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useDataLoader` | `src/hooks/useDataLoader.ts` | Generic data fetching with loading/error states |
| `useLicenseCheck` | `src/hooks/useLicenseCheck.ts` | Validates software license against backend |
| `useLicenseTimer` | `src/hooks/useLicenseTimer.ts` | Periodic license re-validation with countdown timer |
| `usePos` | `src/hooks/usePos.ts` | Core POS business logic extraction |

### 6.5 Component Inventory

The `src/components/` directory houses **35 components**, categorised as:

**POS Core Components:**
| Component | Purpose |
|-----------|---------|
| `MenuGrid.tsx` | Paginated grid of menu items with category filtering |
| `CartSection.tsx` | Order cart with quantity controls, discount, total |
| `DiscountInput.tsx` | Flexible discount entry (flat or percentage) |
| `BillPrompt.tsx` | Pre-payment bill preview and confirmation |
| `PayNowQRPayment.tsx` | Dynamic PayNow QR code generation and display |
| `UPIQRPayment.tsx` | UPI payment QR code for Indian markets |

**Management / Admin Components:**
| Component | Purpose |
|-----------|---------|
| `DishItemsManagement.tsx` | CRUD for menu items (with image upload, bulk import) |
| `DishGroupManagement.tsx` | Category/dish group management with drag-to-reorder |
| `CompanySettingsForm.tsx` | Business profile, address, GST, logo configuration |
| `PayModeSettings.tsx` | Enable/disable and configure payment modes |
| `PayNowSettings.tsx` | PayNow UEN/mobile configuration |
| `UPISettings.tsx` | UPI ID configuration for Indian stalls |
| `VoidPasswordSettings.tsx` | Password protection for void transactions |
| `CashDrawerLogs.tsx` | Full cash drawer in/out transaction log |

**Reporting Components:**
| Component | Purpose |
|-----------|---------|
| `POSSalesReport.tsx` | Full daily/date-range POS sales report (12,1462 bytes) |
| `DayEndModal.tsx` | End-of-day reconciliation (143,337 bytes — comprehensive) |
| `BillPDFGenerator.ts` | Generates printable/shareable PDF bills |

**Printing Components:**
| Component | Purpose |
|-----------|---------|
| `UniversalPrinter.ts` | Printer abstraction layer (103,359 bytes) |
| `SunmiPrinterService.ts` | Native Sunmi POS hardware printer |
| `BluetoothPrinterService.ts` | Generic Bluetooth thermal printer |
| `PrinterDetector.ts` | Detects which printer type is available |
| `PrinterManager.ts` | Manages printer selection and fallback |

**UI Utility Components:**
| Component | Purpose |
|-----------|---------|
| `ProfileModal.tsx` | User profile view and edit |
| `OutletSelector.tsx` | Multi-outlet picker UI |
| `DatePickerModal.tsx` | Calendar date range selector |
| `DatePickerPortal.tsx` | Portal-based date picker for z-index handling |
| `TimerDisplay.tsx` | Animated countdown for license timer display |
| `Admin Panel.tsx` | In-app admin functions pane |

### 6.6 API Client (`src/api.js`)

All HTTP communication goes through a centralised Axios instance defined in `src/api.js`. Key features:

- **Base URL** auto-configured from environment variables
- **JWT Injection:** Request interceptor automatically attaches `Authorization: Bearer <token>` header from `SecureStore`
- **401 Interception:** Response interceptor triggers forced logout via a navigation callback when the server returns 401 (expired/invalid token)
- **Outlet Header:** Custom `X-Outlet-Id` header injected for multi-outlet context routing
- **Upload API:** Separate Axios instance `uploadAPI` with multipart form data support for image uploads

### 6.7 Internationalisation (i18n)

The app supports four languages managed through the `translations.ts` utility (58,891 bytes):
- 🇬🇧 English
- 🇨🇳 Chinese (Simplified)
- 🇲🇾 Malay
- 🇮🇳 Tamil

`dishNameTranslations` provides localised dish name mappings; the active language is stored in `SettingsContext` and persisted to `AsyncStorage`.

### 6.8 Theming

Two visual themes (dark/light) are defined in `src/utils/themes.ts` and applied globally via `SettingsContext`. Theme tokens are passed as props to components rather than using a CSS-in-JS theme provider, maximising React Native compatibility.

---

## 7. Backend Architecture (REST API Server)

### 7.1 Server Initialisation (`server.js`)

The Express 5 server (`server.js`, 514 lines) bootstraps in this order:

1. **Environment Variables** — `dotenv` loads `.env` before anything else
2. **Database Connection** — `connectDB()` establishes the MS SQL Server pool
3. **File System** — `uploads/` directory created if absent (Multer target)
4. **Middleware Chain** — In order:
   - Trust Proxy (for hosted deployments behind nginx/load balancer)
   - CORS with explicit allowed headers (`X-Outlet-Id`, `Authorization`)
   - `express.json({ limit: '50mb' })` — Large menu image payloads
   - Request tracking middleware (metrics aggregation)
   - Response time logging
5. **Background Jobs** — `startLicenseUpdater()` and `startSessionCleanup()` cron jobs
6. **Routes** — All route modules mounted (see §9)
7. **Queue** — Bull `salesQueue` initialised for background processing

### 7.2 Middleware Architecture

| Middleware | File | Applied To | Purpose |
|-----------|------|-----------|---------|
| `authenticateToken` | `middleware/auth.js` | Protected routes | JWT validation |
| `apiLimiter` | `server.js` | Most API routes | 60 req/min per IP |
| `loginLimiter` | `server.js` | `/api/auth` | 10 req/15min per IP |
| `speedLimiter` | `server.js` | Sales routes | Progressive delay after 50 req |
| `updateSessionActivity` | `middleware/sessionActivity.js` | All `/api` | Updates last-seen timestamp |
| `cache` | `middleware/cache.js` | GET endpoints | In-memory response cache |
| `rateLimiter` | `middleware/rateLimiter.js` | Configurable | Per-route rate control |
| `monitor` | `middleware/monitor.js` | Internal | Server health tracking |

### 7.3 Route Module Architecture

```
/api/auth          → authRoutes.js        (Login, register, token refresh)
/api/admin         → adminRoutes.js       (Owner management, license admin — 65KB)
/api/license       → adminRoutes.js       (License checks, same module)
/api/dishgroups    → dishGroupRoutes.js   (Category CRUD)
/api/dishitems     → dishItemRoutes.js    (Menu item CRUD + image upload)
/api/sales         → salesRoutes.js       (Create, retrieve sales records)
/api/company-settings → companySettingsRoutes.js (Business profile, GST)
/api/user          → paynowRoutes.js      (PayNow, UPI, payment mode config)
/api/owner         → ownerRoutes.js       (Owner dashboard data)
/api/cash-drawer   → cashDrawerRoutes.js  (Cash in/out tracking)
/api/outlet        → outletRoutes.js      (Multi-outlet config, YeahPay)
/api/yeahpay       → yeahpayRoutes.js     (YeahPay card terminal)
/api/dayend        → dayEndRoutes.js      (Day-end close process)
/api/email         → emailRoutes.js       (Email receipt dispatch)

System Endpoints (no auth):
GET /health        → Server health check (uptime, memory)
GET /status        → Deployment status
GET /metrics       → Full performance metrics (response times, p95, p99)
GET /monitor       → HTML monitoring dashboard
GET /api/singapore-time → Current SGT time
```

### 7.4 Controllers

Business logic is encapsulated in dedicated controller files:

| Controller | Size | Responsibility |
|-----------|------|---------------|
| `authController.js` | 14.7 KB | Login, logout, token management, password hashing |
| `salesController.js` | 51.6 KB | Sale creation, retrieval, voiding, reporting |
| `dishGroupController.js` | 26.8 KB | Category management, display ordering |
| `dishItemController.js` | 26.8 KB | Menu CRUD, image handling, bulk import |
| `dayEndController.js` | 17.9 KB | End-of-day summary, reconciliation |

### 7.5 Background Jobs (Cron)

| Job | File | Schedule | Purpose |
|-----|------|----------|---------|
| License Updater | `cron/licenseUpdater.js` | Periodic | Checks/updates license states for all users |
| Session Cleanup | `cron/sessionCleanup.js` | Periodic | Removes expired/stale sessions from DB |

### 7.6 Metrics & Observability

The server exposes a `/metrics` endpoint returning:
- Server uptime, memory usage (RSS, heap total, heap used)
- Active DB pool connections vs. idle
- Average response time, P95 and P99 latency
- Per-status-code request counts
- Last 10 recent requests log

This allows real-time monitoring without external tools.

---

## 8. Database Design & Schema

### 8.1 Database Connection Pool

The production database configuration (`config/db.js`) is tuned for high-load scenarios:

```javascript
pool: {
  max: 100,                     // Maximum simultaneous connections
  min: 20,                      // Always-warm minimum connections
  idleTimeoutMillis: 30000,     // 30s before releasing idle connections
  acquireTimeoutMillis: 60000   // 60s timeout waiting for a connection
}
```

The pool includes automatic reconnection logic — if the pool goes down (network glitch, SQL Server restart), a 10-second interval retry loop re-establishes connectivity automatically without server restart.

### 8.2 Core Table Groups

**User & Authentication Tables:**
| Table | Purpose |
|-------|---------|
| `Users` | User accounts (Id, Username, PasswordHash, Role, OwnerId, Email) |
| `Sessions` | Active JWT sessions with last-activity tracking |
| `user_preferences` | Per-user settings (payment modes JSON, UPI ID) |

**Menu & Inventory Tables:**
| Table | Purpose |
|-------|---------|
| `DishGroups` | Menu categories (Id, Name, DisplayOrder, IsActive, OwnerId) |
| `DishItems` | Menu items (Id, Name, Price, ImagePath, CategoryId, IsActive, IsOpenPrice, IsFavourite) |

**Sales & Financial Tables:**
| Table | Purpose |
|-------|---------|
| `Sales` | Transaction header (Id, Date, Total, Discount, PaymentMode, OutletId, CashierId) |
| `SaleItems` | Line items per sale (SaleId, DishItemId, Name, Price, Quantity) |
| `CashDrawer` | Cash-in / cash-out log entries |
| `DayEndRecords` | Daily reconciliation summaries |

**Configuration Tables:**
| Table | Purpose |
|-------|---------|
| `CompanySettings` | Business profile (name, address, logo, GST number, currency) |
| `Outlets` | Outlet definitions (Id, Name, OwnerId, DeviceSN, YeahPayEnabled) |
| `PaymentModes` | Available payment modes per owner |
| `Licenses` | Software license records (UserId, ExpiryDate, PlanType, IsActive) |

### 8.3 Multi-Tenancy via OwnerId

The system implements a **shared-schema, per-tenant isolation** model. Every data table that is owner-specific includes an `OwnerId` foreign key. When a staff member logs in:

```sql
SELECT 
    CASE 
        WHEN Role = 'staff' THEN OwnerId
        ELSE Id
    END as OwnerId
FROM Users 
WHERE Id = @userId
```

This ensures staff can only ever access data belonging to their assigned owner's account, and all queries automatically scope to the correct owner.

---

## 9. API Design & Endpoint Reference

### 9.1 Authentication Flow

```
POST /api/auth/login
  Body: { username, password }
  Response: { token: JWT, user: { id, username, role, ownerId, outletId } }

POST /api/auth/logout
  Header: Authorization: Bearer <token>
  Response: { success: true }
```

JWT tokens are signed with a secret from `.env`, include a configurable expiry, and are stored in `expo-secure-store` on the device (hardware-encrypted storage on Android).

### 9.2 Sales API

```
POST /api/sales
  Header: Authorization, X-Outlet-Id
  Body: { items[], total, discount, paymentMode, cashierId, outletId, receiptNo }
  Response: { saleId, receiptNo, success }

GET /api/sales?startDate=&endDate=&outletId=
  Response: { sales: [...], summary: { totalRevenue, totalTransactions } }

PUT /api/sales/:id/void
  Body: { voidReason, voidPassword }
  Response: { success, message }
```

### 9.3 Menu Management API

```
GET  /api/dishgroups          → List all categories
POST /api/dishgroups          → Create category
PUT  /api/dishgroups/:id      → Update category
DELETE /api/dishgroups/:id    → Delete category

GET  /api/dishitems           → List menu items (with category)
POST /api/dishitems           → Create item (multipart: image + JSON)
PUT  /api/dishitems/:id       → Update item
DELETE /api/dishitems/:id     → Delete item
POST /api/dishitems/bulk      → Bulk import from CSV/JSON
```

### 9.4 Payment Configuration API

```
GET /api/user/upi/:userId             → Retrieve UPI ID
PUT /api/user/upi                     → Update UPI ID
GET /api/user/payment-modes/:userId   → Get enabled payment modes
PUT /api/user/payment-modes           → Update payment mode configuration
```

### 9.5 Day-End API

```
POST /api/dayend/close
  Body: { outletId, cashierId, openingCash, closingCash, notes }
  Response: { report: { revenue, transactions, paymentBreakdown, variance } }

GET /api/dayend/history?outletId=&month=
  Response: { records: [...DayEndRecord] }
```

---

## 10. Printing Subsystem Architecture

One of the most technically complex aspects of SmartHawker is the multi-pathway printing system. The `UniversalPrinter.ts` (103,359 bytes) serves as the central abstraction layer.

### 10.1 Printer Strategy Pattern

```
┌──────────────────────────────────────────────────────────┐
│               UniversalPrinter (Facade)                   │
│  printReceipt(billData, printerType, config)             │
└─────┬───────────────┬───────────────────┬────────────────┘
      │               │                   │
      ▼               ▼                   ▼
┌──────────┐  ┌───────────────┐  ┌──────────────────────┐
│  Sunmi   │  │   Bluetooth   │  │   PDF / Share        │
│ Service  │  │   Printer     │  │   (Expo Print +      │
│ (Native) │  │   Service     │  │    Expo Sharing)     │
└──────────┘  └───────────────┘  └──────────────────────┘
```

### 10.2 Sunmi Printer Service (`SunmiPrinterService.ts`)

Sunmi is a Chinese manufacturer of Android POS hardware widely used in Singapore. Their devices (T2 Mini, V2 Pro, P2) include a built-in thermal receipt printer accessible via a native Android SDK.

`sunmi-printer-expo` is an Expo-compatible native module wrapping the Sunmi AIDL SDK. The service provides:

- `initPrinter()` — Initialise and bind to Sunmi printer service
- `printText(text)` — Standard text printing
- `printTextWithSize(text, size)` — Bold/large headers
- `printImageBase64(base64)` — Company logo printing
- `printQRCode(data, size, errorCorrection)` — PayNow QR on receipt
- `lineWrap(lines)` — Paper feeding
- `cutPaper()` — Auto-cut after receipt

The service uses lazy-loading — the module is only required if `Platform.OS === 'android'`, preventing crashes on iOS/web builds.

### 10.3 Bluetooth Printer Service (`BluetoothPrinterService.ts`)

For standard Android Bluetooth thermal printers (common 58mm and 80mm POS printers):

- **Android API ≥ 31:** Requests `BLUETOOTH_CONNECT` and `BLUETOOTH_SCAN` permissions at runtime
- **Android API < 31:** Requests `ACCESS_FINE_LOCATION` (required for classic Bluetooth discovery)
- **Web Platform:** Uses the Web Bluetooth API (`navigator.bluetooth`) for browser-based kiosk deployments
- Connects via device MAC address (stored in `AsyncStorage` after first pairing)
- Sends raw ESC/POS command bytes to the GATT write characteristic

### 10.4 PDF Bill Generation (`BillPDFGenerator.ts`)

When printing is not available (e.g., no printer connected), the system falls back to PDF generation:

1. `BillPDFGenerator.ts` renders the receipt as an HTML string with inline CSS
2. `expo-print` converts the HTML to a PDF file
3. `expo-sharing` allows the cashier to share the PDF via WhatsApp, email, or cloud drive
4. `expo-file-system` manages the temporary PDF file lifecycle

### 10.5 Receipt Content

Every receipt includes:
- Company logo (base64 embedded)
- Business name, address, GST registration number
- Receipt number and timestamp (Singapore timezone)
- Cashier name and outlet
- Itemised order with unit prices and quantities
- Subtotal, discount (if any), GST (if applicable), grand total
- Payment mode used
- PayNow / UPI QR code (if applicable)
- Footer thank-you message

---

## 11. Payment Integration Architecture

### 11.1 Payment Mode Registry

Payment modes are dynamically configurable per owner. The backend stores them as a JSON array in `user_preferences.payment_modes`. The frontend fetches and renders them in the payment modal:

```json
[
  { "id": "cash",    "name": "Cash",    "icon": "💵", "isActive": true,  "order": 1 },
  { "id": "paynow",  "name": "PayNow",  "icon": "📱", "isActive": true,  "order": 2 },
  { "id": "upi",     "name": "UPI",     "icon": "🇮🇳", "isActive": false, "order": 3 },
  { "id": "card",    "name": "YeahPay", "icon": "💳", "isActive": true,  "order": 4 }
]
```

### 11.2 PayNow (Singapore)

PayNow is Singapore's instant fund transfer system. SmartHawker integrates it as a **QR-display** integration:

1. Owner configures their PayNow UEN (business) or mobile number in `PayNowSettings.tsx`
2. At checkout, `PayNowQRPayment.tsx` generates a PayNow-compatible QR code string using `react-native-qrcode-svg`
3. The QR code encodes the amount, merchant reference, and PayNow ID following the Singapore NETS PayNow QR specification
4. Customer scans with any Singapore banking app (DBS PayLah!, OCBC Pay Anyone, UOB TMRW, etc.)
5. Cashier visually confirms receipt in their banking app before completing the transaction

### 11.3 UPI (India)

For Indian hawker stalls or stalls serving the Indian community:

1. Owner configures their UPI VPA (Virtual Payment Address) in `UPISettings.tsx`
2. `UPIQRPayment.tsx` generates a `upi://pay?pa=<vpa>&am=<amount>&cu=INR` URI as a QR code
3. Customer scans with any UPI app (GPay, PhonePe, Paytm, BHIM)
4. Cashier verifies payment confirmation message before completing sale

### 11.4 YeahPay Card Terminal

YeahPay is a Singapore-based payment gateway supporting card payments and PayNow via a physical card terminal device. This is the most sophisticated integration:

**Architecture:**
```
POS App → yeahpayservice.ts → YeahPay REST API → Card Terminal Hardware
                                                 ↓
                                    Customer taps card / scans PayNow
                                                 ↓
                          YeahPay API → Webhook/Poll Response → POS App
```

**Implementation:**
- `yeahpayRoutes.js` proxies requests to the YeahPay API (protecting API keys)
- `yeahpay.service.js` (backend) handles HMAC signing, device serial number authentication
- `services/yeahpayservice.ts` (frontend) calls two functions:
  - `processYeahPayCardPayment(amount, orderId)` — Initiates card/NFC tap
  - `processYeahPayPayNowPayment(amount, orderId)` — Initiates PayNow via terminal
- Outlet-specific device serial number (`DeviceSN`) and salt (`DeviceSalt`) stored in `Outlets` table
- Each outlet can have YeahPay independently enabled/disabled

---

## 12. Security Architecture

### 12.1 Authentication & Authorisation

| Layer | Mechanism | Detail |
|-------|-----------|--------|
| Password Storage | bcryptjs | Passwords hashed with bcrypt (cost factor 10+), never stored plain |
| Token Issuance | JWT (jsonwebtoken) | Signed HS256 tokens with configurable expiry |
| Token Storage | expo-secure-store | Hardware-encrypted Android Keystore storage |
| Route Protection | `authenticateToken` middleware | Applied to all protected routes server-side |
| Role Enforcement | DB query pattern | `OwnerId` lookup gates all data access |
| Session Tracking | `Sessions` table | All active tokens recorded; logout invalidates server-side |
| Session Cleanup | Cron job | Expired sessions purged automatically |

### 12.2 Network Security

| Control | Implementation |
|---------|---------------|
| Rate Limiting | 60 req/min general; 10 req/15min for login (anti-brute-force) |
| Speed Limiting | Progressive delay after 50 req/15min (protects DB) |
| HTTP Headers | `helmet` middleware sets CSP, X-Frame-Options, HSTS, etc. |
| CORS Policy | Explicit allowed origins, methods, and headers |
| Request Size | 50MB cap on JSON body (prevents memory exhaustion DoS) |
| SQL Injection | Parameterised queries via `mssql` `.input()` on all queries |

### 12.3 Application Security

| Feature | Implementation |
|---------|---------------|
| Auto-Logout | App goes background > 5 min → automatic logout |
| Void Protection | Void transactions require a separate void password |
| Image Validation | Multer file filter: only JPEG/PNG/GIF, max 5MB |
| Secure Credentials | All secrets in `.env` (never committed to git) |
| Token Refresh | Interceptor handles 401 → force logout gracefully |

---

## 13. Multi-Outlet & Role-Based Access

### 13.1 Role Hierarchy

```
Super Admin (Platform)
       │
       ▼
    Owner
    │    └── Outlet A
    │    └── Outlet B
    │    └── Outlet C (...)
    │
    ├── Staff (Outlet A)
    ├── Staff (Outlet B)
    └── Staff (Outlet C)
```

| Role | Can See | Can Do |
|------|---------|--------|
| **Owner** | All their outlets' data | Everything — settings, reports, voids, management |
| **Staff** | Only their assigned outlet's data | Take orders, process payments, print receipts |

### 13.2 Outlet Isolation

When a staff user logs in:
1. `AuthContext` stores the user's `outletId` from the login response
2. All API calls include `X-Outlet-Id` header
3. Backend resolves `OwnerId` from the staff user and scopes all queries accordingly
4. `OutletSelector.tsx` allows owners to switch between outlets before starting a shift

### 13.3 Multi-Outlet Data Flow

```
Staff Login (outletId: 3)
       ↓
AuthContext { user.outletId = 3, user.ownerId = 7 }
       ↓
API call: GET /api/dishitems
  Header: X-Outlet-Id: 3
  JWT includes: userId, role='staff', ownerId=7
       ↓
Backend resolves ownerId = 7
  Query: SELECT * FROM DishItems WHERE OwnerId = 7 AND IsActive = 1
       ↓
Staff sees owner's full menu for their outlet ✅
```

---

## 14. Performance & Scalability Design

### 14.1 Database Optimisation

| Strategy | Implementation |
|----------|---------------|
| Connection Pooling | 100 max / 20 min connections — supports ~600 concurrent users |
| Query Parameterisation | Prepared statements via `.input()` — DB-level plan caching |
| Reconnect Loop | Auto-reconnects every 10s if pool fails |
| Timeout Tuning | 60s connect + request timeout for robustness |

### 14.2 API Layer Optimisation

| Strategy | Implementation |
|----------|---------------|
| In-Memory Caching | `node-cache` caches GET responses for configured TTL |
| Response Time Tracking | P95 and P99 latency tracked via `/metrics` endpoint |
| Background Queues | Bull queue offloads sales post-processing from request path |
| Compression | `compression` middleware gzip-encodes all responses |

### 14.3 Frontend Optimisation

| Strategy | Implementation |
|----------|---------------|
| `useMemo` | Menu items, categories, cart totals computed only when deps change |
| `useCallback` | Event handlers memoised to prevent child re-renders |
| Lazy Image Loading | Menu images loaded from backend URL only on scroll-into-view |
| Pagination | MenuGrid paginates items (configurable columns × rows) |
| AsyncStorage caching | User preferences read from local cache on startup |

---

## 15. Deployment Architecture

### 15.1 Backend Deployment

```
Internet
    │
    ▼
Load Balancer / Reverse Proxy (e.g., Nginx / Cloudflare)
    │
    ▼
Node.js Express Server (port 5000)
    │
    ├── Process Manager (PM2 or systemd)
    │   └── Auto-restart on crash
    │
    ├── Microsoft SQL Server (cloud or on-prem)
    │   └── Connection pool: max 100
    │
    └── Redis (local or managed cloud Redis)
        └── Bull queue persistence
```

### 15.2 Mobile App Distribution

| Stage | Method |
|-------|--------|
| Development | `expo start` → Expo Go or Dev Client |
| Testing | `expo run:android` → Physical Android device |
| Production | **EAS Build** (`eas.json`) → APK/AAB for direct install or Play Store |

The `eas.json` configuration defines build profiles (development, preview, production). The app is signed with a dedicated keystore (`@abdulazmiunipro__unipro-pos-new.jks`).

### 15.3 Environment Configuration

**Backend `.env` key variables:**
```
DB_HOST=<SQL Server host>
DB_PORT=1433
DB_USER=<database user>
DB_PASSWORD=<database password>
DB_NAME=<database name>
JWT_SECRET=<strong random secret>
PORT=5000
NODE_ENV=production
```

**Frontend `.env` key variables:**
```
EXPO_PUBLIC_API_URL=<backend API URL>
```

---

## 16. Key Module Deep Dives

### 16.1 PosScreen — The Application Core

`PosScreen.tsx` (6,448 lines, 192KB) is the central hub of the application. It implements a **modal-driven single-screen architecture** where all features are accessible without leaving the main POS view:

**State Managed Locally in PosScreen:**
- `menuItems[]` — Full menu item list from API
- `cartItems[]` — Current active order
- `selectedCategory` — Active category filter
- `discount` / `discountType` — Order-level discount
- `showDayEnd` / `showSalesReport` / `showSettings` — Modal visibility flags
- `paymentMode` — Currently selected payment method
- `printerType` / `printerConfig` — Active printer configuration
- `currentPage` / `totalPages` — MenuGrid pagination state

**Key Flows within PosScreen:**
1. **Startup:** Load menu items, categories, company settings, payment modes, license status
2. **Order Taking:** Tap menu item → added to cart → adjust quantity → apply discount
3. **Checkout:** Select payment mode → generate QR (if digital) → process → print receipt
4. **Management:** Long-press or menu icon → reveal management modals (settings, dish management, reports)

### 16.2 License Management System

SmartHawker includes a full SaaS license management system:

```
Backend Cron (licenseUpdater.js)
    │ Periodically checks all user licenses
    ↓
Licenses table: ExpiryDate, IsActive, PlanType
    │
    ↓
Frontend: useLicenseCheck hook
    │ Called on app load and periodically via useLicenseTimer
    ↓
If license expired:
    → Display countdown timer in UI (TimerDisplay.tsx)
    → POS functionality progressively restricted
    → Grace period logic: warning shown X days before expiry
```

### 16.3 Day-End Process

`DayEndModal.tsx` (143KB) implements a comprehensive end-of-day workflow:

1. **Summary Generation:** Total revenue, transaction count, per-payment-mode breakdown
2. **Cash Reconciliation:** Expected cash (sales - payouts) vs. actual physical cash count
3. **Variance Calculation:** Over/short identification for cash management
4. **Day-End Report:** Printable summary via UniversalPrinter or PDF
5. **Record Sealing:** DayEnd record written to DB — prevents backdating changes
6. **Cash Drawer Reset:** Opening balance for next day configured

---

## 17. Data Flow Diagrams

### 17.1 Complete Sale Transaction Flow

```
Cashier taps menu item
        ↓
addToCart() → cartItems[] state update
        ↓
Cashier taps "Pay"
        ↓
BillPrompt: Show order summary
        ↓
Select Payment Mode
    ├─ Cash → Enter tendered amount → calculate change
    ├─ PayNow → Generate QR → Customer scans → Cashier confirms
    ├─ UPI → Generate QR → Customer scans → Cashier confirms
    └─ YeahPay → POST /api/yeahpay → Terminal prompts → Customer taps card
        ↓
POST /api/sales (body: items, total, paymentMode, outletId, cashierId)
    → JWT validated → OwnerId resolved → DB transaction:
        INSERT Sales → INSERT SaleItems → UPDATE DayEndRunning → COMMIT
    ← saleId, receiptNo returned
        ↓
UniversalPrinter.printReceipt(receiptData)
    → Detect printer → Send ESC/POS or PDF
        ↓
Cart cleared → Ready for next customer
```

### 17.2 Authentication Flow

```
User enters username + password
        ↓
POST /api/auth/login
    → loginLimiter (10 req/15min anti-brute-force)
    → Find user by username in Users table
    → bcrypt.compare(password, passwordHash)
    → If match: generate JWT { userId, role, ownerId, outletId }
    → INSERT into Sessions table
    ← Return { token, user }
        ↓
Frontend:
    → Store token in expo-secure-store (hardware encrypted)
    → Store user in AuthContext
    → Navigate to POS screen
        ↓
Every subsequent API call:
    → Axios interceptor reads token from SecureStore
    → Attaches Authorization: Bearer <token> header
    → Server validates JWT signature + expiry + session existence
```

---

## 18. Challenges & Solutions

| Challenge | Problem | Solution |
|-----------|---------|---------|
| **Printer Compatibility** | Dozens of different printer brands/protocols on the market | `UniversalPrinter.ts` abstraction layer with fallback chain: Sunmi → Bluetooth → PDF |
| **App Background Logout** | Image picker opening triggers background state → premature logout | `isImagePickerOpen` ref + 2-minute special timeout vs. 5-minute standard |
| **Multi-Outlet Data Isolation** | Staff must never see another owner's data | OwnerId pattern — every query scoped to resolved OwnerId, validated server-side |
| **Large PosScreen Complexity** | 6,448-line component hard to maintain | Extracted sub-components (MenuGrid, CartSection, all management modals) into separate files |
| **Payment Mode Flexibility** | Different stalls need different payment options | Dynamic payment mode registry stored as JSON, owner-configurable via UI |
| **Database Resilience** | SQL Server connection drops under load | Auto-reconnect loop in `db.js` with 10s retry interval |
| **Receipt Customisation** | Each business has different branding | CompanySettings drives all receipt fields: logo, address, GST, currency, footer |
| **Timezone Correctness** | Sales timestamps must be Singapore time | `moment-timezone` server-side, `/api/singapore-time` endpoint for device sync |
| **License Enforcement** | SaaS model requires license gates | `useLicenseCheck` + `useLicenseTimer` hooks + server-side cron for proactive expiry |
| **Concurrent Users** | 600 simultaneous cashiers hitting the API | DB pool of 100, Redis-backed Bull queue, rate limiting, compression |

---

## 19. Future Enhancements

| Enhancement | Description | Priority |
|-------------|-------------|----------|
| **Inventory Management** | Track stock levels per dish item, low-stock alerts | High |
| **Kitchen Display System (KDS)** | Real-time order display for kitchen staff over WebSocket | High |
| **Offline Mode** | Queue sales locally when internet is unavailable, sync on reconnect | High |
| **Table Management** | Assign orders to table numbers for dine-in scenarios | Medium |
| **Loyalty Program** | Customer points accumulation and redemption | Medium |
| **Push Notifications** | Real-time alerts for large orders, low stock | Medium |
| **Analytics Dashboard** | Charts for peak hours, best-selling items, revenue trends | Medium |
| **WhatsApp Receipt** | Send digital receipt directly via WhatsApp Business API | Medium |
| **IRAS GST Filing** | Auto-generate GST F5 return data from sales records | Low |
| **iOS Support** | Expand to iPad POS deployments (currently Android-focused) | Low |
| **Weighing Scale Integration** | For stalls selling by weight (seafood, deli) | Low |

---

## 20. Conclusion

SmartHawker is a production-grade, multi-tenant Point-of-Sale system that demonstrates the application of modern full-stack development practices to solve a real-world problem in Singapore's hawker ecosystem.

**Key Technical Achievements:**

1. **Universal Printing Abstraction** — A single `UniversalPrinter` interface transparently handles three distinct physical hardware paths (Sunmi native SDK, generic Bluetooth ESC/POS, PDF/share fallback), making the application hardware-agnostic.

2. **Secure Multi-Tenant Architecture** — The `OwnerId` pattern and JWT middleware chain ensure complete data isolation between business owners while allowing staff members to operate within their assigned scope.

3. **Robust Payment Ecosystem** — Three digital payment integrations (PayNow QR, UPI QR, YeahPay card terminal) alongside cash handling, all dynamically configurable per merchant without code changes.

4. **Production-Scale Backend** — Rate limiting, speed limiting, Bull queues, Redis, connection pooling (max 100), automatic reconnection, and built-in metrics — designed to serve 600+ concurrent users.

5. **Comprehensive Financial Controls** — Day-end reconciliation, cash drawer logging, void password protection, and sealed day-end records provide audit-quality financial tracking.

6. **Internationalised UX** — Full support for English, Chinese, Malay, and Tamil in a single APK — reflecting Singapore's multicultural hawker community.

The project successfully demonstrates expertise in **React Native / TypeScript** mobile development, **Node.js / Express** REST API design, **Microsoft SQL Server** database management, **third-party hardware SDK integration**, **payment gateway integration**, **software licensing systems**, and **cloud-connected SaaS architecture**.

---

*Document generated from live codebase analysis of SmartHawker POS — `Hawker_final_v` repository.*  
*Frontend: React Native (Expo ~54.0.0) | Backend: Node.js + Express 5 | Database: Microsoft SQL Server*
