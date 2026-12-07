import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerApiOperation {
  id: string;
  apiId: string;
  actorAlmodearUid: string;
  actorName: string;
  targetAlmodearUid?: string;
  targetName?: string;
  itemNumber?: string;
  itemTitle?: string;
  itemCount?: number;
  operationType:
    | 'availability_log'
    | 'client_time_log'
    | 'p2p_payment'
    | 'c2p_payment'
    | 'service_location'
    | 'external_trigger'
    | 'order_payment'
    | 'order_confirmation'
    | 'subscription_cycle'
    | 'subscription_cancel';
  payloadSummary: string;
  status: 'success' | 'failed';
  timestamp: string;
}

interface AuthContext {
  almodearUid: string;
  firebaseUid?: string;
  method: 'session' | 'api_key';
}

interface AuthenticatedRequest extends Request {
  authContext?: AuthContext;
}

interface SessionPayload {
  firebaseUid: string;
  almodearUid: string;
  iat: number;
  exp: number;
}

const serverOperations: ServerApiOperation[] = [];
const MAX_SERVER_OPS = 500;
const SESSION_TTL_SECONDS = 7200;
const SERVER_SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

// Maps SHA-256 hash of registered API tokens -> owner almodearUid
const registeredApiTokenHashes = new Map<string, string>();

function loadLocalFirebaseWebConfig(): { apiKey: string; projectId: string } {
  let fileApiKey = '';
  let fileProjectId = '';
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        apiKey?: string;
        projectId?: string;
      };
      fileApiKey = parsed.apiKey || '';
      fileProjectId = parsed.projectId || '';
    }
  } catch {
    // Ignore missing or unreadable local config file
  }
  return {
    apiKey: process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || fileApiKey,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || fileProjectId,
  };
}

const firebaseWebConfig = loadLocalFirebaseWebConfig();

function isValidAlmodearUid(uid: string): boolean {
  return typeof uid === 'string' && /^ALM-[A-Z0-9]{1,16}$/.test(uid);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `alm_sess_${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('alm_sess_')) return null;
  const raw = token.slice('alm_sess_'.length);
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !parsed ||
      !isValidAlmodearUid(parsed.almodearUid) ||
      typeof parsed.firebaseUid !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string } | null> {
  if (typeof idToken !== 'string' || idToken.split('.').length !== 3 || !firebaseWebConfig.apiKey) {
    return null;
  }
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { users?: { localId?: string }[] };
    const localId = data.users?.[0]?.localId;
    if (!localId) return null;
    return { uid: localId };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function requireAlmodearAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const bearer = extractBearerToken(req);
  if (!bearer) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const session = verifySessionToken(bearer);
  if (session) {
    req.authContext = {
      almodearUid: session.almodearUid,
      firebaseUid: session.firebaseUid,
      method: 'session',
    };
    next();
    return;
  }

  const tokenHash = hashToken(bearer);
  const ownerUid = registeredApiTokenHashes.get(tokenHash);
  if (ownerUid && isValidAlmodearUid(ownerUid)) {
    req.authContext = {
      almodearUid: ownerUid,
      method: 'api_key',
    };
    next();
    return;
  }

  res.status(401).json({ error: 'Invalid or expired authentication token.' });
}

function ensureUidOwnership(req: AuthenticatedRequest, res: Response, targetUid: string): boolean {
  if (!req.authContext) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }
  if (req.authContext.almodearUid !== targetUid) {
    res.status(403).json({
      error: 'Forbidden: Bearer token is not authorized for this Almodear UID.',
    });
    return false;
  }
  return true;
}

function recordServerOperation(op: Omit<ServerApiOperation, 'id' | 'timestamp'>): ServerApiOperation {
  const entry: ServerApiOperation = {
    ...op,
    id: `op_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    timestamp: new Date().toISOString(),
  };
  serverOperations.unshift(entry);
  if (serverOperations.length > MAX_SERVER_OPS) {
    serverOperations.length = MAX_SERVER_OPS;
  }
  return entry;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  // Public health check
  app.get('/api/almodear/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'almodear-network-economy-api', timestamp: new Date().toISOString() });
  });

  // Exchange Firebase ID token for a signed Almodear API session token
  app.post('/api/almodear/auth/session', async (req: Request, res: Response) => {
    const { idToken, almodearUid } = req.body ?? {};
    const cleanUid = String(almodearUid || '').trim();
    if (!isValidAlmodearUid(cleanUid) || typeof idToken !== 'string') {
      res.status(400).json({ error: 'Valid Firebase idToken and Almodear UID are required.' });
      return;
    }

    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'Unable to verify user identity token.' });
      return;
    }

    const now = Date.now();
    const token = signSessionToken({
      firebaseUid: verified.uid,
      almodearUid: cleanUid,
      iat: now,
      exp: now + SESSION_TTL_SECONDS * 1000,
    });
    res.status(200).json({
      token,
      almodearUid: cleanUid,
      expiresInSeconds: SESSION_TTL_SECONDS,
    });
  });

  // Register a user-generated API key token for external curl / webhook usage
  app.post(
    '/api/almodear/:uid/tokens',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { apiKeyToken } = req.body ?? {};
      if (typeof apiKeyToken !== 'string' || !/^alm_live_[A-Za-z0-9_-]{16,96}$/.test(apiKeyToken)) {
        res.status(400).json({ error: 'Invalid API key token format.' });
        return;
      }

      if (registeredApiTokenHashes.size > 1000) {
        const oldestKey = registeredApiTokenHashes.keys().next().value;
        if (oldestKey) registeredApiTokenHashes.delete(oldestKey);
      }
      registeredApiTokenHashes.set(hashToken(apiKeyToken), uid);
      res.status(201).json({ status: 'registered', almodearUid: uid });
    }
  );

  // 1. Time Availability Log initiated by Almodear UID
  app.post(
    '/api/almodear/:uid/availability',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format (expected ALM-1, ALM-2, etc.).' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, apiId, isOnline, durationMinutes } = req.body ?? {};
      const mins = Number(durationMinutes ?? 0);
      if (
        typeof actorName !== 'string' ||
        actorName.trim().length === 0 ||
        !Number.isFinite(mins) ||
        mins < 0 ||
        mins > 1440
      ) {
        res.status(400).json({ error: 'Invalid actorName or durationMinutes (0-1440).' });
        return;
      }
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        operationType: 'availability_log',
        payloadSummary: `Availability ${isOnline ? 'ONLINE' : 'OFFLINE'} · ${mins}m logged`,
        status: 'success',
      });
      res.status(201).json({ status: 'recorded', operation: op });
    }
  );

  // 2. Client Time Log initiated by Almodear UID (no self-serving)
  app.post(
    '/api/almodear/:uid/client-logs',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, targetAlmodearUid, targetName, apiId, durationMinutes, demandTier } =
        req.body ?? {};
      const targetUid = typeof targetAlmodearUid === 'string' ? targetAlmodearUid.trim() : '';
      if (targetUid && targetUid === uid) {
        res.status(400).json({ error: 'Self-serving blocked: same Almodear UID cannot serve itself.' });
        return;
      }
      const mins = Number(durationMinutes ?? 0);
      if (
        typeof actorName !== 'string' ||
        actorName.trim().length === 0 ||
        !Number.isFinite(mins) ||
        mins <= 0 ||
        mins > 1440
      ) {
        res.status(400).json({ error: 'Invalid client time log payload.' });
        return;
      }
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        targetAlmodearUid: targetUid ? targetUid.slice(0, 32) : undefined,
        targetName: typeof targetName === 'string' ? targetName.trim().slice(0, 80) : undefined,
        operationType: 'client_time_log',
        payloadSummary: `Client session ${mins}m (${String(demandTier || 'medium').toUpperCase()})`,
        status: 'success',
      });
      res.status(201).json({ status: 'recorded', operation: op });
    }
  );

  // 3. Person-to-Person Payment (Time-Equivalent Transfer + optional item metadata, no self-paying)
  app.post(
    '/api/almodear/:uid/p2p-payment',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const {
        actorName,
        targetAlmodearUid,
        targetName,
        apiId,
        hoursAmount,
        usdValue,
        itemNumber,
        itemTitle,
        itemCount,
      } = req.body ?? {};
      const targetUid = String(targetAlmodearUid || '').trim();
      if (!isValidAlmodearUid(targetUid)) {
        res.status(400).json({ error: 'Invalid target Almodear UID.' });
        return;
      }
      if (targetUid === uid) {
        res.status(400).json({ error: 'Self-payment blocked: same Almodear UID cannot pay itself.' });
        return;
      }
      const hrs = Number(hoursAmount ?? 0);
      const usd = Number(usdValue ?? 0);
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        !Number.isFinite(hrs) ||
        hrs <= 0 ||
        !Number.isFinite(usd) ||
        usd < 0
      ) {
        res.status(400).json({ error: 'Invalid P2P payment payload.' });
        return;
      }
      const countNum = itemCount !== undefined ? Number(itemCount) : undefined;
      const validCount = countNum !== undefined && Number.isFinite(countNum) && countNum > 0 ? Math.floor(countNum) : undefined;
      const itemTag = itemNumber
        ? ` · Item ${String(itemNumber).slice(0, 32)} (${String(itemTitle || '').slice(0, 60)}) x${validCount ?? 1}`
        : '';
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        targetAlmodearUid: targetUid,
        targetName: typeof targetName === 'string' ? targetName.trim().slice(0, 80) : targetUid,
        itemNumber: typeof itemNumber === 'string' ? itemNumber.slice(0, 32) : undefined,
        itemTitle: typeof itemTitle === 'string' ? itemTitle.slice(0, 120) : undefined,
        itemCount: validCount,
        operationType: 'p2p_payment',
        payloadSummary: `P2P transfer ${hrs.toFixed(2)}h ($${usd.toFixed(2)} eq.)${itemTag}`,
        status: 'success',
      });
      res.status(201).json({ status: 'settled', operation: op });
    }
  );

  // 4. Clients-to-Person Payment (with optional item metadata)
  app.post(
    '/api/almodear/:uid/c2p-payment',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, clientCount, totalHours, totalUsd, apiId, itemNumber, itemTitle, itemCount } =
        req.body ?? {};
      const count = Number(clientCount ?? 1);
      const hrs = Number(totalHours ?? 0);
      const usd = Number(totalUsd ?? 0);
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        !Number.isFinite(count) ||
        count < 1 ||
        !Number.isFinite(hrs) ||
        hrs <= 0 ||
        !Number.isFinite(usd) ||
        usd < 0
      ) {
        res.status(400).json({ error: 'Invalid C2P batch payment payload.' });
        return;
      }
      const qtyNum = itemCount !== undefined ? Number(itemCount) : undefined;
      const validQty = qtyNum !== undefined && Number.isFinite(qtyNum) && qtyNum > 0 ? Math.floor(qtyNum) : undefined;
      const itemTag = itemNumber ? ` · Item ${String(itemNumber).slice(0, 32)} x${validQty ?? 1}` : '';
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        itemNumber: typeof itemNumber === 'string' ? itemNumber.slice(0, 32) : undefined,
        itemTitle: typeof itemTitle === 'string' ? itemTitle.slice(0, 120) : undefined,
        itemCount: validQty,
        operationType: 'c2p_payment',
        payloadSummary: `Clients-to-Person batch (${Math.floor(count)} clients · ${hrs.toFixed(2)}h · $${usd.toFixed(2)})${itemTag}`,
        status: 'success',
      });
      res.status(201).json({ status: 'settled', operation: op });
    }
  );

  // 5. Menu Item Order Payment (adds paid item info & count under buyer/seller UIDs)
  app.post(
    '/api/almodear/:uid/order-payment',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid buyer Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const {
        actorName,
        targetAlmodearUid,
        targetName,
        itemNumber,
        itemTitle,
        itemCount,
        paymentMode,
        hoursAmount,
        usdValue,
        apiId,
      } = req.body ?? {};
      const sellerUid = String(targetAlmodearUid || '').trim();
      if (!isValidAlmodearUid(sellerUid)) {
        res.status(400).json({ error: 'Invalid seller Almodear UID.' });
        return;
      }
      if (sellerUid === uid) {
        res.status(400).json({ error: 'Self-order blocked: same Almodear UID cannot order from itself.' });
        return;
      }
      const qty = Number(itemCount ?? 1);
      const hrs = Number(hoursAmount ?? 0);
      const usd = Number(usdValue ?? 0);
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        typeof itemNumber !== 'string' ||
        !itemNumber.trim() ||
        !Number.isFinite(qty) ||
        qty < 1 ||
        !Number.isFinite(hrs) ||
        hrs < 0 ||
        !Number.isFinite(usd) ||
        usd < 0
      ) {
        res.status(400).json({
          error: 'Invalid order payment payload (requires actorName, itemNumber, itemCount >= 1).',
        });
        return;
      }
      const cleanQty = Math.floor(qty);
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        targetAlmodearUid: sellerUid,
        targetName: typeof targetName === 'string' ? targetName.trim().slice(0, 80) : sellerUid,
        itemNumber: itemNumber.trim().slice(0, 32),
        itemTitle: typeof itemTitle === 'string' ? itemTitle.trim().slice(0, 120) : itemNumber.trim(),
        itemCount: cleanQty,
        operationType: 'order_payment',
        payloadSummary: `Order ${itemNumber.trim()} (${String(itemTitle || '').slice(0, 60)}) x${cleanQty} · ${String(paymentMode || 'one_time')} · ${hrs.toFixed(2)}h ($${usd.toFixed(2)})`,
        status: 'success',
      });
      res.status(201).json({ status: 'awaiting_confirmation', operation: op });
    }
  );

  // 6. Order Confirmation under buyer UID
  app.post(
    '/api/almodear/:uid/order-confirmation',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid buyer Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, orderId, itemNumber, itemTitle, itemCount, targetAlmodearUid, targetName, apiId } =
        req.body ?? {};
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        typeof itemNumber !== 'string' ||
        !itemNumber.trim()
      ) {
        res.status(400).json({ error: 'Invalid order confirmation payload.' });
        return;
      }
      const qty = Number(itemCount ?? 1);
      const cleanQty = Number.isFinite(qty) && qty >= 1 ? Math.floor(qty) : 1;
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        targetAlmodearUid: typeof targetAlmodearUid === 'string' ? targetAlmodearUid.slice(0, 32) : undefined,
        targetName: typeof targetName === 'string' ? targetName.trim().slice(0, 80) : undefined,
        itemNumber: itemNumber.trim().slice(0, 32),
        itemTitle: typeof itemTitle === 'string' ? itemTitle.trim().slice(0, 120) : itemNumber.trim(),
        itemCount: cleanQty,
        operationType: 'order_confirmation',
        payloadSummary: `Confirmed receipt of ${itemNumber.trim()} x${cleanQty}${orderId ? ` (Order ${String(orderId).slice(0, 24)})` : ''}`,
        status: 'success',
      });
      res.status(200).json({ status: 'confirmed', operation: op });
    }
  );

  // 7. Subscriptions Cycle & Cancellation under subscriber UID
  app.post(
    '/api/almodear/:uid/subscriptions',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid subscriber Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const {
        actorName,
        targetAlmodearUid,
        targetName,
        itemNumber,
        title,
        interval,
        hoursPerCycle,
        isPlatformFee,
        apiId,
      } = req.body ?? {};
      const hrs = Number(hoursPerCycle ?? 0);
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        typeof title !== 'string' ||
        !title.trim() ||
        !Number.isFinite(hrs) ||
        hrs < 0
      ) {
        res.status(400).json({ error: 'Invalid subscription payload.' });
        return;
      }
      if (targetAlmodearUid && String(targetAlmodearUid).trim() === uid && !isPlatformFee) {
        res.status(400).json({ error: 'Self-subscription blocked: same UID cannot subscribe to itself.' });
        return;
      }
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        targetAlmodearUid: typeof targetAlmodearUid === 'string' ? targetAlmodearUid.slice(0, 32) : undefined,
        targetName: typeof targetName === 'string' ? targetName.trim().slice(0, 80) : undefined,
        itemNumber: typeof itemNumber === 'string' ? itemNumber.slice(0, 32) : undefined,
        itemTitle: title.trim().slice(0, 120),
        operationType: 'subscription_cycle',
        payloadSummary: `Subscription ${String(interval || 'monthly').toUpperCase()} · ${title.trim().slice(0, 60)} · ${hrs.toFixed(2)}h/cycle${isPlatformFee ? ' (Platform Fee)' : ''}`,
        status: 'success',
      });
      res.status(201).json({ status: 'active', operation: op });
    }
  );

  app.post(
    '/api/almodear/:uid/subscriptions/:subId/cancel',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      const subId = String(req.params.subId || '');
      if (!isValidAlmodearUid(uid) || !subId) {
        res.status(400).json({ error: 'Invalid Almodear UID or subscription ID.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, title, nextDueDate, apiId } = req.body ?? {};
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: typeof actorName === 'string' && actorName.trim() ? actorName.trim().slice(0, 80) : uid,
        itemTitle: typeof title === 'string' ? title.slice(0, 120) : subId,
        operationType: 'subscription_cancel',
        payloadSummary: `Cancelled subscription ${subId} effective next due payment (${String(nextDueDate || 'next cycle')})`,
        status: 'success',
      });
      res.status(200).json({ status: 'cancel_at_next_due', subscriptionId: subId, operation: op });
    }
  );

  // 8. Service Location Update
  app.post(
    '/api/almodear/:uid/location',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const { actorName, lat, lng, scope, district, city, country, apiId } = req.body ?? {};
      const numLat = Number(lat);
      const numLng = Number(lng);
      if (
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        !Number.isFinite(numLat) ||
        !Number.isFinite(numLng) ||
        numLat < -90 ||
        numLat > 90 ||
        numLng < -180 ||
        numLng > 180
      ) {
        res.status(400).json({ error: 'Invalid service location coordinates.' });
        return;
      }
      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        operationType: 'service_location',
        payloadSummary: `Location ${String(scope || 'city').toUpperCase()} (${district || ''}, ${city || ''}, ${country || ''}) [${numLat.toFixed(4)}, ${numLng.toFixed(4)}]`,
        status: 'success',
      });
      res.status(201).json({ status: 'updated', operation: op });
    }
  );

  // 9. External Platform Listener to Trigger Offered Services
  app.post(
    '/api/almodear/webhook/trigger',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { almodearUid, actorName, externalPlatform, serviceTitle, apiId, eventName } =
        req.body ?? {};
      const uid = String(almodearUid || '').trim();
      if (
        !isValidAlmodearUid(uid) ||
        typeof actorName !== 'string' ||
        !actorName.trim() ||
        typeof serviceTitle !== 'string' ||
        !serviceTitle.trim()
      ) {
        res.status(400).json({ error: 'Missing required almodearUid, actorName, or serviceTitle.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const op = recordServerOperation({
        apiId: typeof apiId === 'string' && apiId ? apiId : 'default',
        actorAlmodearUid: uid,
        actorName: actorName.trim().slice(0, 80),
        operationType: 'external_trigger',
        payloadSummary: `External trigger [${String(externalPlatform || 'Partner').slice(0, 40)}] -> ${String(eventName || 'service.dispatch')}: ${serviceTitle.trim().slice(0, 80)}`,
        status: 'success',
      });
      res.status(200).json({
        triggered: true,
        dispatchedService: serviceTitle.trim(),
        operation: op,
      });
    }
  );

  // Read operations by UID (requires matching owner auth)
  app.get(
    '/api/almodear/:uid/operations',
    requireAlmodearAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = String(req.params.uid || '');
      if (!isValidAlmodearUid(uid)) {
        res.status(400).json({ error: 'Invalid Almodear UID format.' });
        return;
      }
      if (!ensureUidOwnership(req, res, uid)) return;

      const matching = serverOperations.filter(
        (op) => op.actorAlmodearUid === uid || op.targetAlmodearUid === uid
      );
      res.json({ operations: matching.slice(0, 100) });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Almodear server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Almodear server:', err);
  process.exit(1);
});
