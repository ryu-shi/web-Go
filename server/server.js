const { validateAuthConfig } = require('./auth-config');
validateAuthConfig();

const { createApp } = require('./app');
const PORT = process.env.PORT || 3000;
const app = createApp();

// サーバー起動
const server = app.listen(PORT, () => {
    console.log(`サーバー起動: http://localhost:${PORT}`);
});

module.exports = server;
