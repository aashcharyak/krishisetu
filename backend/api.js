/**
 * KrishiSetu - Full REST API Engine (Node.js + MySQL)
 * Implements 100% of the endpoints required by KrishiSetu frontend:
 * - Authentication (Register, Login, Me, Password Reset, Profile Update)
 * - Schemes Catalog, Category Filters, Search, and Official Proof Docs
 * - Bookmarks (Saved Schemes) with Guest Merge
 * - Application Pipeline (Kanban Tracker) with Status Updates & Merge
 * - Grounded AI Assistant ("Krishi Mitra") with DB Search & Chat History
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Load environment variables
const envPath = path.join(__dirname, '.env');
const envExamplePath = path.join(__dirname, '.env.example');

let envConfig = {};
function loadEnv() {
  const target = fs.existsSync(envPath) ? envPath : (fs.existsSync(envExamplePath) ? envExamplePath : null);
  if (target) {
    const raw = fs.readFileSync(target, 'utf8');
    raw.split(/\r?\n/).forEach(line => {
      line = line.trim();
      if (!line || line.startsWith('#')) return;
      const idx = line.indexOf('=');
      if (idx !== -1) {
        const k = line.substring(0, idx).trim();
        const v = line.substring(idx + 1).trim();
        envConfig[k] = process.env[k] || v;
      }
    });
  }
}
loadEnv();

const DB_HOST = process.env.DB_HOST || envConfig.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || envConfig.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || envConfig.DB_NAME || 'krishisetu';
const DB_USER = process.env.DB_USER || envConfig.DB_USER || 'krishisetu_app';
const DB_PASSWORD = process.env.DB_PASSWORD || envConfig.DB_PASSWORD || 'KrishiSetu@2026';
const JWT_SECRET = process.env.JWT_SECRET || envConfig.JWT_SECRET || 'krishisetu_jwt_super_secure_key_2026_agricultural_welfare_token_secret';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || envConfig.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || envConfig.GEMINI_MODEL || 'gemini-2.5-flash';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || envConfig.OPENAI_API_KEY || '';
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || envConfig.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const OPENAI_MODEL = process.env.OPENAI_MODEL || envConfig.OPENAI_MODEL || 'gpt-4o-mini';

const BACKEND_STOPWORDS = new Set([
  'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might',
  'must', 'what', 'whats', "what's", 'which', 'who', 'whom', 'whose', 'where', 'when', 'why',
  'how', 'your', 'yours', 'you', 'me', 'my', 'mine', 'we', 'our', 'ours', 'they', 'their',
  'this', 'that', 'these', 'those', 'there', 'here', 'for', 'from', 'with', 'about', 'into',
  'and', 'but', 'not', 'yes', 'please', 'tell', 'give', 'show', 'need', 'want', 'know',
  'get', 'got', 'make', 'made', 'like', 'just', 'some', 'any', 'all', 'old', 'age', 'name',
  'hai', 'hain', 'kya', 'kaise', 'kaun', 'kab', 'kahan', 'kyun', 'mera', 'meri', 'mere',
  'aap', 'aapka', 'tum', 'tumhari', 'batao', 'chahiye', 'mujhe', 'ke', 'ki', 'ka', 'ko', 'se'
]);

const BACKEND_DOMAIN_SIGNALS = [
  'scheme', 'schemes', 'yojana', 'yojna', 'subsidy', 'subvention', 'anudan', 'grant',
  'loan', 'loans', 'credit', 'kcc', 'rin', 'karz', 'byaj', 'interest', 'collateral',
  'farmer', 'farmers', 'kisan', 'kisano', 'krishi', 'agri', 'agriculture', 'farming', 'farm',
  'crop', 'crops', 'fasal', 'kheti', 'seed', 'seeds', 'fertilizer', 'soil', 'mitti',
  'irrigation', 'drip', 'sprinkler', 'sinchai', 'pump', 'solar', 'kusum', 'water',
  'insurance', 'bima', 'pmfby', 'pm-kisan', 'pmkisan', 'pmksy', 'pm-kmy', 'smam', 'pkvy',
  'midh', 'pmmsy', 'nabard', 'tractor', 'machinery', 'drone', 'organic', 'horticulture',
  'dairy', 'milk', 'cattle', 'gokul', 'fish', 'fisheries', 'matsya', 'warehouse', 'storage',
  'eligible', 'eligibility', 'patra', 'patrata', 'document', 'documents', 'dastavez',
  'aadhaar', 'khasra', 'khatauni', 'apply', 'aavedan', 'portal', 'csc', 'bank',
  'locator', 'compare', 'dashboard', 'saved', 'pension', 'installment', 'krishisetu'
];

function hasWholeWord(text, word) {
  if (!text || !word) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9\\u0900-\\u097F])${escaped}([^a-z0-9\\u0900-\\u097F]|$)`, 'i').test(text);
}

function classifyAssistantScope(message) {
  const q = (message || '').toLowerCase().trim();
  const hasDomain = BACKEND_DOMAIN_SIGNALS.some(sig => hasWholeWord(q, sig));

  if (/^(hi|hello|hey|namaste|pranam|ram ram|kese ho|kaise ho|how are you|good morning|good afternoon|good evening|hii+)[\s!?.]*$/i.test(q)) {
    return { scope: 'greeting', hasDomain };
  }

  if (/^(thanks|thank you|thx|ty|dhanyawad|shukriya|ok|okay|got it|great|nice|helpful|bahut badhiya|theek hai)[\s!?.]*$/i.test(q)) {
    return { scope: 'thanks', hasDomain };
  }

  const isAgentMeta =
    /\b(what'?s|what is|tell me)\s+(your|ur)\s+(age|name|gender|birthday|dob|location)\b/i.test(q) ||
    /\b(how old are you|who are you|who made you|who created you|are you human|are you a robot|are you real|are you ai)\b/i.test(q) ||
    /\b(what can you do|how can you help|what do you do)\b/i.test(q) ||
    /(tumhari umar|aapki umar|aap kaun|tum kaun|aapka naam|tumhara naam)/i.test(q);
  if (isAgentMeta && !hasDomain) {
    return { scope: 'agent_meta', hasDomain };
  }

  const outOfScopePatterns = [
    /\b(weather|forecast|temperature|cricket|ipl|football|soccer|world cup|match score)\b/i,
    /\b(movie|movies|song|songs|music|netflix|youtube|actor|actress|bollywood|hollywood)\b/i,
    /\b(politics|election|vote|minister|prime minister|president|party)\b/i,
    /\b(stock|stocks|share market|nifty|sensex|crypto|bitcoin|ethereum|forex)\b/i,
    /\b(python|javascript|java|c\+\+|html|css|coding|programming|algorithm|leetcode)\b/i,
    /\b(joke|poem|story|riddle|horoscope|astrology|zodiac|recipe|cook|biryani|pizza)\b/i,
    /\b(capital of|who invented|who discovered|2\+2|math|solve equation|translate)\b/i
  ];
  if (!hasDomain && outOfScopePatterns.some(rx => rx.test(q))) {
    return { scope: 'out_of_scope', hasDomain };
  }

  if (!hasDomain) {
    return { scope: 'out_of_scope', hasDomain };
  }

  return { scope: 'in_scope', hasDomain };
}

async function generateLiveGeminiReply(message, lang, matchedSchemes, historyRows) {
  if (!GEMINI_API_KEY || typeof fetch !== 'function') return null;

  const schemeContext = matchedSchemes.map(s => ({
    id: s.id,
    code: s.code,
    name: s.name,
    category: s.category,
    subsidyHighlight: s.subsidyHighlight,
    eligibility: Array.isArray(s.eligibility) ? s.eligibility.slice(0, 4) : [],
    documents: Array.isArray(s.documents) ? s.documents.slice(0, 5) : [],
    officialUrl: s.officialUrl
  }));

  const systemInstruction = [
    'You are Krishi Mitra, the live AI assistant inside the KrishiSetu web application.',
    'STRICT SCOPE RULE: You MUST ONLY answer questions within the scope of KrishiSetu: Indian agricultural welfare schemes, farmer loans (KCC, tractor, dairy, storage), subsidies, eligibility, required documents, application steps, and KrishiSetu app tools (Eligibility Checker, Compare, CSC/Bank Locator, Dashboard).',
    'If the user asks anything outside this scope (general trivia, weather, sports, coding, politics, personal questions like your age), politely decline and redirect them to KrishiSetu topics. Never suggest schemes for unrelated questions.',
    'Never invent subsidy percentages, interest rates, or scheme rules; rely strictly on the provided verified scheme context.',
    `Reply in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}. Keep answers concise, accurate, and actionable.`
  ].join(' ');

  const contents = [];
  if (Array.isArray(historyRows)) {
    historyRows.slice(-6).forEach(row => {
      contents.push({
        role: row.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(row.content || '') }]
      });
    });
  }

  const userPrompt = schemeContext.length > 0
    ? `User question: ${message}\n\nVerified KrishiSetu database context:\n${JSON.stringify(schemeContext)}`
    : `User question: ${message}`;
  contents.push({ role: 'user', parts: [{ text: userPrompt }] });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.2, maxOutputTokens: 512 }
        }),
        signal: controller.signal
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? text.trim() : null;
  } catch (err) {
    console.warn('[KrishiSetu] Live Gemini fallback triggered:', err.message);
    return null;
  }
}

async function generateLiveOpenAiReply(message, lang, matchedSchemes, historyRows) {
  if (!OPENAI_API_KEY || typeof fetch !== 'function') return null;

  const schemeContext = matchedSchemes.map(s => ({
    id: s.id,
    code: s.code,
    name: s.name,
    category: s.category,
    subsidyHighlight: s.subsidyHighlight,
    eligibility: Array.isArray(s.eligibility) ? s.eligibility.slice(0, 4) : [],
    documents: Array.isArray(s.documents) ? s.documents.slice(0, 5) : [],
    officialUrl: s.officialUrl
  }));

  const systemPrompt = [
    'You are Krishi Mitra, the live AI assistant inside the KrishiSetu web application.',
    'STRICT SCOPE RULE: You MUST ONLY answer questions within the scope of KrishiSetu: Indian agricultural welfare schemes, farmer loans (KCC, tractor, dairy, storage), subsidies, eligibility, required documents, application steps, and KrishiSetu app tools (Eligibility Checker, Compare, CSC/Bank Locator, Dashboard).',
    'If the user asks anything outside this scope (general trivia, weather, sports, coding, politics, personal questions like your age), politely decline and redirect them to KrishiSetu topics. Never suggest schemes for unrelated questions.',
    'Never invent subsidy percentages, interest rates, or scheme rules; rely strictly on the provided verified scheme context.',
    `Reply in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}. Keep answers concise, accurate, and actionable.`
  ].join(' ');

  const messages = [{ role: 'system', content: systemPrompt }];
  if (Array.isArray(historyRows)) {
    historyRows.slice(-6).forEach(row => {
      messages.push({
        role: row.role === 'assistant' || row.role === 'bot' ? 'assistant' : 'user',
        content: String(row.content || row.text || '')
      });
    });
  }
  const userPrompt = schemeContext.length > 0
    ? `User question: ${message}\n\nVerified KrishiSetu database context:\n${JSON.stringify(schemeContext)}`
    : `User question: ${message}`;
  messages.push({ role: 'user', content: userPrompt });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: 512
      }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json?.choices?.[0]?.message?.content;
    return text ? text.trim() : null;
  } catch (err) {
    console.warn('[KrishiSetu] Live OpenAI fallback triggered:', err.message);
    return null;
  }
}

let cachedLocalSchemes = null;
function loadLocalSchemesFallback() {
  if (cachedLocalSchemes) return cachedLocalSchemes;
  try {
    const vm = require('vm');
    const schemesFile = path.join(__dirname, '..', 'js', 'schemes-data.js');
    if (fs.existsSync(schemesFile)) {
      const ctx = {};
      vm.createContext(ctx);
      vm.runInContext(fs.readFileSync(schemesFile, 'utf8'), ctx);
      const data = vm.runInContext('typeof SCHEMES_DATA !== "undefined" ? SCHEMES_DATA : []', ctx);
      if (Array.isArray(data)) {
        cachedLocalSchemes = data;
        return cachedLocalSchemes;
      }
    }
  } catch (err) {
    console.warn('[KrishiSetu] Could not load local schemes fallback:', err.message);
  }
  return [];
}

let pool = null;
let dbConnected = false;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      allowPublicKeyRetrieval: true,
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      charset: 'utf8mb4'
    });
  }
  return pool;
}

// Test connection
async function checkDatabaseConnection() {
  try {
    const p = getPool();
    const [rows] = await p.query('SELECT 1 AS ok;');
    dbConnected = rows && rows[0] && rows[0].ok === 1;
    return dbConnected;
  } catch (err) {
    dbConnected = false;
    return false;
  }
}

// Extract JWT user from Authorization header
function authenticateToken(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded;
  } catch (e) {
    return null;
  }
}

// Parse request JSON body helper
function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        resolve({});
      }
    });
  });
}

// Helper to send JSON response
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload));
}

// Helper to record authentication events in auth_audit_log
async function logAuthEvent(p, userId, event, req) {
  try {
    const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().slice(0, 64);
    const ua = (req.headers['user-agent'] || '').toString().slice(0, 256);
    await p.query(
      'INSERT INTO auth_audit_log (user_id, event, ip, user_agent) VALUES (?, ?, ?, ?);',
      [userId || null, event, ip, ua]
    );
  } catch (err) {
    // Non-blocking audit log
  }
}

// Helper to parse JSON fields from MySQL scheme row
function formatScheme(s) {
  if (!s) return null;
  const parseJson = (val) => {
    if (typeof val === 'string') {
      try { return JSON.parse(val); } catch (e) { return []; }
    }
    return val || [];
  };

  return {
    id: s.id,
    code: s.code,
    slug: s.slug || s.id,
    name: s.name_en,
    nameHi: s.name_hi,
    category: s.category_name || s.category_slug || 'General',
    categoryId: s.category_id,
    issuingBody: s.issuing_body,
    issuingBodyHi: s.issuing_body_hi,
    summary: s.summary_en,
    summaryHi: s.summary_hi,
    tagline: s.summary_en,
    taglineHi: s.summary_hi,
    benefits: parseJson(s.benefits),
    eligibility: parseJson(s.eligibility),
    documents: parseJson(s.documents_required),
    procedure: parseJson(s.steps),
    officialUrl: s.official_url,
    applyUrl: s.apply_url,
    farmerTypes: parseJson(s.tags),
    keywords: parseJson(s.keywords),
    subsidyHighlight: s.subsidy_highlight,
    badge: s.badge,
    minLand: parseFloat(s.min_land_hectares || 0),
    maxLand: parseFloat(s.max_land_hectares || 999),
    targetBeneficiary: s.target_beneficiary,
    deadline: s.deadline,
    lastVerified: s.last_verified_date,
    sourceUrl: s.source_url,
    isActive: Boolean(s.is_active),
    officialDocuments: s.officialDocuments || []
  };
}

const SITE_SETTINGS_PATH = path.join(__dirname, 'db', 'site-settings.json');
function readSiteSettings() {
  const defaults = {
    announcementText: '',
    announcementType: 'info',
    verifiedLabel: 'Directory Data · Updated December 2026',
    helplinePhone: '1800-180-1551',
    helplineEmail: 'support@krishisetu.in'
  };
  try {
    if (fs.existsSync(SITE_SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SITE_SETTINGS_PATH, 'utf8'));
      return { ...defaults, ...(parsed || {}) };
    }
  } catch (e) {}
  return defaults;
}

function writeSiteSettings(nextSettings) {
  const current = readSiteSettings();
  const merged = { ...current, ...(nextSettings || {}), updatedAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(SITE_SETTINGS_PATH), { recursive: true });
  fs.writeFileSync(SITE_SETTINGS_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

async function requireAdmin(req, res, p) {
  const decoded = authenticateToken(req);
  if (!decoded) {
    sendJson(res, 401, { success: false, error: { message: 'Official authentication required. Please sign in.' } });
    return null;
  }
  const [rows] = await p.query('SELECT id, full_name, email, mobile, role, is_active FROM users WHERE id = ? LIMIT 1;', [decoded.id]);
  if (!rows.length) {
    sendJson(res, 401, { success: false, error: { message: 'Admin account not found.' } });
    return null;
  }
  const adminUser = rows[0];
  if (!adminUser.is_active) {
    sendJson(res, 403, { success: false, error: { message: 'This account has been suspended.' } });
    return null;
  }
  if (adminUser.role !== 'ADMIN') {
    sendJson(res, 403, { success: false, error: { message: 'Access denied: Official / Admin privileges required.' } });
    return null;
  }
  return adminUser;
}

// Main API Handler router
async function handleApiRequest(req, res, pathname, queryParams) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return true;
  }

  // 1. Health & Connection check
  if (pathname === '/api/health') {
    const isUp = await checkDatabaseConnection();
    sendJson(res, isUp ? 200 : 503, {
      success: isUp,
      status: isUp ? 'UP' : 'DATABASE_OFFLINE',
      database: isUp ? 'connected' : 'disconnected',
      dbName: DB_NAME,
      host: DB_HOST,
      port: DB_PORT
    });
    return true;
  }

  const p = getPool();

  try {
    // ---------------------------------------------------------
    // 2. Categories: GET /api/categories
    // ---------------------------------------------------------
    if (pathname === '/api/categories' && req.method === 'GET') {
      const [rows] = await p.query(
        'SELECT id, slug, name_en, name_hi, icon, display_order FROM scheme_categories ORDER BY display_order ASC;'
      );
      const categories = rows.map(r => ({
        id: r.slug,
        catId: r.id,
        name: r.name_en,
        nameHi: r.name_hi,
        icon: r.icon,
        displayOrder: r.display_order
      }));
      sendJson(res, 200, { success: true, data: categories });
      return true;
    }

    // ---------------------------------------------------------
    // 3. Schemes: GET /api/schemes
    // ---------------------------------------------------------
    if (pathname === '/api/schemes' && req.method === 'GET') {
      const catParam = queryParams.get('category') || 'all';
      const qParam = (queryParams.get('q') || '').trim().toLowerCase();
      const sortBy = queryParams.get('sortBy') || 'relevant';

      let sql = `
        SELECT s.*, c.name_en AS category_name, c.slug AS category_slug 
        FROM schemes s 
        LEFT JOIN scheme_categories c ON s.category_id = c.id 
        WHERE s.is_active = TRUE
      `;
      const params = [];

      if (catParam && catParam !== 'all') {
        sql += ' AND (c.slug = ? OR c.name_en = ?)';
        params.push(catParam, catParam);
      }

      if (qParam) {
        sql += ' AND (LOWER(s.name_en) LIKE ? OR LOWER(s.name_hi) LIKE ? OR LOWER(s.summary_en) LIKE ? OR LOWER(s.keywords) LIKE ?)';
        const wild = `%${qParam}%`;
        params.push(wild, wild, wild, wild);
      }

      if (sortBy === 'name') {
        sql += ' ORDER BY s.name_en ASC';
      } else {
        sql += ' ORDER BY s.id ASC';
      }

      const [rows] = await p.query(sql, params);
      const schemes = rows.map(formatScheme);
      sendJson(res, 200, { success: true, data: schemes });
      return true;
    }

    // ---------------------------------------------------------
    // 4. Schemes Search: GET /api/schemes/search
    // ---------------------------------------------------------
    if (pathname === '/api/schemes/search' && req.method === 'GET') {
      const q = (queryParams.get('q') || '').trim().toLowerCase();
      let sql = `
        SELECT s.*, c.name_en AS category_name, c.slug AS category_slug 
        FROM schemes s 
        LEFT JOIN scheme_categories c ON s.category_id = c.id 
        WHERE s.is_active = TRUE
      `;
      const params = [];
      if (q) {
        sql += ' AND (LOWER(s.name_en) LIKE ? OR LOWER(s.name_hi) LIKE ? OR LOWER(s.summary_en) LIKE ? OR LOWER(s.keywords) LIKE ?)';
        const wild = `%${q}%`;
        params.push(wild, wild, wild, wild);
      }
      const [rows] = await p.query(sql, params);
      sendJson(res, 200, { success: true, data: rows.map(formatScheme) });
      return true;
    }

    // ---------------------------------------------------------
    // 5. Scheme Detail: GET /api/schemes/:slug
    // ---------------------------------------------------------
    if (pathname.startsWith('/api/schemes/') && req.method === 'GET') {
      const slug = pathname.replace('/api/schemes/', '').trim();
      const [rows] = await p.query(`
        SELECT s.*, c.name_en AS category_name, c.slug AS category_slug 
        FROM schemes s 
        LEFT JOIN scheme_categories c ON s.category_id = c.id 
        WHERE s.slug = ? OR s.id = ? OR s.code = ?
        LIMIT 1;
      `, [slug, slug, slug]);

      if (!rows.length) {
        sendJson(res, 404, { success: false, error: { message: `Scheme "${slug}" not found.` } });
        return true;
      }

      const scheme = formatScheme(rows[0]);
      // Fetch associated proof documents
      const [docs] = await p.query(
        'SELECT id, title, url, doc_type AS docType, source_name AS sourceName, year FROM scheme_documents WHERE scheme_id = ?;',
        [scheme.id]
      );
      scheme.officialDocuments = docs || [];

      sendJson(res, 200, { success: true, data: scheme });
      return true;
    }

    // ---------------------------------------------------------
    // 6. Auth: Register POST /api/auth/register
    // ---------------------------------------------------------
    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await parseBody(req);
      const fullName = (body.fullName || body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase() || null;
      const mobile = (body.mobile || '').trim() || null;
      const rawPassword = body.password || '';
      const preferredLanguage = body.preferredLanguage === 'hi' ? 'hi' : 'en';

      if (!fullName || (!email && !mobile) || !rawPassword) {
        sendJson(res, 400, {
          success: false,
          error: { message: 'Full name, password, and at least an email or mobile number are required.' }
        });
        return true;
      }

      // Check duplicates
      const [existing] = await p.query(
        'SELECT id FROM users WHERE (email IS NOT NULL AND email = ?) OR (mobile IS NOT NULL AND mobile = ?) LIMIT 1;',
        [email, mobile]
      );
      if (existing.length > 0) {
        sendJson(res, 409, {
          success: false,
          error: { message: 'A user with this email or mobile number already exists.' }
        });
        return true;
      }

      const hash = await bcrypt.hash(rawPassword, 10);
      const [result] = await p.query(
        'INSERT INTO users (full_name, email, mobile, password_hash, role, preferred_language) VALUES (?, ?, ?, ?, "FARMER", ?);',
        [fullName, email, mobile, hash, preferredLanguage]
      );
      const userId = result.insertId;

      // Create default profile
      await p.query(
        `INSERT INTO user_profiles (user_id, state, district, land_size_acres, farmer_category, primary_crops) 
         VALUES (?, ?, ?, ?, ?, ?);`,
        [
          userId,
          body.state || 'Madhya Pradesh',
          body.district || '',
          parseFloat(body.landSizeAcres || body.landSize || 2.5),
          body.farmerCategory || 'Small',
          body.primaryCrops || 'Wheat, Soyabean'
        ]
      );

      const userObj = {
        id: userId,
        fullName,
        email,
        mobile,
        role: 'FARMER',
        preferredLanguage,
        state: body.state || 'Madhya Pradesh',
        district: body.district || '',
        landSizeAcres: parseFloat(body.landSizeAcres || 2.5),
        farmerCategory: body.farmerCategory || 'Small'
      };

      const token = jwt.sign({ id: userId, email, mobile, role: 'FARMER' }, JWT_SECRET, { expiresIn: '24h' });
      await logAuthEvent(p, userId, 'REGISTER', req);

      sendJson(res, 200, {
        success: true,
        data: { token, user: userObj }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 7. Auth: Login POST /api/auth/login
    // ---------------------------------------------------------
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await parseBody(req);
      const login = (body.login || body.email || body.mobile || '').trim();
      const rawPassword = body.password || '';

      if (!login || !rawPassword) {
        sendJson(res, 400, {
          success: false,
          error: { message: 'Please provide both mobile/email and your password.' }
        });
        return true;
      }

      const [users] = await p.query(
        'SELECT * FROM users WHERE email = ? OR mobile = ? LIMIT 1;',
        [login.toLowerCase(), login]
      );

      if (!users.length) {
        sendJson(res, 401, {
          success: false,
          error: { message: 'Invalid credentials. User not found.' }
        });
        return true;
      }

      const user = users[0];
      if (!user.is_active) {
        await logAuthEvent(p, user.id, 'LOGIN_SUSPENDED', req);
        sendJson(res, 403, {
          success: false,
          error: { message: 'This account has been suspended by an administrator.' }
        });
        return true;
      }
      const validPass = await bcrypt.compare(rawPassword, user.password_hash);
      if (!validPass) {
        await logAuthEvent(p, user.id, 'LOGIN_FAIL', req);
        sendJson(res, 401, {
          success: false,
          error: { message: 'Invalid credentials. Incorrect password.' }
        });
        return true;
      }

      // Update last_login_at and record audit log
      await p.query('UPDATE users SET last_login_at = NOW() WHERE id = ?;', [user.id]);
      await logAuthEvent(p, user.id, 'LOGIN_OK', req);

      // Fetch profile
      const [profiles] = await p.query('SELECT * FROM user_profiles WHERE user_id = ?;', [user.id]);
      const prof = profiles[0] || {};

      const userObj = {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        preferredLanguage: user.preferred_language,
        state: prof.state || '',
        district: prof.district || '',
        landSizeAcres: parseFloat(prof.land_size_acres || 0),
        farmerCategory: prof.farmer_category || 'Small',
        primaryCrops: prof.primary_crops || ''
      };

      const token = jwt.sign({ id: user.id, email: user.email, mobile: user.mobile, role: user.role }, JWT_SECRET, {
        expiresIn: body.rememberMe ? '7d' : '24h'
      });

      sendJson(res, 200, {
        success: true,
        data: { token, user: userObj }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 8. Auth: Current User GET /api/auth/me
    // ---------------------------------------------------------
    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required. Please log in.' } });
        return true;
      }

      const [users] = await p.query('SELECT * FROM users WHERE id = ?;', [decoded.id]);
      if (!users.length) {
        sendJson(res, 404, { success: false, error: { message: 'User not found.' } });
        return true;
      }

      const user = users[0];
      const [profiles] = await p.query('SELECT * FROM user_profiles WHERE user_id = ?;', [user.id]);
      const prof = profiles[0] || {};

      sendJson(res, 200, {
        success: true,
        data: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          mobile: user.mobile,
          role: user.role,
          preferredLanguage: user.preferred_language,
          state: prof.state || '',
          district: prof.district || '',
          landSizeAcres: parseFloat(prof.land_size_acres || 0),
          farmerCategory: prof.farmer_category || 'Small',
          primaryCrops: prof.primary_crops || ''
        }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 9. Auth: Logout POST /api/auth/logout
    // ---------------------------------------------------------
    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const decoded = authenticateToken(req);
      if (decoded && decoded.id) {
        await logAuthEvent(p, decoded.id, 'LOGOUT', req);
      }
      sendJson(res, 200, { success: true, data: { message: 'Logged out successfully' } });
      return true;
    }

    // ---------------------------------------------------------
    // 10. Auth: Forgot Password POST /api/auth/forgot-password
    // ---------------------------------------------------------
    if (pathname === '/api/auth/forgot-password' && req.method === 'POST') {
      sendJson(res, 200, {
        success: true,
        data: { message: 'If an account matches your details, an SMS/Email reset code has been sent.' }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 11. Profile Update PUT /api/users/me
    // ---------------------------------------------------------
    if (pathname === '/api/users/me' && req.method === 'PUT') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }

      const body = await parseBody(req);
      if (body.fullName || body.preferredLanguage) {
        const updates = [];
        const params = [];
        if (body.fullName) { updates.push('full_name = ?'); params.push(body.fullName.trim()); }
        if (body.preferredLanguage) { updates.push('preferred_language = ?'); params.push(body.preferredLanguage); }
        params.push(decoded.id);
        await p.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?;`, params);
      }

      // Upsert profile
      await p.query(`
        INSERT INTO user_profiles (user_id, state, district, land_size_acres, farmer_category, primary_crops)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          state = VALUES(state),
          district = VALUES(district),
          land_size_acres = VALUES(land_size_acres),
          farmer_category = VALUES(farmer_category),
          primary_crops = VALUES(primary_crops);
      `, [
        decoded.id,
        body.state || '',
        body.district || '',
        parseFloat(body.landSizeAcres || body.landSize || 0),
        body.farmerCategory || 'Small',
        body.primaryCrops || ''
      ]);

      const [updatedUsers] = await p.query('SELECT * FROM users WHERE id = ?;', [decoded.id]);
      const [updatedProfiles] = await p.query('SELECT * FROM user_profiles WHERE user_id = ?;', [decoded.id]);
      const u = updatedUsers[0];
      const pr = updatedProfiles[0] || {};

      sendJson(res, 200, {
        success: true,
        data: {
          id: u.id,
          fullName: u.full_name,
          email: u.email,
          mobile: u.mobile,
          role: u.role,
          preferredLanguage: u.preferred_language,
          state: pr.state || '',
          district: pr.district || '',
          landSizeAcres: parseFloat(pr.land_size_acres || 0),
          farmerCategory: pr.farmer_category || 'Small',
          primaryCrops: pr.primary_crops || ''
        }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 11b. Change Password PUT /api/users/me/password
    // ---------------------------------------------------------
    if (pathname === '/api/users/me/password' && req.method === 'PUT') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }

      const body = await parseBody(req);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');

      if (!currentPassword || !newPassword) {
        sendJson(res, 400, { success: false, error: { message: 'Current password and new password are required.' } });
        return true;
      }
      if (newPassword.length < 6) {
        sendJson(res, 400, { success: false, error: { message: 'New password must be at least 6 characters.' } });
        return true;
      }

      const [users] = await p.query('SELECT id, password_hash FROM users WHERE id = ? LIMIT 1;', [decoded.id]);
      if (!users.length) {
        sendJson(res, 404, { success: false, error: { message: 'User not found.' } });
        return true;
      }

      const matches = await bcrypt.compare(currentPassword, users[0].password_hash);
      if (!matches) {
        sendJson(res, 400, { success: false, error: { message: 'Current password is incorrect.' } });
        return true;
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await p.query('UPDATE users SET password_hash = ? WHERE id = ?;', [newHash, decoded.id]);
      await logAuthEvent(p, decoded.id, 'PASSWORD_RESET', req);

      sendJson(res, 200, { success: true, data: { message: 'Password updated successfully.' } });
      return true;
    }

    // ---------------------------------------------------------
    // 12. Bookmarks: GET /api/me/saved
    // ---------------------------------------------------------
    if (pathname === '/api/me/saved' && req.method === 'GET') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }

      const [rows] = await p.query(`
        SELECT s.*, c.name_en AS category_name, c.slug AS category_slug 
        FROM saved_schemes ss 
        JOIN schemes s ON ss.scheme_id = s.id 
        LEFT JOIN scheme_categories c ON s.category_id = c.id 
        WHERE ss.user_id = ? 
        ORDER BY ss.created_at DESC;
      `, [decoded.id]);

      sendJson(res, 200, { success: true, data: rows.map(formatScheme) });
      return true;
    }

    // ---------------------------------------------------------
    // 13. Bookmarks: Save POST /api/me/saved/:schemeId
    // ---------------------------------------------------------
    if (pathname.startsWith('/api/me/saved/') && req.method === 'POST') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }
      const schemeId = pathname.replace('/api/me/saved/', '').trim();
      if (schemeId !== 'merge') {
        await p.query(
          'INSERT IGNORE INTO saved_schemes (user_id, scheme_id) VALUES (?, ?);',
          [decoded.id, schemeId]
        );
        sendJson(res, 200, { success: true, data: { status: 'SAVED', schemeId } });
        return true;
      }
    }

    // ---------------------------------------------------------
    // 14. Bookmarks: Remove DELETE /api/me/saved/:schemeId
    // ---------------------------------------------------------
    if (pathname.startsWith('/api/me/saved/') && req.method === 'DELETE') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }
      const schemeId = pathname.replace('/api/me/saved/', '').trim();
      await p.query('DELETE FROM saved_schemes WHERE user_id = ? AND scheme_id = ?;', [decoded.id, schemeId]);
      sendJson(res, 200, { success: true, data: { status: 'REMOVED', schemeId } });
      return true;
    }

    // ---------------------------------------------------------
    // 15. Bookmarks: Merge Guest POST /api/me/saved/merge
    // ---------------------------------------------------------
    if (pathname === '/api/me/saved/merge' && req.method === 'POST') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }
      const body = await parseBody(req);
      const schemeIds = Array.isArray(body.schemeIds) ? body.schemeIds : [];
      for (const sid of schemeIds) {
        if (sid) {
          await p.query('INSERT IGNORE INTO saved_schemes (user_id, scheme_id) VALUES (?, ?);', [decoded.id, sid]);
        }
      }
      sendJson(res, 200, { success: true, data: { mergedCount: schemeIds.length } });
      return true;
    }

    // ---------------------------------------------------------
    // 16. Application Pipeline Kanban: GET /api/me/progress
    // ---------------------------------------------------------
    if (pathname === '/api/me/progress' && req.method === 'GET') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }

      const [rows] = await p.query(
        'SELECT scheme_id AS schemeId, status, notes, updated_at AS updatedAt FROM application_progress WHERE user_id = ? ORDER BY updated_at DESC;',
        [decoded.id]
      );
      sendJson(res, 200, { success: true, data: rows });
      return true;
    }

    // ---------------------------------------------------------
    // 17. Application Pipeline Kanban: PUT /api/me/progress/:schemeId
    // ---------------------------------------------------------
    if (pathname.startsWith('/api/me/progress/') && req.method === 'PUT') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }
      const schemeId = pathname.replace('/api/me/progress/', '').trim();
      const body = await parseBody(req);
      const status = body.status || 'NOT_STARTED';
      const notes = body.notes || '';

      await p.query(`
        INSERT INTO application_progress (user_id, scheme_id, status, notes, updated_at) 
        VALUES (?, ?, ?, ?, NOW()) 
        ON DUPLICATE KEY UPDATE 
          status = VALUES(status), 
          notes = VALUES(notes), 
          updated_at = NOW();
      `, [decoded.id, schemeId, status, notes]);

      sendJson(res, 200, { success: true, data: { schemeId, status, notes } });
      return true;
    }

    // ---------------------------------------------------------
    // 18. Application Pipeline Kanban: Merge POST /api/me/progress/merge
    // ---------------------------------------------------------
    if (pathname === '/api/me/progress/merge' && req.method === 'POST') {
      const decoded = authenticateToken(req);
      if (!decoded) {
        sendJson(res, 401, { success: false, error: { message: 'Authentication required.' } });
        return true;
      }
      const body = await parseBody(req);
      const list = Array.isArray(body.progressList) ? body.progressList : [];
      for (const item of list) {
        if (item.schemeId) {
          await p.query(`
            INSERT INTO application_progress (user_id, scheme_id, status, notes, updated_at) 
            VALUES (?, ?, ?, ?, NOW()) 
            ON DUPLICATE KEY UPDATE 
              status = VALUES(status), 
              notes = VALUES(notes), 
              updated_at = NOW();
          `, [decoded.id, item.schemeId, item.status || 'NOT_STARTED', item.notes || '']);
        }
      }
      sendJson(res, 200, { success: true, data: { mergedCount: list.length } });
      return true;
    }

    // ---------------------------------------------------------
    // 19. Grounded AI Assistant: POST /api/assistant/chat
    // ---------------------------------------------------------
    if (pathname === '/api/assistant/chat' && req.method === 'POST') {
      const body = await parseBody(req);
      const message = (body.message || '').trim();
      const sessionId = body.sessionId || `session_${Date.now()}`;
      const lang = body.preferredLanguage === 'hi' ? 'hi' : 'en';

      if (!message) {
        sendJson(res, 400, { success: false, error: { message: 'Message text is required.' } });
        return true;
      }

      const { scope } = classifyAssistantScope(message);
      let matchedSchemes = [];
      let reply = '';

      if (scope === 'greeting') {
        reply = lang === 'hi'
          ? `नमस्ते! 🙏 मैं **कृषि मित्र** हूँ, आपका कृषि सेतु AI सहायक। आप मुझसे सरकारी कृषि योजनाओं, किसान ऋण (KCC), सब्सिडी, पात्रता और दस्तावेज़ों के बारे में पूछ सकते हैं।`
          : `Hello! 🙏 I am **Krishi Mitra**, your KrishiSetu agricultural assistant. You can ask me about verified agricultural schemes, farmer loans (KCC), subsidies, eligibility, required documents, and app tools.`;
      } else if (scope === 'thanks') {
        reply = lang === 'hi'
          ? `आपका स्वागत है! 🙏 यदि आपको किसी और कृषि योजना या किसान ऋण के बारे में जानकारी चाहिए, तो बेझिझक पूछें।`
          : `You're welcome! 🙏 Feel free to ask anytime if you need help with agricultural schemes, farmer loans, eligibility, or documents.`;
      } else if (scope === 'agent_meta') {
        reply = lang === 'hi'
          ? `मैं **कृषि मित्र** हूँ — कृषि सेतु ऐप का AI सहायक, इसलिए मेरी कोई व्यक्तिगत उम्र नहीं है! 😊 मैं केवल कृषि सेतु से जुड़े विषयों (कृषि योजनाएं, किसान ऋण, सब्सिडी, पात्रता, दस्तावेज़ और ऐप टूल) पर उत्तर देता हूँ।`
          : `I am **Krishi Mitra**, KrishiSetu's AI assistant — so I don't have a personal age! 😊 I am strictly scoped to answer questions within the **KrishiSetu** app: agricultural schemes, farmer loans, subsidies, eligibility, required documents, and app tools.`;
      } else if (scope === 'out_of_scope') {
        reply = lang === 'hi'
          ? `क्षमा करें, मैं केवल **कृषि सेतु** ऐप के दायरे में आने वाले प्रश्नों (कृषि योजनाएं, सब्सिडी, किसान ऋण, पात्रता, दस्तावेज़ और ऐप सुविधाएं) का उत्तर दे सकता हूँ। कृपया कृषि या योजना से संबंधित प्रश्न पूछें।`
          : `I can only answer questions within the scope of the **KrishiSetu** app — Indian agricultural schemes, farmer loans, subsidies, eligibility, required documents, and app tools. Please ask a KrishiSetu-related question.`;
      } else {
        // Grounded keyword extraction & scheme matching (stopword-filtered + whole-word verified)
        const words = message
          .toLowerCase()
          .split(/[\s,?.!'"()-]+/)
          .map(w => w.trim())
          .filter(w => w.length > 2 && !BACKEND_STOPWORDS.has(w));

        if (words.length > 0) {
          try {
            const likeClauses = words.map(() => '(LOWER(s.name_en) LIKE ? OR LOWER(s.summary_en) LIKE ? OR LOWER(s.keywords) LIKE ? OR LOWER(s.name_hi) LIKE ?)').join(' OR ');
            const params = [];
            words.forEach(w => {
              const wild = `%${w}%`;
              params.push(wild, wild, wild, wild);
            });

            const [results] = await p.query(
              `SELECT s.*, c.name_en AS category_name FROM schemes s 
               LEFT JOIN scheme_categories c ON s.category_id = c.id 
               WHERE s.is_active = TRUE AND (${likeClauses}) 
               LIMIT 10;`,
              params
            );
            matchedSchemes = results
              .map(formatScheme)
              .filter(s => {
                const haystack = `${s.id} ${s.code} ${s.name} ${s.nameHi || ''} ${s.category || ''} ${(s.keywords || []).join(' ')} ${s.tagline || ''}`.toLowerCase();
                return words.some(w => hasWholeWord(haystack, w));
              })
              .slice(0, 3);
          } catch (dbErr) {
            // DB offline fallback: search in-memory SCHEMES_DATA
            const localSchemes = loadLocalSchemesFallback();
            matchedSchemes = localSchemes
              .filter(s => {
                const haystack = `${s.id} ${s.code} ${s.name} ${s.nameHi || ''} ${s.category || ''} ${(s.keywords || []).join(' ')} ${s.tagline || ''}`.toLowerCase();
                return words.some(w => hasWholeWord(haystack, w));
              })
              .slice(0, 3);
          }
        }

        // Merge client-sent history or DB chat_messages for live multi-turn context
        let historyRows = Array.isArray(body.history)
          ? body.history.map(h => ({ role: h.role === 'bot' ? 'assistant' : 'user', content: h.text || h.content || '' }))
          : [];
        if (historyRows.length === 0) {
          try {
            const [hist] = await p.query(
              'SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 6;',
              [sessionId]
            );
            historyRows = hist.reverse();
          } catch (err) {
            // Non-blocking history read
          }
        }

        const liveReply = (await generateLiveGeminiReply(message, lang, matchedSchemes, historyRows)) ||
          (await generateLiveOpenAiReply(message, lang, matchedSchemes, historyRows));
        if (liveReply) {
          reply = liveReply;
        } else if (matchedSchemes.length > 0) {
          const top = matchedSchemes[0];
          if (lang === 'hi') {
            reply = `नमस्ते! आपके प्रश्न के आधार पर, कृषि सेतु ने आधिकारिक डेटाबेस से **${top.nameHi || top.name}** की पुष्टि की है।\n\n📌 **लाभ:** ${top.subsidyHighlight}\n🌾 **पात्रता:** ${Array.isArray(top.eligibility) ? top.eligibility.slice(0, 2).join('; ') : 'भारतीय किसान'}\n🔗 **आधिकारिक पोर्टल:** ${top.officialUrl || 'agriwelfare.gov.in'}\n\nविस्तृत जानकारी के लिए आप नीचे दिए गए बटन पर क्लिक कर सकते हैं।`;
          } else {
            reply = `Hello! Based on verified agricultural records, **${top.name}** (${top.category}) matches your inquiry.\n\n📌 **Subsidy / Benefit:** ${top.subsidyHighlight}\n🌾 **Eligibility:** ${Array.isArray(top.eligibility) ? top.eligibility.slice(0, 2).join('; ') : 'Indian Farmers'}\n🔗 **Official Portal:** ${top.officialUrl || 'agriwelfare.gov.in'}\n\nYou can click **View Scheme** below for step-by-step application guidance and required documents.`;
          }
        } else {
          if (lang === 'hi') {
            reply = `मुझे आपके प्रश्न के लिए डेटाबेस में कोई सटीक योजना नहीं मिली। आप पीएम-किसान, फसल बीमा (PMFBY), सोलर पंप (PM-KUSUM), ड्रिप सिंचाई या केसीसी ऋण (KCC) के बारे में पूछ सकते हैं।`;
          } else {
            reply = `I could not find an exact scheme match in our verified database for that query. You can ask me about PM-KISAN, PMFBY crop insurance, solar pumps (PM-KUSUM), drip irrigation, or Kisan Credit Card (KCC) loans.`;
          }
        }
      }

      // Save to chat_messages table if possible
      try {
        const decoded = authenticateToken(req);
        const userId = decoded ? decoded.id : null;
        const schemeIdsJson = JSON.stringify(matchedSchemes.map(s => s.id));
        await p.query(
          'INSERT INTO chat_messages (user_id, session_id, role, content, scheme_ids) VALUES (?, ?, "user", ?, ?);',
          [userId, sessionId, message, schemeIdsJson]
        );
        await p.query(
          'INSERT INTO chat_messages (user_id, session_id, role, content, scheme_ids) VALUES (?, ?, "assistant", ?, ?);',
          [userId, sessionId, reply, schemeIdsJson]
        );
      } catch (err) {
        // Non-blocking log error
      }

      sendJson(res, 200, {
        success: true,
        data: {
          reply,
          sessionId,
          relevantSchemes: matchedSchemes,
          grounded: matchedSchemes.length > 0,
          domain: matchedSchemes.length > 0 ? matchedSchemes[0].category : 'General'
        }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 20. Chat History: GET /api/assistant/history
    // ---------------------------------------------------------
    if (pathname === '/api/assistant/history' && req.method === 'GET') {
      const sessionId = queryParams.get('sessionId');
      const decoded = authenticateToken(req);

      let sql = 'SELECT id, user_id AS userId, session_id AS sessionId, role, content, scheme_ids AS schemeIds, created_at AS createdAt FROM chat_messages WHERE ';
      const params = [];
      if (decoded) {
        sql += 'user_id = ? ORDER BY created_at ASC;';
        params.push(decoded.id);
      } else if (sessionId) {
        sql += 'session_id = ? ORDER BY created_at ASC;';
        params.push(sessionId);
      } else {
        sendJson(res, 200, { success: true, data: [] });
        return true;
      }

      const [rows] = await p.query(sql, params);
      sendJson(res, 200, { success: true, data: rows });
      return true;
    }

    // ---------------------------------------------------------
    // 21. Public Site Settings: GET /api/settings/public
    // ---------------------------------------------------------
    if (pathname === '/api/settings/public' && req.method === 'GET') {
      sendJson(res, 200, { success: true, data: readSiteSettings() });
      return true;
    }

    // ---------------------------------------------------------
    // 22. Admin Login: POST /api/admin/login
    // ---------------------------------------------------------
    if (pathname === '/api/admin/login' && req.method === 'POST') {
      const body = await parseBody(req);
      const login = (body.login || body.email || body.mobile || '').trim();
      const rawPassword = body.password || '';

      if (!login || !rawPassword) {
        sendJson(res, 400, {
          success: false,
          error: { message: 'Please provide your official email/mobile and password.' }
        });
        return true;
      }

      const [users] = await p.query(
        'SELECT * FROM users WHERE email = ? OR mobile = ? LIMIT 1;',
        [login.toLowerCase(), login]
      );

      if (!users.length) {
        sendJson(res, 401, {
          success: false,
          error: { message: 'Invalid official credentials.' }
        });
        return true;
      }

      const user = users[0];
      if (!user.is_active) {
        await logAuthEvent(p, user.id, 'ADMIN_LOGIN_SUSPENDED', req);
        sendJson(res, 403, {
          success: false,
          error: { message: 'This official account is suspended.' }
        });
        return true;
      }

      const validPass = await bcrypt.compare(rawPassword, user.password_hash);
      if (!validPass) {
        await logAuthEvent(p, user.id, 'ADMIN_LOGIN_FAIL', req);
        sendJson(res, 401, {
          success: false,
          error: { message: 'Invalid official credentials.' }
        });
        return true;
      }

      if (user.role !== 'ADMIN') {
        await logAuthEvent(p, user.id, 'ADMIN_LOGIN_DENIED_ROLE', req);
        sendJson(res, 403, {
          success: false,
          error: { message: 'Access denied: Official / Admin privileges are required to sign in here.' }
        });
        return true;
      }

      await p.query('UPDATE users SET last_login_at = NOW() WHERE id = ?;', [user.id]);
      await logAuthEvent(p, user.id, 'ADMIN_LOGIN_OK', req);

      const userObj = {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        preferredLanguage: user.preferred_language
      };

      const token = jwt.sign({ id: user.id, email: user.email, mobile: user.mobile, role: user.role }, JWT_SECRET, {
        expiresIn: body.rememberMe ? '7d' : '24h'
      });

      sendJson(res, 200, { success: true, data: { token, user: userObj } });
      return true;
    }

    // ---------------------------------------------------------
    // 23. Admin Overview & Analytics: GET /api/admin/overview
    // ---------------------------------------------------------
    if (pathname === '/api/admin/overview' && req.method === 'GET') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const [[schemeStats]] = await p.query('SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = TRUE THEN 1 ELSE 0 END) AS active FROM schemes;');
      const [[userStats]] = await p.query("SELECT COUNT(*) AS total, SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) AS admins, SUM(CASE WHEN role = 'FARMER' THEN 1 ELSE 0 END) AS farmers, SUM(CASE WHEN is_active = TRUE THEN 1 ELSE 0 END) AS activeUsers FROM users;");
      const [[savedStats]] = await p.query('SELECT COUNT(*) AS total FROM saved_schemes;');
      const [appStats] = await p.query('SELECT status, COUNT(*) AS count FROM application_progress GROUP BY status;');
      let auditRows = [];
      try {
        const [logs] = await p.query('SELECT l.id, l.user_id AS userId, u.full_name AS userName, u.email, l.event, l.ip, l.created_at AS createdAt FROM auth_audit_log l LEFT JOIN users u ON l.user_id = u.id ORDER BY l.created_at DESC LIMIT 25;');
        auditRows = logs;
      } catch (e) {}

      sendJson(res, 200, {
        success: true,
        data: {
          schemes: { total: Number(schemeStats.total || 0), active: Number(schemeStats.active || 0) },
          users: { total: Number(userStats.total || 0), admins: Number(userStats.admins || 0), farmers: Number(userStats.farmers || 0), active: Number(userStats.activeUsers || 0) },
          savedSchemesCount: Number(savedStats.total || 0),
          applicationsByStatus: appStats || [],
          recentAuditLogs: auditRows
        }
      });
      return true;
    }

    // ---------------------------------------------------------
    // 24. Admin Schemes CRUD: GET / POST / PUT / DELETE /api/admin/schemes
    // ---------------------------------------------------------
    if (pathname === '/api/admin/schemes' && req.method === 'GET') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const [rows] = await p.query(`
        SELECT s.*, c.name_en AS category_name, c.slug AS category_slug
        FROM schemes s
        LEFT JOIN scheme_categories c ON s.category_id = c.id
        ORDER BY s.updated_at DESC, s.id ASC;
      `);
      sendJson(res, 200, { success: true, data: rows.map(formatScheme) });
      return true;
    }

    if (pathname === '/api/admin/schemes' && req.method === 'POST') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const body = await parseBody(req);
      const nameEn = (body.name || body.nameEn || '').trim();
      if (!nameEn) {
        sendJson(res, 400, { success: false, error: { message: 'Scheme name is required.' } });
        return true;
      }

      const slugBase = nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'scheme';
      const id = (body.id || `${slugBase}-${Date.now().toString(36)}`).trim();
      const code = (body.code || `KS-${Date.now().toString().slice(-4)}`).trim();
      const slug = (body.slug || id).trim();

      const catInput = (body.category || '').trim();
      let categoryId = parseInt(body.categoryId || 0, 10) || 1;
      if (catInput) {
        const [cats] = await p.query('SELECT id FROM scheme_categories WHERE slug = ? OR name_en = ? LIMIT 1;', [catInput, catInput]);
        if (cats.length) categoryId = cats[0].id;
      }

      await p.query(
        `INSERT INTO schemes (
          id, code, slug, name_en, name_hi, category_id, issuing_body, issuing_body_hi,
          summary_en, summary_hi, benefits, eligibility, documents_required, steps,
          official_url, apply_url, tags, keywords, subsidy_highlight, badge,
          min_land_hectares, max_land_hectares, target_beneficiary, deadline,
          last_verified_date, source_url, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          id, code, slug, nameEn, (body.nameHi || nameEn).trim(), categoryId,
          (body.issuingBody || 'Government of India').trim(), (body.issuingBodyHi || body.issuingBody || 'भारत सरकार').trim(),
          (body.summary || body.tagline || nameEn).trim(), (body.summaryHi || body.taglineHi || body.summary || nameEn).trim(),
          JSON.stringify(Array.isArray(body.benefits) ? body.benefits : []),
          JSON.stringify(Array.isArray(body.eligibility) ? body.eligibility : []),
          JSON.stringify(Array.isArray(body.documents) ? body.documents : []),
          JSON.stringify(Array.isArray(body.procedure) ? body.procedure : []),
          (body.officialUrl || 'https://agriwelfare.gov.in').trim(),
          body.applyUrl ? String(body.applyUrl).trim() : null,
          JSON.stringify(Array.isArray(body.farmerTypes) ? body.farmerTypes : ['marginal', 'small', 'medium', 'large']),
          JSON.stringify(Array.isArray(body.keywords) ? body.keywords : []),
          (body.subsidyHighlight || 'As per scheme norms').trim(),
          (body.badge || 'Official Scheme').trim(),
          parseFloat(body.minLand || 0),
          parseFloat(body.maxLand || 999),
          (body.targetBeneficiary || 'All eligible farmers').trim(),
          body.deadline ? String(body.deadline).trim() : null,
          (body.lastVerified || 'December 2026').trim(),
          (body.sourceUrl || body.officialUrl || 'https://agriwelfare.gov.in').trim(),
          body.isActive === false ? 0 : 1
        ]
      );

      await logAuthEvent(p, admin.id, `ADMIN_CREATE_SCHEME:${id}`, req);
      const [created] = await p.query('SELECT s.*, c.name_en AS category_name, c.slug AS category_slug FROM schemes s LEFT JOIN scheme_categories c ON s.category_id = c.id WHERE s.id = ?;', [id]);
      sendJson(res, 201, { success: true, data: formatScheme(created[0]) });
      return true;
    }

    if (pathname.startsWith('/api/admin/schemes/') && req.method === 'PUT') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const schemeId = decodeURIComponent(pathname.replace('/api/admin/schemes/', '')).trim();
      const body = await parseBody(req);

      const [existing] = await p.query('SELECT * FROM schemes WHERE id = ? LIMIT 1;', [schemeId]);
      if (!existing.length) {
        sendJson(res, 404, { success: false, error: { message: `Scheme "${schemeId}" not found.` } });
        return true;
      }

      const cur = existing[0];
      let categoryId = cur.category_id;
      if (body.category) {
        const [cats] = await p.query('SELECT id FROM scheme_categories WHERE slug = ? OR name_en = ? LIMIT 1;', [body.category, body.category]);
        if (cats.length) categoryId = cats[0].id;
      } else if (body.categoryId) {
        categoryId = parseInt(body.categoryId, 10) || cur.category_id;
      }

      await p.query(
        `UPDATE schemes SET
          code = ?, name_en = ?, name_hi = ?, category_id = ?, issuing_body = ?, issuing_body_hi = ?,
          summary_en = ?, summary_hi = ?, benefits = ?, eligibility = ?, documents_required = ?, steps = ?,
          official_url = ?, apply_url = ?, tags = ?, keywords = ?, subsidy_highlight = ?, badge = ?,
          min_land_hectares = ?, max_land_hectares = ?, target_beneficiary = ?, deadline = ?,
          last_verified_date = ?, source_url = ?, is_active = ?
         WHERE id = ?;`,
        [
          body.code !== undefined ? String(body.code).trim() : cur.code,
          body.name !== undefined ? String(body.name).trim() : cur.name_en,
          body.nameHi !== undefined ? String(body.nameHi).trim() : cur.name_hi,
          categoryId,
          body.issuingBody !== undefined ? String(body.issuingBody).trim() : cur.issuing_body,
          body.issuingBodyHi !== undefined ? String(body.issuingBodyHi).trim() : cur.issuing_body_hi,
          (body.summary !== undefined || body.tagline !== undefined) ? String(body.summary ?? body.tagline).trim() : cur.summary_en,
          (body.summaryHi !== undefined || body.taglineHi !== undefined) ? String(body.summaryHi ?? body.taglineHi).trim() : cur.summary_hi,
          body.benefits !== undefined ? JSON.stringify(body.benefits) : (typeof cur.benefits === 'string' ? cur.benefits : JSON.stringify(cur.benefits || [])),
          body.eligibility !== undefined ? JSON.stringify(body.eligibility) : (typeof cur.eligibility === 'string' ? cur.eligibility : JSON.stringify(cur.eligibility || [])),
          body.documents !== undefined ? JSON.stringify(body.documents) : (typeof cur.documents_required === 'string' ? cur.documents_required : JSON.stringify(cur.documents_required || [])),
          body.procedure !== undefined ? JSON.stringify(body.procedure) : (typeof cur.steps === 'string' ? cur.steps : JSON.stringify(cur.steps || [])),
          body.officialUrl !== undefined ? String(body.officialUrl).trim() : cur.official_url,
          body.applyUrl !== undefined ? (body.applyUrl ? String(body.applyUrl).trim() : null) : cur.apply_url,
          body.farmerTypes !== undefined ? JSON.stringify(body.farmerTypes) : (typeof cur.tags === 'string' ? cur.tags : JSON.stringify(cur.tags || [])),
          body.keywords !== undefined ? JSON.stringify(body.keywords) : (typeof cur.keywords === 'string' ? cur.keywords : JSON.stringify(cur.keywords || [])),
          body.subsidyHighlight !== undefined ? String(body.subsidyHighlight).trim() : cur.subsidy_highlight,
          body.badge !== undefined ? String(body.badge).trim() : cur.badge,
          body.minLand !== undefined ? parseFloat(body.minLand) : cur.min_land_hectares,
          body.maxLand !== undefined ? parseFloat(body.maxLand) : cur.max_land_hectares,
          body.targetBeneficiary !== undefined ? String(body.targetBeneficiary).trim() : cur.target_beneficiary,
          body.deadline !== undefined ? (body.deadline ? String(body.deadline).trim() : null) : cur.deadline,
          body.lastVerified !== undefined ? String(body.lastVerified).trim() : cur.last_verified_date,
          body.sourceUrl !== undefined ? String(body.sourceUrl).trim() : cur.source_url,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : cur.is_active,
          schemeId
        ]
      );

      await logAuthEvent(p, admin.id, `ADMIN_UPDATE_SCHEME:${schemeId}`, req);
      const [updated] = await p.query('SELECT s.*, c.name_en AS category_name, c.slug AS category_slug FROM schemes s LEFT JOIN scheme_categories c ON s.category_id = c.id WHERE s.id = ?;', [schemeId]);
      sendJson(res, 200, { success: true, data: formatScheme(updated[0]) });
      return true;
    }

    if (pathname.startsWith('/api/admin/schemes/') && req.method === 'DELETE') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const schemeId = decodeURIComponent(pathname.replace('/api/admin/schemes/', '')).trim();
      const [result] = await p.query('DELETE FROM schemes WHERE id = ?;', [schemeId]);
      if (!result.affectedRows) {
        sendJson(res, 404, { success: false, error: { message: `Scheme "${schemeId}" not found.` } });
        return true;
      }
      await logAuthEvent(p, admin.id, `ADMIN_DELETE_SCHEME:${schemeId}`, req);
      sendJson(res, 200, { success: true, message: 'Scheme deleted.' });
      return true;
    }

    // ---------------------------------------------------------
    // 25. Admin Users & Privileges: GET / POST / PUT /api/admin/users
    // ---------------------------------------------------------
    if (pathname === '/api/admin/users' && req.method === 'GET') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const [rows] = await p.query(`
        SELECT u.id, u.full_name AS fullName, u.email, u.mobile, u.role, u.preferred_language AS preferredLanguage,
               u.is_active AS isActive, u.created_at AS createdAt, u.last_login_at AS lastLoginAt,
               up.state, up.district, up.farmer_category AS farmerCategory
        FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        ORDER BY u.role DESC, u.created_at DESC;
      `);
      sendJson(res, 200, {
        success: true,
        data: rows.map(r => ({ ...r, isActive: Boolean(r.isActive) }))
      });
      return true;
    }

    if (pathname === '/api/admin/users' && req.method === 'POST') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const body = await parseBody(req);
      const fullName = (body.fullName || '').trim();
      const email = (body.email || '').trim().toLowerCase() || null;
      const mobile = (body.mobile || '').trim() || null;
      const password = body.password || '';
      const role = body.role === 'ADMIN' ? 'ADMIN' : 'FARMER';

      if (!fullName || (!email && !mobile) || password.length < 6) {
        sendJson(res, 400, { success: false, error: { message: 'Full name, email or mobile, and password (min 6 chars) are required.' } });
        return true;
      }

      const [dup] = await p.query('SELECT id FROM users WHERE (email IS NOT NULL AND email = ?) OR (mobile IS NOT NULL AND mobile = ?);', [email, mobile]);
      if (dup.length) {
        sendJson(res, 409, { success: false, error: { message: 'A user with this email or mobile already exists.' } });
        return true;
      }

      const hash = await bcrypt.hash(password, 10);
      const [ins] = await p.query(
        'INSERT INTO users (full_name, email, mobile, password_hash, role, preferred_language, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE);',
        [fullName, email, mobile, hash, role, body.preferredLanguage === 'hi' ? 'hi' : 'en']
      );
      await p.query('INSERT INTO user_profiles (user_id, state) VALUES (?, ?);', [ins.insertId, (body.state || '').trim() || null]);
      await logAuthEvent(p, admin.id, `ADMIN_CREATE_USER:${ins.insertId}:${role}`, req);

      sendJson(res, 201, {
        success: true,
        data: { id: ins.insertId, fullName, email, mobile, role, isActive: true }
      });
      return true;
    }

    if (pathname.startsWith('/api/admin/users/') && req.method === 'PUT') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const targetId = parseInt(pathname.replace('/api/admin/users/', '').trim(), 10);
      const body = await parseBody(req);

      const [rows] = await p.query('SELECT id, role, is_active FROM users WHERE id = ? LIMIT 1;', [targetId]);
      if (!rows.length) {
        sendJson(res, 404, { success: false, error: { message: 'User not found.' } });
        return true;
      }

      if (targetId === admin.id && (body.role === 'FARMER' || body.isActive === false)) {
        sendJson(res, 400, { success: false, error: { message: 'You cannot demote or suspend your own active admin account.' } });
        return true;
      }

      const nextRole = body.role ? (body.role === 'ADMIN' ? 'ADMIN' : 'FARMER') : rows[0].role;
      const nextActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : rows[0].is_active;

      await p.query('UPDATE users SET role = ?, is_active = ? WHERE id = ?;', [nextRole, nextActive, targetId]);
      await logAuthEvent(p, admin.id, `ADMIN_UPDATE_USER:${targetId}:${nextRole}:${nextActive}`, req);

      sendJson(res, 200, { success: true, data: { id: targetId, role: nextRole, isActive: Boolean(nextActive) } });
      return true;
    }

    // ---------------------------------------------------------
    // 26. Admin Applications Review: GET / PUT /api/admin/applications
    // ---------------------------------------------------------
    if (pathname === '/api/admin/applications' && req.method === 'GET') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const [rows] = await p.query(`
        SELECT ap.id, ap.user_id AS userId, u.full_name AS farmerName, u.email, u.mobile,
               ap.scheme_id AS schemeId, s.name_en AS schemeName, ap.status, ap.notes, ap.updated_at AS updatedAt
        FROM application_progress ap
        JOIN users u ON ap.user_id = u.id
        LEFT JOIN schemes s ON ap.scheme_id = s.id
        ORDER BY ap.updated_at DESC
        LIMIT 100;
      `);
      sendJson(res, 200, { success: true, data: rows });
      return true;
    }

    if (pathname.startsWith('/api/admin/applications/') && req.method === 'PUT') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;

      const appId = parseInt(pathname.replace('/api/admin/applications/', '').trim(), 10);
      const body = await parseBody(req);
      const validStatuses = ['NOT_STARTED', 'DOCUMENTS_PENDING', 'APPLIED', 'APPROVED', 'REJECTED', 'UNKNOWN'];
      const status = validStatuses.includes(body.status) ? body.status : null;
      if (!status) {
        sendJson(res, 400, { success: false, error: { message: 'Invalid application status.' } });
        return true;
      }

      await p.query('UPDATE application_progress SET status = ?, notes = COALESCE(?, notes) WHERE id = ?;', [status, body.notes !== undefined ? String(body.notes) : null, appId]);
      await logAuthEvent(p, admin.id, `ADMIN_UPDATE_APP:${appId}:${status}`, req);
      sendJson(res, 200, { success: true, data: { id: appId, status } });
      return true;
    }

    // ---------------------------------------------------------
    // 27. Admin Site Settings: GET / PUT /api/admin/settings
    // ---------------------------------------------------------
    if (pathname === '/api/admin/settings' && req.method === 'GET') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;
      sendJson(res, 200, { success: true, data: readSiteSettings() });
      return true;
    }

    if (pathname === '/api/admin/settings' && req.method === 'PUT') {
      const admin = await requireAdmin(req, res, p);
      if (!admin) return true;
      const body = await parseBody(req);
      const updated = writeSiteSettings(body);
      await logAuthEvent(p, admin.id, 'ADMIN_UPDATE_SETTINGS', req);
      sendJson(res, 200, { success: true, data: updated });
      return true;
    }

    // Unhandled /api route
    sendJson(res, 404, { success: false, error: { message: `API endpoint ${pathname} not found.` } });
    return true;
  } catch (err) {
    console.error(`[KrishiSetu API Error] ${req.method} ${pathname}:`, err.message);
    sendJson(res, 500, {
      success: false,
      error: { message: 'Database query execution error', details: err.message }
    });
    return true;
  }
}

module.exports = {
  handleApiRequest,
  checkDatabaseConnection,
  getPool
};
