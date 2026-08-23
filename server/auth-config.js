const DEVELOPMENT_JWT_SECRET = 'go-game-secret-key-2024';

function getJwtSecret() {
    if (process.env.JWT_SECRET) {
        return process.env.JWT_SECRET;
    }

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

module.exports = { getJwtSecret, validateAuthConfig };
