describe('サーバー起動時の認証設定検証', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalJwtSecret = process.env.JWT_SECRET;

    afterEach(() => {
        jest.resetModules();
        if (originalNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = originalNodeEnv;
        }
        if (originalJwtSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = originalJwtSecret;
        }
    });

    test('本番環境でJWT_SECRETがなければlisten前に起動を中止する', () => {
        jest.resetModules();
        process.env.NODE_ENV = 'production';
        delete process.env.JWT_SECRET;

        expect(() => require('../server/server')).toThrow('JWT_SECRET is required in production');
    });
});
