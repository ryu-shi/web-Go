const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('./db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'go-game-secret-key-2024'; // 本番環境では環境変数を使用

// JWT検証ミドルウェア
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // "Bearer <token>"

    if (!token) {
        return res.status(401).json({ error: '認証が必要です' });
    }

    try {
        const user = jwt.verify(token, JWT_SECRET);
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

    try {
        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) {
            return res.status(409).json({ error: 'そのユーザー名は既に使われています' });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { username, passwordHash }
        });

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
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

    try {
        const user = await prisma.user.findUnique({ where: { username } });
        if (!user) {
            return res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません' });
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
            return res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません' });
        }

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, username: user.username });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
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

module.exports = { router, authenticateToken };
