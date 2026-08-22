import { currentPlayer, blackCaptures, whiteCaptures } from './game.js';
// --- DOM要素の取得 ---
export const pages = {
    top: document.getElementById('top-page'),
    game: document.getElementById('game-page'),
    study: document.getElementById('study-page'),
    history: document.getElementById('history-page'),
};
export const gameSetupModal = document.getElementById('game-setup-modal');
export const scoringPanel = document.getElementById('scoring-panel');
export const scoreResult = document.getElementById('score-result');
export const mattaCheckbox = document.getElementById('matta-checkbox');
export const undoBtn = document.getElementById('undo-btn');
export const redoBtn = document.getElementById('redo-btn');
export const resignBtn = document.getElementById('resign-btn');
export const passBtn = document.getElementById('pass-btn');
export const reviewPanel = document.getElementById('review-panel');
export const kifuSlider = document.getElementById('kifu-slider');
export const boardSizeSelect = document.getElementById('board-size-select');
export const newGameBtn = document.getElementById('new-game-btn');
export const studyBtn = document.getElementById('study-btn');
export const backToTopBtn = document.getElementById('back-to-top-btn');
export const studyBackBtn = document.getElementById('study-back-btn');
export const startGameBtn = document.getElementById('start-game-btn');
export const saveSgfBtn = document.getElementById('save-sgf-btn');
export const loadSgfBtn = document.getElementById('load-sgf-btn');
export const sgfFileInput = document.getElementById('sgf-file-input');
export const playAgainBtn = document.getElementById('play-again-btn');
export const calculateScoreBtn = document.getElementById('calculate-score-btn');
export const capturesDisplay = document.getElementById('captures-display');
export const canvas = document.getElementById('go-board');

// 認証関連
export const userBar = document.getElementById('user-bar');
export const userBarName = document.getElementById('user-bar-name');
export const logoutBtn = document.getElementById('logout-btn');
export const authSection = document.getElementById('auth-section');
export const authTitle = document.getElementById('auth-title');
export const authUsername = document.getElementById('auth-username');
export const authPassword = document.getElementById('auth-password');
export const authError = document.getElementById('auth-error');
export const authSubmitBtn = document.getElementById('auth-submit-btn');
export const githubLoginBtn = document.getElementById('github-login-btn');
export const authToggleLink = document.getElementById('auth-toggle-link');
export const authToggleText = document.getElementById('auth-toggle-text');

// 履歴関連
export const historyBtn = document.getElementById('history-btn');
export const historyBackBtn = document.getElementById('history-back-btn');
export const historyList = document.getElementById('history-list');
export const historyStats = document.getElementById('history-stats');

// サーバー保存ボタン
export const saveServerBtn = document.getElementById('save-server-btn');

// 対局設定キャンセルボタン
export const setupCancelBtn = document.getElementById('setup-cancel-btn');

// プレイヤー情報とGame log
export const playerBlackName = document.getElementById('player-black-name');
export const playerWhiteName = document.getElementById('player-white-name');
export const gameLog = document.getElementById('game-log');

const scoreDisplay = document.getElementById('score-display');
const notificationArea = document.getElementById('notification-area');
const blackCapturesDisplay = document.getElementById('black-captures');
const whiteCapturesDisplay = document.getElementById('white-captures');


export function showPage(pageName) {
    Object.values(pages).forEach(page => page.classList.add('hidden'));
    pages[pageName].classList.remove('hidden');
}

export function updateGameInfo() {
    if (blackCapturesDisplay) {
        // アゲハマ更新
        blackCapturesDisplay.textContent = blackCaptures;
        whiteCapturesDisplay.textContent = whiteCaptures;
    }
}

/** 結果を表示する */
export function displayScore(result) {
    // 最後の一文字が"R"=投了
    if (typeof result === "string" && result[result.length - 1] === "R") {
        scoreDisplay.innerHTML = `${result[0] ==="W"? "白" : "黒"} 中押し勝ち`
    } else{
        // ここでは特別な表示はせず、従来通りスコアだけ出すと仮定
        scoreDisplay.innerHTML = `
            黒地: ${result.blackTerritory}目<br>
            白地: ${result.whiteTerritory}目<br>
            アゲハマ: 黒 ${result.blackCaptures}個 / 白 ${result.whiteCaptures}個<br>
            コミ: ${result.komi}目<br>
            <hr>
            <b>黒: ${result.blackScore}目</b><br>
            <b>白: ${result.whiteScore}目</b><br>
            <hr>
            <b>${result.blackScore > result.whiteScore ? `黒の${result.blackScore - result.whiteScore}目勝ち` : `白の${result.whiteScore - result.blackScore}目勝ち`}</b>
        `;
    }
    scoringPanel.classList.add('hidden');
    scoreResult.classList.remove('hidden');
    saveSgfBtn.classList.remove("hidden");
}
/** 待った設定に応じてボタンの有効/無効を切り替える */
export function setMattaButtonsEnabled(enabled) {
    undoBtn.disabled = !enabled;
    redoBtn.disabled = !enabled;
}

/** 通知エリアにメッセージを表示する (数秒後に消える) */
export function showNotification(message) {
    notificationArea.textContent = message;
    setTimeout(() => {
        notificationArea.textContent = '';
    }, 3000); // 3秒後にメッセージを消す
}

/** 棋譜スライダーの最大値と現在値を更新する */
export function updateKifuSlider(max, value) {
    kifuSlider.max = max;
    kifuSlider.value = value;
}
