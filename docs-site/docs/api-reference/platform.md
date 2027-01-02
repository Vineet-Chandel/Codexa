---
sidebar_position: 15
title: "Platform"
description: "API reference for platform utilities like feedback, support, and payments."
---

# API Reference — Platform

Endpoints for platform-wide utilities, billing, and support.

## Feedback and Support

### POST `/api/feedback`

Submit user feedback about the CodeSarthi platform.

**Auth**: `userAuth`

**Request body:**

```json
{
  "rating": 5,
  "comment": "Great verification pipeline!",
  "feature": "TeamOS"
}
```

---

### POST `/api/support-request`

Submit a support ticket.

**Auth**: `userAuth`

**Request body:**

```json
{
  "subject": "Cannot connect GitHub repo",
  "description": "Getting a 403 error when trying to connect.",
  "category": "technical"
}
```

---

### GET `/api/support-request`

List the user's past support tickets.

**Auth**: `userAuth`

## Newsletter

### POST `/api/newsletter/subscribe`

Subscribe to the CodeSarthi newsletter.

**Auth**: None (Public)

**Request body:**

```json
{
  "email": "user@example.com"
}
```

---

### POST `/api/newsletter/unsubscribe`

Unsubscribe from the newsletter.

**Auth**: None (Public)

## Billing and Payments

Payment endpoints integrate with Razorpay for upgrading to the Pro tier.

### POST `/api/payment/create-order`

Create a Razorpay order for subscription upgrade.

**Auth**: `userAuth`

**Request body:**

```json
{
  "planId": "plan_abc123",
  "billingCycle": "monthly"
}
```

**Response:**

```json
{
  "orderId": "order_xyz789",
  "amount": 999,
  "currency": "INR",
  "key": "rzp_test_..."
}
```

---

### POST `/api/payment/verify`

Verify the Razorpay payment signature after client-side checkout completes.

**Auth**: `userAuth`

**Request body:**

```json
{
  "razorpay_order_id": "...",
  "razorpay_payment_id": "...",
  "razorpay_signature": "..."
}
```

On success, updates the user's `tier` to `Saarthi Pro`.
