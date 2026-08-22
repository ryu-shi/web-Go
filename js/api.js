// --- API通信モジュール ---
const API_BASE = '/api';

/** localStorageからトークンを取得 */
export function getToken() {
    return localStorage.getItem('go_token');
}

/** トークンを保存 */
export function setToken(token) {
    localStorage.setItem('go_token', token);
}

/** ユーザー名を保存 */
export function setUsername(username) {
    localStorage.setItem('go_username', username);
}

/** ユーザー名を取得 */
export function getUsername() {
    return localStorage.getItem('go_username');
}

/** ログアウト */
export function logout() {
    localStorage.removeItem('go_token');
    localStorage.removeItem('go_username');
}

/** ログイン中かどうか */
export function isLoggedIn() {
    return !!getToken();
}

/** 認証付きfetchラッパー */
async function authFetch(url, options = {}) {
    const token = getToken();
    if (token) {
        options.headers = {
            ...options.headers,
            'Authorization': `Bearer ${token}`,
        };
    }
    return fetch(url, options);
}

/** ユーザー登録 */
export async function register(username, password) {
    const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setToken(data.token);
    setUsername(data.username);
    return data;
}

/** ログイン */
export async function login(username, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setToken(data.token);
    setUsername(data.username);
    return data;
}

/** GitHub OAuth の認可開始画面へ遷移する */
export function startGithubLogin() {
    window.location.assign(`${API_BASE}/auth/github/start`);
}

/** GitHub OAuth の短命コードをアプリ用JWTへ交換する */
export async function exchangeGithubCode(code) {
    if (!code) throw new Error('GitHub認証コードが見つかりません。');

    const res = await fetch(`${API_BASE}/auth/github/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'GitHubログインに失敗しました。');
    if (!data.token || !data.username) throw new Error('GitHubログインの応答が不正です。');

    setToken(data.token);
    setUsername(data.username);
    return data;
}

/** ユーザー情報取得 */
export async function getMe() {
    const res = await authFetch(`${API_BASE}/auth/me`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
}

/** 対局結果・棋譜を保存 */
export async function saveMatch(blackPlayer, whitePlayer, boardSize, result, sgfData) {
    const res = await authFetch(`${API_BASE}/matches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            black_player: blackPlayer,
            white_player: whitePlayer,
            board_size: boardSize,
            result: result,
            sgf_data: sgfData,
        }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
}

/** 対局履歴一覧を取得 */
export async function getMatches() {
    const res = await authFetch(`${API_BASE}/matches`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
}

/** 特定の棋譜のSGFデータを取得 */
export async function getMatchSgf(matchId) {
    const res = await authFetch(`${API_BASE}/matches/${matchId}/sgf`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data.sgf_data;
}
