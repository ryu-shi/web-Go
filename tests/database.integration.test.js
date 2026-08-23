const crypto = require('crypto');

const runDatabaseTests = process.env.RUN_DB_TESTS === '1';
const describeDatabase = runDatabaseTests ? describe : describe.skip;

describeDatabase('PostgreSQL OAuth schema integration', () => {
    let prisma;
    const suffix = `${Date.now()}-${crypto.randomUUID()}`;
    const usernamePrefix = `db-${suffix}`;

    beforeAll(async () => {
        const { PrismaClient } = require('@prisma/client');
        prisma = new PrismaClient();
        await prisma.$connect();
    });

    afterAll(async () => {
        await prisma.authExchangeCode.deleteMany({
            where: { codeHash: { contains: suffix } }
        });
        await prisma.gitHubOAuthAttempt.deleteMany({
            where: { stateHash: { contains: suffix } }
        });
        await prisma.user.deleteMany({
            where: { username: { startsWith: usernamePrefix } }
        });
        await prisma.$disconnect();
    });

    test('GitHubOAuthAttemptを作成・取得・更新でき、stateHashの一意制約が働く', async () => {
        const stateHash = `state-${suffix}`;
        const attempt = await prisma.gitHubOAuthAttempt.create({
            data: {
                stateHash,
                codeVerifierCiphertext: 'ciphertext',
                encryptionIv: 'iv',
                encryptionTag: 'tag',
                expiresAt: new Date(Date.now() + 60_000)
            }
        });

        await expect(prisma.gitHubOAuthAttempt.findUnique({ where: { stateHash } }))
            .resolves.toMatchObject({ id: attempt.id, usedAt: null });

        const usedAt = new Date();
        await expect(prisma.gitHubOAuthAttempt.update({
            where: { id: attempt.id },
            data: { usedAt }
        })).resolves.toMatchObject({ id: attempt.id, usedAt });

        await expect(prisma.gitHubOAuthAttempt.create({
            data: {
                stateHash,
                codeVerifierCiphertext: 'other-ciphertext',
                encryptionIv: 'other-iv',
                encryptionTag: 'other-tag',
                expiresAt: new Date(Date.now() + 60_000)
            }
        })).rejects.toMatchObject({ code: 'P2002' });
    });

    test('GitHubユーザーとAuthExchangeCodeを作成でき、一意制約とcascade削除が働く', async () => {
        const githubId = `github-${suffix}`;
        const user = await prisma.user.create({
            data: {
                username: `${usernamePrefix}-owner`,
                passwordHash: null,
                githubId,
                githubLogin: 'integration-user'
            }
        });
        const codeHash = `code-${suffix}`;
        const exchangeCode = await prisma.authExchangeCode.create({
            data: {
                userId: user.id,
                codeHash,
                expiresAt: new Date(Date.now() + 60_000)
            }
        });

        await expect(prisma.authExchangeCode.findUnique({ where: { codeHash } }))
            .resolves.toMatchObject({ id: exchangeCode.id, userId: user.id, usedAt: null });

        await expect(prisma.user.create({
            data: {
                username: `${usernamePrefix}-duplicate-github`,
                githubId
            }
        })).rejects.toMatchObject({ code: 'P2002' });

        await expect(prisma.authExchangeCode.create({
            data: {
                userId: user.id,
                codeHash,
                expiresAt: new Date(Date.now() + 60_000)
            }
        })).rejects.toMatchObject({ code: 'P2002' });

        await prisma.user.delete({ where: { id: user.id } });
        await expect(prisma.authExchangeCode.findUnique({ where: { id: exchangeCode.id } }))
            .resolves.toBeNull();
    });

    test('User削除時に所有するMatchもcascade削除される', async () => {
        const user = await prisma.user.create({
            data: {
                username: `${usernamePrefix}-match-owner`,
                passwordHash: 'integration-test-hash'
            }
        });
        const match = await prisma.match.create({
            data: {
                userId: user.id,
                blackPlayer: '黒',
                whitePlayer: '白',
                boardSize: 19,
                result: 'B+R',
                sgfData: '(;GM[1]SZ[19]RE[B+R])'
            }
        });

        await prisma.user.delete({ where: { id: user.id } });

        await expect(prisma.match.findUnique({ where: { id: match.id } }))
            .resolves.toBeNull();
    });
});
