import { Pool } from 'pg';
import crypto from 'crypto';
import dotenv from 'dotenv';
import type { SessionRecord, UserRecord, FeedbackRecord, FeedbackStatsRecord } from './types.js';
import { hashPassword } from './storage.js';
dotenv.config();

let pool: Pool | null = null;

export const AUTH_DATABASE_CONFIGURATION_ERROR =
  'Authentication database is not configured. Configure DATABASE_URL or POSTGRES_URL in the backend environment.';

let lastValidationDiagnostic: string | null = null;

/**
 * Mask passwords and credentials in connection string for safe diagnostic logging
 */
export function maskPostgresConnectionString(rawUrl?: string): string {
  if (!rawUrl) return '';
  return rawUrl.replace(/:\/\/([^:]+):([^@]+)@/g, '://$1:***@');
}

/**
 * Validates and normalizes PostgreSQL connection string.
 * Intercepts placeholder hosts (e.g. 'HOST', 'YOUR_HOST') to prevent 'getaddrinfo ENOTFOUND HOST' DNS errors.
 */
export function validateAndNormalizePostgresConnectionString(raw?: string): {
  valid: boolean;
  normalized?: string;
  hostname?: string;
  error?: string;
} {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, error: 'Database connection string is empty.' };
  }

  let trimmed = raw.trim();

  // Normalize single-slash or typo schemes e.g. postgresql:/ or postgres:/
  if (trimmed.startsWith('postgresql:/') && !trimmed.startsWith('postgresql://')) {
    trimmed = trimmed.replace('postgresql:/', 'postgresql://');
  } else if (trimmed.startsWith('postgres:/') && !trimmed.startsWith('postgres://')) {
    trimmed = trimmed.replace('postgres:/', 'postgres://');
  }

  // Known template placeholders that cause 'getaddrinfo ENOTFOUND HOST'
  const PLACEHOLDER_HOSTNAMES = new Set([
    'host',
    'your_host',
    'your-host',
    '<host>',
    '[your_host]',
    'your_postgres_host',
    'your_postgres_host_here',
    'my_host',
    'placeholder',
    'hostname',
    'database_host',
    'example.com'
  ]);

  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();

    // Check placeholder hostname
    if (
      PLACEHOLDER_HOSTNAMES.has(hostname) ||
      hostname.startsWith('your_') ||
      hostname.startsWith('your-') ||
      hostname.includes('<') ||
      hostname.includes('>')
    ) {
      return {
        valid: false,
        hostname: parsed.hostname,
        error: `DATABASE_URL contains placeholder host "${parsed.hostname}". Please configure your actual PostgreSQL server host or IP address (e.g. 127.0.0.1 for local or your cloud database host for Vercel).`
      };
    }

    // Check unconfigured password placeholders
    if (
      parsed.password &&
      (parsed.password.includes('YOUR_POSTGRES_') ||
        parsed.password.includes('YOUR_PASSWORD') ||
        parsed.password.includes('<PASSWORD>'))
    ) {
      return {
        valid: false,
        hostname: parsed.hostname,
        error: `DATABASE_URL contains placeholder password. Please replace placeholder password with your actual PostgreSQL database password.`
      };
    }

    return {
      valid: true,
      normalized: trimmed,
      hostname: parsed.hostname
    };
  } catch (err: any) {
    return {
      valid: false,
      error: `Invalid PostgreSQL connection string format: ${err.message}`
    };
  }
}

export function isPostgresRequired(): boolean {
  return Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
}

export function getPostgresPool(): Pool | null {
  const rawConnectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!rawConnectionString || rawConnectionString.trim() === '') {
    return null;
  }

  const validation = validateAndNormalizePostgresConnectionString(rawConnectionString);
  if (!validation.valid || !validation.normalized) {
    if (validation.error && validation.error !== lastValidationDiagnostic) {
      lastValidationDiagnostic = validation.error;
      console.warn(`[PostgreSQL Diagnostic] ${validation.error}`);
    }
    return null;
  }

  const connectionString = validation.normalized;
  const hostname = validation.hostname || '';

  if (!pool) {
    // SSL requirement: Enable SSL for remote/cloud hosts (e.g. Neon, Supabase, Render, AWS RDS)
    // Localhost / 127.0.0.1 do not use SSL
    const isLocalhost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '0.0.0.0';

    const requiresSsl =
      !isLocalhost &&
      (connectionString.includes('sslmode=require') ||
        connectionString.includes('render.com') ||
        connectionString.includes('neon.tech') ||
        connectionString.includes('supabase') ||
        connectionString.includes('pooler.supabase.com') ||
        Boolean(process.env.VERCEL) ||
        process.env.NODE_ENV === 'production');

    pool = new Pool({
      connectionString,
      ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    });

    pool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client:', err);
    });
  }

  return pool;
}

function requirePostgresPool(): Pool {
  const postgresPool = getPostgresPool();
  if (!postgresPool) {
    const customError = lastValidationDiagnostic
      ? `PostgreSQL connection error: ${lastValidationDiagnostic}`
      : AUTH_DATABASE_CONFIGURATION_ERROR;
    throw new Error(customError);
  }
  return postgresPool;
}

export async function getPostgresUserByEmail(email: string): Promise<UserRecord | undefined> {
  const result = await requirePostgresPool().query<{
    id: string;
    name: string;
    email: string;
    password_hash: string;
    salt: string;
    role: string;
    created_at: Date | string;
  }>(
    'SELECT id, name, email, password_hash, salt, role, created_at FROM users WHERE lower(email) = lower($1)',
    [email]
  );
  const row = result.rows[0];
  if (!row) return undefined;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    salt: row.salt,
    role: row.role,
    createdAt: new Date(row.created_at).toISOString()
  };
}

export async function createPostgresUser(name: string, email: string, password: string): Promise<UserRecord> {
  const id = `user-${crypto.randomUUID()}`;
  const { salt, hash } = hashPassword(password);
  const result = await requirePostgresPool().query<{
    id: string;
    name: string;
    email: string;
    password_hash: string;
    salt: string;
    role: string;
    created_at: Date | string;
  }>(
    `INSERT INTO users (id, name, email, password_hash, salt, role)
     VALUES ($1, $2, $3, $4, $5, 'Recruiter')
     RETURNING id, name, email, password_hash, salt, role, created_at`,
    [id, name, email.toLowerCase(), hash, salt]
  );
  const row = result.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    salt: row.salt,
    role: row.role,
    createdAt: new Date(row.created_at).toISOString()
  };
}

export async function createPostgresSession(userId: string, ttlMs: number): Promise<SessionRecord> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + ttlMs;
  await requirePostgresPool().query(
    'INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
    [token, userId, new Date(expiresAt)]
  );
  return { token, userId, expiresAt };
}

export async function getPostgresSession(token: string): Promise<{ session: SessionRecord; user: UserRecord } | undefined> {
  const result = await requirePostgresPool().query<{
    token: string;
    session_user_id: string;
    expires_at: Date | string;
    id: string;
    name: string;
    email: string;
    password_hash: string;
    salt: string;
    role: string;
    created_at: Date | string;
  }>(
    `SELECT s.token, s.user_id AS session_user_id, s.expires_at,
            u.id, u.name, u.email, u.password_hash, u.salt, u.role, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > NOW()`,
    [token]
  );
  const row = result.rows[0];
  if (!row) return undefined;
  return {
    session: {
      token: row.token,
      userId: row.session_user_id,
      expiresAt: new Date(row.expires_at).getTime()
    },
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      salt: row.salt,
      role: row.role,
      createdAt: new Date(row.created_at).toISOString()
    }
  };
}

export async function deletePostgresSession(token: string): Promise<void> {
  await requirePostgresPool().query('DELETE FROM sessions WHERE token = $1', [token]);
}

/**
 * Initializes PostgreSQL tables matching RecruitAI schema
 */
export async function initializePostgresDatabase(): Promise<boolean> {
  const p = getPostgresPool();
  if (!p) {
    return false;
  }

  try {
    const client = await p.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          salt VARCHAR(255) NOT NULL,
          role VARCHAR(100) NOT NULL DEFAULT 'Technical Recruiter',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS sessions (
          token VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        );

        CREATE TABLE IF NOT EXISTS jobs (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title VARCHAR(255) NOT NULL,
          department VARCHAR(100) NOT NULL,
          location VARCHAR(100) NOT NULL,
          employment_type VARCHAR(50) NOT NULL,
          applicants_count INT DEFAULT 0,
          status VARCHAR(50) NOT NULL DEFAULT 'Open',
          created_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          description TEXT NOT NULL,
          required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
          preferred_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
          min_experience VARCHAR(50) NOT NULL,
          education_requirements VARCHAR(255) NOT NULL,
          responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb
        );

        CREATE TABLE IF NOT EXISTS candidates (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL,
          phone VARCHAR(50),
          location VARCHAR(100),
          "current_role" VARCHAR(100) NOT NULL,
          key_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
          experience_years INT NOT NULL DEFAULT 0,
          education VARCHAR(255) NOT NULL,
          education_details JSONB DEFAULT '[]'::jsonb,
          work_history JSONB DEFAULT '[]'::jsonb,
          certifications JSONB DEFAULT '[]'::jsonb,
          associated_job_id VARCHAR(64),
          associated_job_title VARCHAR(255),
          match_score INT DEFAULT 0,
          date_added TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          status VARCHAR(50) NOT NULL DEFAULT 'New',
          summary TEXT,
          resume_file_name VARCHAR(255),
          resume_file_size VARCHAR(50),
          resume_text_content TEXT
        );

        CREATE TABLE IF NOT EXISTS matches (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          candidate_id VARCHAR(64) NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
          job_id VARCHAR(64) NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
          candidate_name VARCHAR(255) NOT NULL,
          job_title VARCHAR(255) NOT NULL,
          overall_score INT NOT NULL,
          skills_score INT NOT NULL,
          experience_score INT NOT NULL,
          education_score INT NOT NULL,
          matching_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
          missing_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
          strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
          experience_comparison JSONB NOT NULL,
          education_comparison JSONB NOT NULL,
          missing_info_notes JSONB DEFAULT '[]'::jsonb,
          suggested_questions JSONB DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS interviews (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          number INT NOT NULL,
          role VARCHAR(255) NOT NULL,
          related_job_id VARCHAR(64),
          text TEXT NOT NULL,
          category VARCHAR(100) NOT NULL,
          difficulty VARCHAR(50) NOT NULL,
          evaluation_criteria TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS activities (
          id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          type VARCHAR(100) NOT NULL,
          title VARCHAR(255) NOT NULL,
          description TEXT NOT NULL,
          timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          username VARCHAR(255) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS feedbacks (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL,
          rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
          message TEXT NOT NULL,
          user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_feedbacks_created_at ON feedbacks(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_feedbacks_rating ON feedbacks(rating);
      `);

      console.log('✓ PostgreSQL tables initialized and ready.');
      return true;
    } finally {
      client.release();
    }
  } catch (err) {
    console.warn('PostgreSQL connection/init note:', (err as any).message);
    return false;
  }
}

/**
 * Check if a duplicate review was submitted from the same email recently (within 15 minutes) or identical message
 */
export async function checkDuplicatePostgresFeedback(email: string, message: string): Promise<boolean> {
  const pool = requirePostgresPool();
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedMessage = message.trim();

  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text as count FROM feedbacks
     WHERE lower(email) = $1
       AND (lower(message) = lower($2) OR created_at > NOW() - INTERVAL '10 minutes')`,
    [normalizedEmail, normalizedMessage]
  );
  const count = parseInt(result.rows[0]?.count || '0', 10);
  return count > 0;
}

/**
 * Create a new feedback record in PostgreSQL
 */
export async function createPostgresFeedback(params: {
  name: string;
  email: string;
  rating: number;
  message: string;
  userId?: string | null;
}): Promise<FeedbackRecord> {
  const pool = requirePostgresPool();
  const id = `fb-${crypto.randomUUID()}`;
  const result = await pool.query<{
    id: string;
    name: string;
    email: string;
    rating: number;
    message: string;
    user_id: string | null;
    created_at: Date | string;
  }>(
    `INSERT INTO feedbacks (id, name, email, rating, message, user_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     RETURNING id, name, email, rating, message, user_id, created_at`,
    [id, params.name.trim(), params.email.trim().toLowerCase(), params.rating, params.message.trim(), params.userId || null]
  );

  const row = result.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    rating: row.rating,
    message: row.message,
    userId: row.user_id,
    createdAt: new Date(row.created_at).toISOString()
  };
}

/**
 * List feedbacks with search, rating filter, and sorting
 */
export async function getPostgresFeedbacks(options: {
  search?: string;
  rating?: number;
  sort?: 'newest' | 'oldest';
  limit?: number;
  offset?: number;
} = {}): Promise<{ feedbacks: FeedbackRecord[]; total: number }> {
  const pool = requirePostgresPool();
  const conditions: string[] = [];
  const params: any[] = [];

  if (options.search && options.search.trim()) {
    params.push(`%${options.search.trim().toLowerCase()}%`);
    conditions.push(`(lower(name) LIKE $${params.length} OR lower(message) LIKE $${params.length} OR lower(email) LIKE $${params.length})`);
  }

  if (options.rating && options.rating >= 1 && options.rating <= 5) {
    params.push(options.rating);
    conditions.push(`rating = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderClause = options.sort === 'oldest' ? 'ORDER BY created_at ASC' : 'ORDER BY created_at DESC';

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text as count FROM feedbacks ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0]?.count || '0', 10);

  let paginationClause = '';
  if (options.limit && options.limit > 0) {
    params.push(options.limit);
    paginationClause += ` LIMIT $${params.length}`;
    if (options.offset && options.offset > 0) {
      params.push(options.offset);
      paginationClause += ` OFFSET $${params.length}`;
    }
  }

  const query = `
    SELECT id, name, email, rating, message, user_id, created_at
    FROM feedbacks
    ${whereClause}
    ${orderClause}
    ${paginationClause}
  `;

  const result = await pool.query<{
    id: string;
    name: string;
    email: string;
    rating: number;
    message: string;
    user_id: string | null;
    created_at: Date | string;
  }>(query, params);

  const feedbacks: FeedbackRecord[] = result.rows.map(row => ({
    id: row.id,
    name: row.name,
    email: row.email,
    rating: row.rating,
    message: row.message,
    userId: row.user_id,
    createdAt: new Date(row.created_at).toISOString()
  }));

  return { feedbacks, total };
}

/**
 * Get feedback statistics (total, average rating, 5-star count, distribution, recent)
 */
export async function getPostgresFeedbackStats(): Promise<FeedbackStatsRecord> {
  const pool = requirePostgresPool();

  const statsResult = await pool.query<{
    total: string;
    avg_rating: string | null;
    five_star_count: string;
    rating_1: string;
    rating_2: string;
    rating_3: string;
    rating_4: string;
    rating_5: string;
  }>(`
    SELECT
      COUNT(*)::text AS total,
      ROUND(AVG(rating)::numeric, 1)::text AS avg_rating,
      COUNT(*) FILTER (WHERE rating = 5)::text AS five_star_count,
      COUNT(*) FILTER (WHERE rating = 1)::text AS rating_1,
      COUNT(*) FILTER (WHERE rating = 2)::text AS rating_2,
      COUNT(*) FILTER (WHERE rating = 3)::text AS rating_3,
      COUNT(*) FILTER (WHERE rating = 4)::text AS rating_4,
      COUNT(*) FILTER (WHERE rating = 5)::text AS rating_5
    FROM feedbacks
  `);

  const row = statsResult.rows[0];
  const total = parseInt(row?.total || '0', 10);
  const averageRating = row?.avg_rating ? parseFloat(row.avg_rating) : 0;
  const fiveStarCount = parseInt(row?.five_star_count || '0', 10);

  const recentResult = await pool.query<{
    id: string;
    name: string;
    email: string;
    rating: number;
    message: string;
    user_id: string | null;
    created_at: Date | string;
  }>(`
    SELECT id, name, email, rating, message, user_id, created_at
    FROM feedbacks
    ORDER BY created_at DESC
    LIMIT 3
  `);

  const recent: FeedbackRecord[] = recentResult.rows.map(r => ({
    id: r.id,
    name: r.name,
    email: r.email,
    rating: r.rating,
    message: r.message,
    userId: r.user_id,
    createdAt: new Date(r.created_at).toISOString()
  }));

  return {
    total,
    averageRating,
    fiveStarCount,
    distribution: {
      1: parseInt(row?.rating_1 || '0', 10),
      2: parseInt(row?.rating_2 || '0', 10),
      3: parseInt(row?.rating_3 || '0', 10),
      4: parseInt(row?.rating_4 || '0', 10),
      5: parseInt(row?.rating_5 || '0', 10)
    },
    recent
  };
}

/**
 * Delete a feedback record from PostgreSQL
 */
export async function deletePostgresFeedback(id: string): Promise<boolean> {
  const pool = requirePostgresPool();
  const result = await pool.query('DELETE FROM feedbacks WHERE id = $1', [id]);
  return (result.rowCount ?? 0) > 0;
}

