const express = require('express');
const path = require('path');

const { router: authRouter } = require('./auth');
const matchesRouter = require('./matches');

const app = express();
const PORT = process.env.PORT || 3000;

// ミドルウェア
app.use(express.json());

// 静的ファイル配信（プロジェクトルートを配信）
app.use(express.static(path.join(__dirname, '..')));

// APIルーティング
app.use('/api/auth', authRouter);
app.use('/api/matches', matchesRouter);

// サーバー起動
app.listen(PORT, () => {
    console.log(`サーバー起動: http://localhost:${PORT}`);
});
