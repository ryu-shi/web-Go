const express = require('express');
const { prisma } = require('./db');
const { authenticateToken } = require('./auth');

const router = express.Router();

// 対局結果・棋譜を保存
router.post('/', authenticateToken, async (req, res) => {
    const { black_player, white_player, board_size, result, sgf_data } = req.body;

    if (!board_size || !result || !sgf_data) {
        return res.status(400).json({ error: '必須項目が不足しています' });
    }

    try {
        const match = await prisma.match.create({
            data: {
                userId: req.user.id,
                blackPlayer: black_player || '不明',
                whitePlayer: white_player || '不明',
                boardSize: board_size,
                result: result,
                sgfData: sgf_data
            }
        });

        res.status(201).json({ id: match.id, message: '棋譜を保存しました' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

// 対局履歴一覧を取得
router.get('/', authenticateToken, async (req, res) => {
    try {
        const matches = await prisma.match.findMany({
            where: { userId: req.user.id },
            select: {
                id: true,
                blackPlayer: true,
                whitePlayer: true,
                boardSize: true,
                result: true,
                playedAt: true
            },
            orderBy: { playedAt: 'desc' }
        });

        // スネークケースでレスポンスを返す（フロントエンドの既存コードと互換性を保つため）
        const formattedMatches = matches.map(m => ({
            id: m.id,
            black_player: m.blackPlayer,
            white_player: m.whitePlayer,
            board_size: m.boardSize,
            result: m.result,
            played_at: m.playedAt
        }));

        res.json(formattedMatches);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

// 特定の棋譜のSGFデータを取得
router.get('/:id/sgf', authenticateToken, async (req, res) => {
    try {
        const match = await prisma.match.findFirst({
            where: {
                id: parseInt(req.params.id),
                userId: req.user.id
            },
            select: { sgfData: true }
        });

        if (!match) {
            return res.status(404).json({ error: '棋譜が見つかりません' });
        }

        // フロント側の期待に合わせて `sgf_data` として返す
        res.json({ sgf_data: match.sgfData });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'サーバーエラーが発生しました' });
    }
});

module.exports = router;
