const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');

require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

const connectDB = require('../../config/db');
const app = require('../../app');
const User = require('../../models/User');
const mongoose = require('mongoose');

let server;
let baseUrl;
let customerToken = '';
let adminToken = '';

test.before(async () => {
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  const secret = process.env.JWT_SECRET || 'tiffinlink_super_secret_jwt_access_key_2026';
  const customer = await User.findOne({ role: 'customer', isActive: { $ne: false } }).lean();
  const admin = await User.findOne({ role: 'admin', isActive: { $ne: false } }).lean();

  if (customer) {
    customerToken = jwt.sign({ userId: customer._id.toString() }, secret, { expiresIn: '1h' });
  }
  if (admin) {
    adminToken = jwt.sign({ userId: admin._id.toString() }, secret, { expiresIn: '1h' });
  }
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test('Regression: Root health check and existing marketplace endpoints work', async () => {
  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 200);
  const rootJson = await rootRes.json();
  assert.equal(rootJson.status, 'online');

  const provRes = await fetch(`${baseUrl}/api/providers`);
  assert.equal(provRes.status, 200);

  const catRes = await fetch(`${baseUrl}/api/categories`);
  assert.equal(catRes.status, 200);
});

test('Security: AI endpoints reject unauthenticated requests and enforce RBAC', async () => {
  const unauthMatch = await fetch(`${baseUrl}/api/ai/provider-matching`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(unauthMatch.status, 401);

  if (customerToken) {
    const forbiddenFraud = await fetch(`${baseUrl}/api/ai/fraud-analysis`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(forbiddenFraud.status, 403);
  }
});

test('AI Status & Graceful Fallback when Python AI service is offline or online', async () => {
  const statusRes = await fetch(`${baseUrl}/api/ai/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.success, true);
  assert.ok(statusJson.featureFlags);

  if (customerToken) {
    const matchRes = await fetch(`${baseUrl}/api/ai/provider-matching`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`
      },
      body: JSON.stringify({ dietary: 'Veg', budget: 150 })
    });
    assert.equal(matchRes.status, 200);
    const matchJson = await matchRes.json();
    assert.equal(matchJson.success, true);
    assert.ok(Array.isArray(matchJson.data.recommendations));

    const mealRes = await fetch(`${baseUrl}/api/ai/meal-recommendations?limit=5`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(mealRes.status, 200);
    const mealJson = await mealRes.json();
    assert.equal(mealJson.success, true);
    assert.ok(Array.isArray(mealJson.data.recommendations));

    const assistantRes = await fetch(`${baseUrl}/api/ai/assistant/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`
      },
      body: JSON.stringify({ query: 'Where is my order?' })
    });
    assert.equal(assistantRes.status, 200);
    const assistantJson = await assistantRes.json();
    assert.equal(assistantJson.success, true);
    assert.ok(typeof assistantJson.data.answer === 'string');
  }

  if (adminToken) {
    const forecastRes = await fetch(`${baseUrl}/api/ai/demand-forecast?horizonDays=7`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(forecastRes.status, 200);
    const forecastJson = await forecastRes.json();
    assert.equal(forecastJson.success, true);
  }
});

test('Public Guest AI Discovery & Assistant endpoints work without PII', async () => {
  const pubMatch = await fetch(`${baseUrl}/api/ai/public/provider-matching`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dietary: 'Veg' })
  });
  assert.equal(pubMatch.status, 200);
  const pubMatchJson = await pubMatch.json();
  assert.equal(pubMatchJson.success, true);
  assert.ok(Array.isArray(pubMatchJson.data.recommendations));

  const pubMeals = await fetch(`${baseUrl}/api/ai/public/meal-recommendations?limit=4`);
  assert.equal(pubMeals.status, 200);
  const pubMealsJson = await pubMeals.json();
  assert.equal(pubMealsJson.success, true);

  const pubChat = await fetch(`${baseUrl}/api/ai/public/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'Best veg kitchens' })
  });
  assert.equal(pubChat.status, 200);
  const pubChatJson = await pubChat.json();
  assert.equal(pubChatJson.success, true);
  assert.ok(typeof pubChatJson.data.answer === 'string');
});
