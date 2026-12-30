# HurryBuy LK Security Specification

## 1. Data Invariants
1. **Strict Admin Gate**: Only an authenticated user with verified email `dinudadistribution@gmail.com` (`request.auth.token.email == 'dinudadistribution@gmail.com' && request.auth.token.email_verified == true`) has admin access.
2. **Supplier Link Isolation (Split Collection)**: Private sourcing links (`supplierLink`, `supplierName`, `supplierCost`, `privateNote`) are stored exclusively in `/productPrivate/{productId}` and are unreadable by non-admin clients.
3. **PII Isolation**: Customer shipping addresses, phones, and emails in `/orders/{orderId}` and `/adminNotifications/{notificationId}` are readable, listable, updatable, and deletable exclusively by the verified admin.
4. **Inventory Integrity**: Guest checkout may only decrement `stock` on `/products/{productId}` (`incoming.stock < existing.stock && incoming.stock >= 0`) together with `updatedAt == request.time`. Guests cannot modify prices, titles, images, descriptions, or raise stock.
5. **Atomic Notification Binding**: Creating an `/adminNotifications/{notificationId}` document requires `existsAfter(/databases/$(database)/documents/orders/$(incoming.orderId))` so notifications cannot be spoofed without a matching order written in the same atomic transaction.
6. **Immutable Timestamps & Keys**: `createdAt` must equal `request.time` on create and remain immutable on update. All document keys are strictly checked with `hasAll` / `hasOnly` and `affectedKeys().hasOnly()`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Admin Spoof via Unverified Email**: Authenticated user with `email: 'dinudadistribution@gmail.com'` and `email_verified: false` reading `/productPrivate/prod-1` -> **PERMISSION_DENIED**.
2. **Non-Admin Supplier Read**: Customer reading or listing `/productPrivate` -> **PERMISSION_DENIED**.
3. **Non-Admin Order Scraping**: Customer listing `/orders` or reading `/orders/ord-1` -> **PERMISSION_DENIED**.
4. **Price Tampering on Checkout**: Guest updating `/products/prod-1` with `{ price: 1, stock: 4, updatedAt: serverTimestamp() }` -> **PERMISSION_DENIED**.
5. **Negative Stock Attack**: Guest updating `/products/prod-1` with `{ stock: -5, updatedAt: serverTimestamp() }` -> **PERMISSION_DENIED**.
6. **Stock Inflation Attack**: Guest updating `/products/prod-1` with `{ stock: 999, updatedAt: serverTimestamp() }` -> **PERMISSION_DENIED**.
7. **Shadow Field Injection on Product**: Admin creating a product with an extra `isVerified: true` field -> **PERMISSION_DENIED**.
8. **Shadow Field Injection on Order**: Guest creating an order with `paymentStatus: 'Paid'` or `orderStatus: 'Shipped'` -> **PERMISSION_DENIED**.
9. **Client Timestamp Forgery**: Guest creating an order with backdated `createdAt` timestamp -> **PERMISSION_DENIED**.
10. **Oversized ID Poisoning**: Creating `/orders/<200-char-junk-id>` -> **PERMISSION_DENIED**.
11. **Orphan Notification Spoofing**: Creating `/adminNotifications/n-fake` without a matching `/orders/{orderId}` in the same transaction -> **PERMISSION_DENIED**.
12. **Unbounded Array Injection**: Creating a product with 25 images or an order with 100 line items -> **PERMISSION_DENIED**.
