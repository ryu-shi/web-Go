const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');

process.env.JWT_SECRET = 'test-jwt-secret';
process.env.GITHUB_CLIENT_ID = 'test-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-client-secret';
process.env.GITHUB_CALLBACK_URL = 'http://localhost:3000/api/auth/github/callback';

const mockPrisma = {
    match: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        groupBy: jest.fn()
    },
    authExchangeCode: {
        create: jest.fn(),
        deleteMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn()
    },
    gitHubOAuthAttempt: {
        create: jest.fn(),
        deleteMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn()
    },
    user: {
        create: jest.fn(),
        findUnique: jest.fn()
    }
};

jest.mock('../server/db', () => ({ prisma: mockPrisma }));

const { createApp } = require('../server/app');

const app = createApp();

beforeEach(() => {
    jest.resetAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-jwt-secret';
    process.env.GITHUB_CLIENT_ID = 'test-client-id';
    process.env.GITHUB_CLIENT_SECRET = 'test-client-secret';
    process.env.GITHUB_CALLBACK_URL = 'http://localhost:3000/api/auth/github/callback';
    delete process.env.GITHUB_POST_LOGIN_REDIRECT_URL;
});

function tokenFor(user) {
    return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('認証 API', () => {
    test('登録時にパスワードをハッシュ化し、JWTを返す', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(null);
        mockPrisma.user.create.mockResolvedValue({ id: 1, username: 'black' });

        const response = await request(app)
            .post('/api/auth/register')
            .send({ username: 'black', password: 'pass1234' });

        expect(response.status).toBe(201);
        expect(response.body.username).toBe('black');
        expect(jwt.verify(response.body.token, process.env.JWT_SECRET)).toMatchObject({
            id: 1,
            username: 'black'
        });
        expect(mockPrisma.user.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ username: 'black' })
        });
        const { passwordHash } = mockPrisma.user.create.mock.calls[0][0].data;
        await expect(bcrypt.compare('pass1234', passwordHash)).resolves.toBe(true);
    });

    test('正しい資格情報でログインできる', async () => {
        const passwordHash = await bcrypt.hash('pass1234', 4);
        mockPrisma.user.findUnique.mockResolvedValue({
            id: 2,
            username: 'white',
            passwordHash
        });

        const response = await request(app)
            .post('/api/auth/login')
            .send({ username: 'white', password: 'pass1234' });

        expect(response.status).toBe(200);
        expect(response.body.username).toBe('white');
        expect(jwt.verify(response.body.token, process.env.JWT_SECRET)).toMatchObject({
            id: 2,
            username: 'white'
        });
    });

    test('本番環境でJWT_SECRETがなければ登録処理をDB変更前に拒否する', async () => {
        process.env.NODE_ENV = 'production';
        delete process.env.JWT_SECRET;

        const response = await request(app)
            .post('/api/auth/register')
            .send({ username: 'black', password: 'pass1234' });

        expect(response.status).toBe(503);
        expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
        expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });
});

describe('保護された棋譜 API', () => {
    test('不正な JWT は拒否する', async () => {
        const response = await request(app)
            .get('/api/matches')
            .set('Authorization', 'Bearer invalid-token');

        expect(response.status).toBe(403);
        expect(response.body).toEqual({ error: 'トークンが無効です' });
        expect(mockPrisma.match.findMany).not.toHaveBeenCalled();
    });

    test('他ユーザーの棋譜は取得できず、所有者IDを条件に検索する', async () => {
        mockPrisma.match.findFirst.mockResolvedValue(null);
        const token = tokenFor({ id: 7, username: 'owner' });

        const response = await request(app)
            .get('/api/matches/18/sgf')
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: '棋譜が見つかりません' });
        expect(mockPrisma.match.findFirst).toHaveBeenCalledWith({
            where: { id: 18, userId: 7 },
            select: { sgfData: true }
        });
    });
});

describe('GitHub OAuth API', () => {
    const originalFetch = global.fetch;

    beforeEach(() => {
        global.fetch = jest.fn();
        mockPrisma.gitHubOAuthAttempt.deleteMany.mockResolvedValue({ count: 0 });
        mockPrisma.authExchangeCode.deleteMany.mockResolvedValue({ count: 0 });
    });

    afterAll(() => {
        global.fetch = originalFetch;
    });

    async function startOAuth() {
        mockPrisma.gitHubOAuthAttempt.create.mockResolvedValue({ id: 'attempt-1' });
        const response = await request(app).get('/api/auth/github/start');
        const authorizationUrl = new URL(response.headers.location);
        const storedData = mockPrisma.gitHubOAuthAttempt.create.mock.calls.at(-1)[0].data;
        return {
            response,
            authorizationUrl,
            state: authorizationUrl.searchParams.get('state'),
            attempt: {
                id: 'attempt-1',
                ...storedData,
                usedAt: null
            }
        };
    }

    function mockGithubResponses(profile) {
        global.fetch
            .mockResolvedValueOnce({
                ok: true,
                json: jest.fn().mockResolvedValue({ access_token: 'github-access-token' })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: jest.fn().mockResolvedValue(profile)
            });
    }

    test('開始時に state と S256 PKCE challenge を含むGitHub認可URLへリダイレクトする', async () => {
        const { response, authorizationUrl } = await startOAuth();

        expect(response.status).toBe(302);
        expect(authorizationUrl.origin).toBe('https://github.com');
        expect(authorizationUrl.pathname).toBe('/login/oauth/authorize');
        expect(authorizationUrl.searchParams.get('client_id')).toBe('test-client-id');
        expect(authorizationUrl.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]{40,}$/);
        expect(authorizationUrl.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{40,}$/);
        expect(authorizationUrl.searchParams.get('code_challenge_method')).toBe('S256');
        expect(mockPrisma.gitHubOAuthAttempt.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                stateHash: expect.any(String),
                codeVerifierCiphertext: expect.any(String),
                encryptionIv: expect.any(String),
                encryptionTag: expect.any(String),
                expiresAt: expect.any(Date)
            })
        });
        expect(mockPrisma.gitHubOAuthAttempt.deleteMany).toHaveBeenCalledWith({
            where: { expiresAt: { lt: expect.any(Date) } }
        });
        expect(mockPrisma.authExchangeCode.deleteMany).toHaveBeenCalledWith({
            where: { expiresAt: { lt: expect.any(Date) } }
        });
    });

    test('コールバックに code または state がない場合は外部APIを呼ばず拒否する', async () => {
        const response = await request(app).get('/api/auth/github/callback?state=only-state');

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: 'GitHub認証の応答が不正です' });
        expect(mockPrisma.gitHubOAuthAttempt.findUnique).not.toHaveBeenCalled();
    });

    test.each([
        ['期限切れ', { expiresAt: new Date(Date.now() - 1), usedAt: null }],
        ['再利用', { expiresAt: new Date(Date.now() + 60_000), usedAt: new Date() }]
    ])('コールバックの%sstateを拒否する', async (_caseName, stateOverrides) => {
        const { state, attempt } = await startOAuth();
        mockPrisma.gitHubOAuthAttempt.findUnique.mockResolvedValue({ ...attempt, ...stateOverrides });

        const response = await request(app)
            .get('/api/auth/github/callback')
            .query({ code: 'github-code', state });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: 'GitHub認証の状態が無効または期限切れです' });
        expect(mockPrisma.gitHubOAuthAttempt.updateMany).not.toHaveBeenCalled();
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('callbackのstateを別リクエストが先に消費した場合はGitHubへ送信しない', async () => {
        const { state, attempt } = await startOAuth();
        mockPrisma.gitHubOAuthAttempt.findUnique.mockResolvedValue(attempt);
        mockPrisma.gitHubOAuthAttempt.updateMany.mockResolvedValue({ count: 0 });

        const response = await request(app)
            .get('/api/auth/github/callback')
            .query({ code: 'github-code', state });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: 'GitHub認証の状態は既に使用されています' });
        expect(mockPrisma.gitHubOAuthAttempt.updateMany).toHaveBeenCalledWith({
            where: {
                id: attempt.id,
                usedAt: null,
                expiresAt: { gt: expect.any(Date) }
            },
            data: { usedAt: expect.any(Date) }
        });
        expect(global.fetch).not.toHaveBeenCalled();
        expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    test('新規GitHubユーザーのcallbackを完了し、PKCE verifierをGitHubへ送る', async () => {
        const { state, attempt, authorizationUrl } = await startOAuth();
        mockPrisma.gitHubOAuthAttempt.findUnique.mockResolvedValue(attempt);
        mockPrisma.gitHubOAuthAttempt.updateMany.mockResolvedValue({ count: 1 });
        mockGithubResponses({
            id: 12345,
            login: 'New.Player',
            name: 'New Player',
            avatar_url: 'https://avatars.example.test/new-player'
        });
        mockPrisma.user.findUnique.mockResolvedValue(null);
        mockPrisma.user.create.mockResolvedValue({ id: 11, username: 'gh-new-player' });
        mockPrisma.authExchangeCode.create.mockResolvedValue({ id: 'exchange-1' });

        const response = await request(app)
            .get('/api/auth/github/callback')
            .query({ code: 'github-code', state });

        expect(response.status).toBe(302);
        const tokenRequest = global.fetch.mock.calls[0];
        expect(tokenRequest[0]).toBe('https://github.com/login/oauth/access_token');
        const tokenRequestBody = JSON.parse(tokenRequest[1].body);
        expect(tokenRequestBody.code).toBe('github-code');
        expect(tokenRequestBody.code_verifier).toEqual(expect.any(String));
        const verifierChallenge = crypto
            .createHash('sha256')
            .update(tokenRequestBody.code_verifier)
            .digest('base64url');
        expect(verifierChallenge).toBe(authorizationUrl.searchParams.get('code_challenge'));
        expect(global.fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer github-access-token');
        expect(mockPrisma.user.create).toHaveBeenCalledWith({
            data: {
                githubId: '12345',
                githubLogin: 'New.Player',
                githubDisplayName: 'New Player',
                githubAvatarUrl: 'https://avatars.example.test/new-player',
                username: 'gh-new-player'
            }
        });
        expect(mockPrisma.authExchangeCode.create).toHaveBeenCalledWith({
            data: {
                userId: 11,
                codeHash: expect.any(String),
                expiresAt: expect.any(Date)
            }
        });
        const redirectUrl = new URL(response.headers.location);
        expect(redirectUrl.origin).toBe('http://localhost:3000');
        expect(redirectUrl.searchParams.get('github_oauth_code')).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    });

    test('既存GitHubユーザーを再利用し、新規ユーザーを作成しない', async () => {
        const { state, attempt } = await startOAuth();
        mockPrisma.gitHubOAuthAttempt.findUnique.mockResolvedValue(attempt);
        mockPrisma.gitHubOAuthAttempt.updateMany.mockResolvedValue({ count: 1 });
        mockGithubResponses({ id: 77, login: 'existing' });
        mockPrisma.user.findUnique.mockResolvedValue({ id: 12, username: 'existing-user' });
        mockPrisma.authExchangeCode.create.mockResolvedValue({ id: 'exchange-2' });

        const response = await request(app)
            .get('/api/auth/github/callback')
            .query({ code: 'github-code', state });

        expect(response.status).toBe(302);
        expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { githubId: '77' } });
        expect(mockPrisma.user.create).not.toHaveBeenCalled();
        expect(mockPrisma.authExchangeCode.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ userId: 12 })
        });
    });

    test('username衝突時に別候補でGitHubユーザーを作成する', async () => {
        const { state, attempt } = await startOAuth();
        mockPrisma.gitHubOAuthAttempt.findUnique.mockResolvedValue(attempt);
        mockPrisma.gitHubOAuthAttempt.updateMany.mockResolvedValue({ count: 1 });
        mockGithubResponses({ id: 88, login: 'collision' });
        mockPrisma.user.findUnique
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(null);
        mockPrisma.user.create
            .mockRejectedValueOnce({ code: 'P2002' })
            .mockResolvedValueOnce({ id: 13, username: 'gh-collision-2' });
        mockPrisma.authExchangeCode.create.mockResolvedValue({ id: 'exchange-3' });

        const response = await request(app)
            .get('/api/auth/github/callback')
            .query({ code: 'github-code', state });

        expect(response.status).toBe(302);
        expect(mockPrisma.user.create).toHaveBeenNthCalledWith(1, {
            data: expect.objectContaining({ username: 'gh-collision' })
        });
        expect(mockPrisma.user.create).toHaveBeenNthCalledWith(2, {
            data: expect.objectContaining({ username: 'gh-collision-2' })
        });
    });

    test('有効な交換コードを単回消費してJWTを返す', async () => {
        mockPrisma.authExchangeCode.findUnique.mockResolvedValue({
            id: 'exchange-success',
            userId: 14,
            usedAt: null,
            expiresAt: new Date(Date.now() + 60_000)
        });
        mockPrisma.authExchangeCode.updateMany.mockResolvedValue({ count: 1 });
        mockPrisma.user.findUnique.mockResolvedValue({ id: 14, username: 'github-user' });

        const response = await request(app)
            .post('/api/auth/github/exchange')
            .send({ code: 'valid-exchange-code' });

        expect(response.status).toBe(200);
        expect(response.body.username).toBe('github-user');
        expect(jwt.verify(response.body.token, process.env.JWT_SECRET)).toMatchObject({
            id: 14,
            username: 'github-user'
        });
        expect(mockPrisma.authExchangeCode.updateMany).toHaveBeenCalledTimes(1);
    });

    test.each([
        ['期限切れ', { expiresAt: new Date(Date.now() - 1), usedAt: null }],
        ['再利用', { expiresAt: new Date(Date.now() + 60_000), usedAt: new Date() }]
    ])('%s交換コードを拒否する', async (_caseName, recordOverrides) => {
        mockPrisma.authExchangeCode.findUnique.mockResolvedValue({
            id: 'invalid-exchange',
            userId: 15,
            ...recordOverrides
        });

        const response = await request(app)
            .post('/api/auth/github/exchange')
            .send({ code: 'invalid-exchange-code' });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ error: '交換コードが無効または期限切れです' });
        expect(mockPrisma.authExchangeCode.updateMany).not.toHaveBeenCalled();
        expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    test('交換コードがすでに消費された場合はJWTを発行しない', async () => {
        mockPrisma.authExchangeCode.findUnique.mockResolvedValue({
            id: 'exchange-1',
            userId: 9,
            usedAt: null,
            expiresAt: new Date(Date.now() + 60_000)
        });
        mockPrisma.authExchangeCode.updateMany.mockResolvedValue({ count: 0 });

        const response = await request(app)
            .post('/api/auth/github/exchange')
            .send({ code: 'one-time-exchange-code' });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ error: '交換コードは既に使用されています' });
        expect(mockPrisma.authExchangeCode.updateMany).toHaveBeenCalledWith({
            where: expect.objectContaining({ id: 'exchange-1', usedAt: null }),
            data: { usedAt: expect.any(Date) }
        });
        expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    test('本番環境でJWT_SECRETがなければ交換コードを消費しない', async () => {
        process.env.NODE_ENV = 'production';
        delete process.env.JWT_SECRET;

        const response = await request(app)
            .post('/api/auth/github/exchange')
            .send({ code: 'valid-exchange-code' });

        expect(response.status).toBe(503);
        expect(mockPrisma.authExchangeCode.findUnique).not.toHaveBeenCalled();
        expect(mockPrisma.authExchangeCode.updateMany).not.toHaveBeenCalled();
    });
});
