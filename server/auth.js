const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { prisma } = require('./db');

const router = express.Router();
const OAUTH_ATTEMPT_TTL_MS = 10 * 60 * 1000;
const EXCHANGE_CODE_TTL_MS = 60 * 1000;
const DEVELOPMENT_JWT_SECRET = 'go-game-secret-key-2024';

function getJwtSecret() {
    if (process.env.JWT_SECRET) {
        return process.env.JWT_SECRET;
    }

    // A development-only default preserves the existing local workflow. Production
    // must always provide an explicit secret, and tests can inject one via env.
    if (process.env.NODE_ENV !== 'production') {
        return DEVELOPMENT_JWT_SECRET;
    }

    return null;
}

function validateAuthConfig({ requireGithub = false } = {}) {
    if (!getJwtSecret()) {
        throw new Error('JWT_SECRET is required in production');
    }

    if (!requireGithub) {
        return true;
    }

    const requiredGithubVariables = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL'];
    const missingVariable = requiredGithubVariables.find((name) => !process.env[name]);
    if (missingVariable) {
        throw new Error(`${missingVariable} is required for GitHub OAuth`);
    }

    const callbackUrl = new URL(process.env.GITHUB_CALLBACK_URL);
    if (process.env.GITHUB_POST_LOGIN_REDIRECT_URL) {
        const postLoginUrl = new URL(process.env.GITHUB_POST_LOGIN_REDIRECT_URL);
        if (postLoginUrl.origin !== callbackUrl.origin) {
            throw new Error('GITHUB_POST_LOGIN_REDIRECT_URL must use the callback origin');
        }
    }

    return true;
}

function ensureJwtConfigured(res) {
    try {
        validateAuthConfig();
        return true;
    } catch {
        res.status(503).json({ error: '認証設定が完了していません' });
        return false;
    }
}

function issueToken(user) {
    const jwtSecret = getJwtSecret();
    if (!jwtSecret) {
        throw new Error('JWT_SECRET is required in production');
    }
    return jwt.sign({ id: user.id, username: user.username }, jwtSecret, { expiresIn: '7d' });
}

function sha256(value) {
    return crypto.createHash('sha256').update(value).digest('base64url');
}

function createPkcePair() {
    const verifier = crypto.randomBytes(64).toString('base64url');
    return { verifier, challenge: sha256(verifier) };
}

function getEncryptionKey() {
    const jwtSecret = getJwtSecret();
    if (!jwtSecret) {
        return null;
    }
    return crypto.createHash('sha256').update(`github-pkce:${jwtSecret}`).digest();
}

function encryptVerifier(verifier) {
    const key = getEncryptionKey();
    if (!key) {
        throw new Error('JWT_SECRET is required in production');
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(verifier, 'utf8'), cipher.final()]);
    return {
        ciphertext: ciphertext.toString('base64url'),
        iv: iv.toString('base64url'),
        tag: cipher.getAuthTag().toString('base64url')
    };
}

function decryptVerifier(attempt) {
    const key = getEncryptionKey();
    if (!key) {
        throw new Error('JWT_SECRET is required in production');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(attempt.encryptionIv, 'base64url'));
    decipher.setAuthTag(Buffer.from(attempt.encryptionTag, 'base64url'));
    return Buffer.concat([
        decipher.update(Buffer.from(attempt.codeVerifierCiphertext, 'base64url')),
        decipher.final()
    ]).toString('utf8');
}

function getGithubOAuthConfig() {
    const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret, GITHUB_CALLBACK_URL: callbackUrl } = process.env;
    try {
        validateAuthConfig({ requireGithub: true });
        return { clientId, clientSecret, callbackUrl };
    } catch {
        return null;
    }
}

async function cleanupExpiredAuthRecords() {
    const now = new Date();
    const results = await Promise.allSettled([
        prisma.gitHubOAuthAttempt.deleteMany({ where: { expiresAt: { lt: now } } }),
        prisma.authExchangeCode.deleteMany({ where: { expiresAt: { lt: now } } })
    ]);
    if (results.some((result) => result.status === 'rejected')) {
        // Expiration cleanup is opportunistic and must not break a new login.
        console.error('Expired authentication record cleanup failed');
    }
}

function getPostLoginRedirectUrl(callbackUrl) {
    const configured = process.env.GITHUB_POST_LOGIN_REDIRECT_URL;
    const redirectUrl = configured || new URL('/', callbackUrl).toString();
    const parsed = new URL(redirectUrl);
    // The exchange code must never be sent to another origin by configuration error.
    if (parsed.origin !== new URL(callbackUrl).origin) {
        throw new Error('GITHUB_POST_LOGIN_REDIRECT_URL must use the callback origin');
    }
    return parsed;
}

function githubUsernameCandidate(login, attempt) {
    const normalized = String(login || 'user')
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'user';
    const suffix = attempt === 0 ? '' : `-${attempt + 1}`;
    return `gh-${normalized}`.slice(0, 20 - suffix.length) + suffix;
}

function isUniqueConstraintError(error) {
    return error && error.code === 'P2002';
}

async function findOrCreateGithubUser(githubUser) {
    const githubId = String(githubUser.id);
    const existing = await prisma.user.findUnique({ where: { githubId } });
    if (existing) {
        return existing;
    }

    const profile = {
        githubId,
        githubLogin: typeof githubUser.login === 'string' ? githubUser.login : null,
        githubDisplayName: typeof githubUser.name === 'string' ? githubUser.name : null,
        githubAvatarUrl: typeof githubUser.avatar_url === 'string' ? githubUser.avatar_url : null
    };

    // A GitHub login is display data only. The application's username namespace
    // remains authoritative, avoiding accidental account takeover on collisions.
    for (let attempt = 0; attempt < 100; attempt += 1) {
        try {
            return await prisma.user.create({
                data: { ...profile, username: githubUsernameCandidate(profile.githubLogin, attempt) }
            });
        } catch (error) {
            if (!isUniqueConstraintError(error)) {
                throw error;
            }
            const racedUser = await prisma.user.findUnique({ where: { githubId } });
            if (racedUser) {
                return racedUser;
            }
        }
    }
    throw new Error('Unable to allocate a username for GitHub account');
}

// JWT検証ミドルウェア
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // "Bearer <token>"

    if (!token) {
        return res.status(401).json({ error: '認証が必要です' });
    }

    try {
        const jwtSecret = getJwtSecret();
        if (!jwtSecret) {
            return res.status(503).json({ error: '認証設定が完了していません' });
        }
        const user = jwt.verify(token, jwtSecret);
        req.user = user;
        next();
    } catch {
        return res.status(403).json({ error: 'トークンが無効です' });
    }
}

// ユーザー登録
router.post('/register', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'ユーザー名とパスワードは必須です' });
    }
    if (username.length < 2 || username.length > 20) {
        return res.status(400).json({ error: 'ユーザー名は2〜20文字で入力してください' });
    }
    if (password.length < 4) {
        return res.status(400).json({ error: 'パスワードは4文字以上で入力してください' });
    }
    if (!ensureJwtConfigured(res)) {
        return;
    }

    try {
        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) {
            return res.status(409).json({ error: 'そのユーザー名は既に使われています' });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { username, passwordHash }
        });

        const token = issueToken(user);
        res.status(201).json({ token, username: user.username });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

// ログイン
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'ユーザー名とパスワードは必須です' });
    }
    if (!ensureJwtConfigured(res)) {
        return;
    }

    try {
        const user = await prisma.user.findUnique({ where: { username } });
        if (!user) {
            return res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません' });
        }

        if (!user.passwordHash) {
            return res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません' });
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
            return res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません' });
        }

        const token = issueToken(user);
        res.json({ token, username: user.username });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

// GitHub OAuth authorization endpoint. State is stored as a digest and the
// PKCE verifier is encrypted at rest until the callback consumes it.
router.get('/github/start', async (req, res) => {
    const config = getGithubOAuthConfig();
    if (!config) {
        return res.status(503).json({ error: 'GitHub認証が設定されていません' });
    }

    try {
        await cleanupExpiredAuthRecords();
        const state = crypto.randomBytes(32).toString('base64url');
        const { verifier, challenge } = createPkcePair();
        const encrypted = encryptVerifier(verifier);
        await prisma.gitHubOAuthAttempt.create({
            data: {
                stateHash: sha256(state),
                codeVerifierCiphertext: encrypted.ciphertext,
                encryptionIv: encrypted.iv,
                encryptionTag: encrypted.tag,
                expiresAt: new Date(Date.now() + OAUTH_ATTEMPT_TTL_MS)
            }
        });

        const authorizationUrl = new URL('https://github.com/login/oauth/authorize');
        authorizationUrl.searchParams.set('client_id', config.clientId);
        authorizationUrl.searchParams.set('redirect_uri', config.callbackUrl);
        authorizationUrl.searchParams.set('state', state);
        authorizationUrl.searchParams.set('scope', 'read:user');
        authorizationUrl.searchParams.set('code_challenge', challenge);
        authorizationUrl.searchParams.set('code_challenge_method', 'S256');
        return res.redirect(302, authorizationUrl.toString());
    } catch (error) {
        // Do not log OAuth state, authorization codes, client secrets, or tokens.
        console.error('GitHub OAuth start failed');
        return res.status(500).json({ error: 'GitHub認証を開始できませんでした' });
    }
});

router.get('/github/callback', async (req, res) => {
    const config = getGithubOAuthConfig();
    if (!config) {
        return res.status(503).json({ error: 'GitHub認証が設定されていません' });
    }

    const authorizationCode = typeof req.query.code === 'string' ? req.query.code : null;
    const state = typeof req.query.state === 'string' ? req.query.state : null;
    if (!authorizationCode || !state) {
        return res.status(400).json({ error: 'GitHub認証の応答が不正です' });
    }

    try {
        const attempt = await prisma.gitHubOAuthAttempt.findUnique({ where: { stateHash: sha256(state) } });
        if (!attempt || attempt.usedAt || attempt.expiresAt <= new Date()) {
            return res.status(400).json({ error: 'GitHub認証の状態が無効または期限切れです' });
        }

        // Atomically consume the state before using GitHub's authorization code.
        const consumption = await prisma.gitHubOAuthAttempt.updateMany({
            where: { id: attempt.id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { usedAt: new Date() }
        });
        if (consumption.count !== 1) {
            return res.status(400).json({ error: 'GitHub認証の状態は既に使用されています' });
        }

        const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_id: config.clientId,
                client_secret: config.clientSecret,
                code: authorizationCode,
                redirect_uri: config.callbackUrl,
                code_verifier: decryptVerifier(attempt)
            })
        });
        if (!tokenResponse.ok) {
            return res.status(502).json({ error: 'GitHubとの認証交換に失敗しました' });
        }
        const tokenPayload = await tokenResponse.json();
        if (!tokenPayload || typeof tokenPayload.access_token !== 'string') {
            return res.status(401).json({ error: 'GitHub認証が拒否されました' });
        }

        const profileResponse = await fetch('https://api.github.com/user', {
            headers: {
                Accept: 'application/vnd.github+json',
                Authorization: `Bearer ${tokenPayload.access_token}`,
                'X-GitHub-Api-Version': '2022-11-28'
            }
        });
        if (!profileResponse.ok) {
            return res.status(502).json({ error: 'GitHubユーザー情報を取得できませんでした' });
        }
        const githubUser = await profileResponse.json();
        if (!githubUser || (typeof githubUser.id !== 'number' && typeof githubUser.id !== 'string')) {
            return res.status(502).json({ error: 'GitHubユーザー情報が不正です' });
        }

        const user = await findOrCreateGithubUser(githubUser);
        const exchangeCode = crypto.randomBytes(32).toString('base64url');
        await prisma.authExchangeCode.create({
            data: {
                userId: user.id,
                codeHash: sha256(exchangeCode),
                expiresAt: new Date(Date.now() + EXCHANGE_CODE_TTL_MS)
            }
        });

        const redirectUrl = getPostLoginRedirectUrl(config.callbackUrl);
        redirectUrl.searchParams.set('github_oauth_code', exchangeCode);
        return res.redirect(302, redirectUrl.toString());
    } catch (error) {
        // OAuth authorization code, access token, and profile data are secrets or
        // personal data; deliberately keep them out of logs.
        console.error('GitHub OAuth callback failed');
        return res.status(500).json({ error: 'GitHub認証を完了できませんでした' });
    }
});

// The browser exchanges an opaque short-lived code for the application's JWT.
// GitHub tokens are used only in the callback and are never persisted.
router.post('/github/exchange', async (req, res) => {
    const exchangeCode = typeof req.body?.code === 'string' ? req.body.code : null;
    if (!exchangeCode || exchangeCode.length > 512) {
        return res.status(400).json({ error: '交換コードが不正です' });
    }
    if (!ensureJwtConfigured(res)) {
        return;
    }

    try {
        const record = await prisma.authExchangeCode.findUnique({ where: { codeHash: sha256(exchangeCode) } });
        if (!record || record.usedAt || record.expiresAt <= new Date()) {
            return res.status(401).json({ error: '交換コードが無効または期限切れです' });
        }
        const consumption = await prisma.authExchangeCode.updateMany({
            where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { usedAt: new Date() }
        });
        if (consumption.count !== 1) {
            return res.status(401).json({ error: '交換コードは既に使用されています' });
        }
        const user = await prisma.user.findUnique({ where: { id: record.userId } });
        if (!user) {
            return res.status(404).json({ error: 'ユーザーが見つかりません' });
        }
        return res.json({ token: issueToken(user), username: user.username });
    } catch (error) {
        console.error('GitHub OAuth exchange failed');
        return res.status(500).json({ error: 'GitHub認証を完了できませんでした' });
    }
});

// 現在のユーザー情報取得
router.get('/me', authenticateToken, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { id: true, username: true, createdAt: true }
        });

        if (!user) {
            return res.status(404).json({ error: 'ユーザーが見つかりません' });
        }

        // 対局統計を取得 (Prisma の groupBy で計算)
        const stats = await prisma.match.groupBy({
            by: ['result'],
            where: { userId: user.id },
            _count: {
                _all: true
            }
        });

        let totalMatches = 0;
        let blackWins = 0;
        let whiteWins = 0;

        for (const stat of stats) {
            totalMatches += stat._count._all;
            if (stat.result.startsWith('B+')) {
                blackWins += stat._count._all;
            } else if (stat.result.startsWith('W+')) {
                whiteWins += stat._count._all;
            }
        }

        res.json({
            ...user,
            stats: {
                total_matches: totalMatches,
                black_wins: blackWins,
                white_wins: whiteWins
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

module.exports = { router, authenticateToken, validateAuthConfig };
