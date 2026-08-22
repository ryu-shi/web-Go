const express = require('express');
const path = require('path');

const { router: authRouter } = require('./auth');
const matchesRouter = require('./matches');

function createApp() {
    const app = express();

    app.use(express.json());

    // プロジェクトルートの静的ファイルを配信する
    app.use(express.static(path.join(__dirname, '..')));

    app.use('/api/auth', authRouter);
    app.use('/api/matches', matchesRouter);

    return app;
}

module.exports = { createApp };
