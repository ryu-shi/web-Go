import { currentPlayer, blackCaptures, whiteCaptures } from './game.js';
// --- DOM要素の取得 ---
export const pages = {
    top: document.getElementById('top-page'),
    game: document.getElementById('game-page'),
    study: document.getElementById('study-page'),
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
export const boardSizeSelect = document.getElementById('board-size-select'); // ★ 追加
export const newGameBtn = document.getElementById('new-game-btn'); // ★ 追加
export const studyBtn = document.getElementById('study-btn'); // ★ 追加
export const backToTopBtn = document.getElementById('back-to-top-btn'); // ★ 追加
export const studyBackBtn = document.getElementById('study-back-btn'); // ★ 追加
export const startGameBtn = document.getElementById('start-game-btn'); // ★ 追加
export const saveSgfBtn = document.getElementById('save-sgf-btn'); // ★ 追加
export const loadSgfBtn = document.getElementById('load-sgf-btn'); // ★ 追加
export const sgfFileInput = document.getElementById('sgf-file-input'); // ★ 追加
export const playAgainBtn = document.getElementById('play-again-btn'); // ★ 追加
export const calculateScoreBtn = document.getElementById('calculate-score-btn'); // ★ 追加
export const capturesDisplay = document.getElementById('captures-display');
export const canvas = document.getElementById('go-board');


const scoreDisplay = document.getElementById('score-display');
const notificationArea = document.getElementById('notification-area');
const currentPlayerDisplay = document.getElementById('current-player-display');
const blackCapturesDisplay = document.getElementById('black-captures'); // ★ 追加
const whiteCapturesDisplay = document.getElementById('white-captures'); // ★ 追加


export function showPage(pageName) {
    Object.values(pages).forEach(page => page.classList.add('hidden'));
    pages[pageName].classList.remove('hidden');
}

export function updateGameInfo() {
    if (currentPlayerDisplay) {
        currentPlayerDisplay.textContent = currentPlayer === 1 ? '黒' : '白';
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
export function setMattaButtonsEnabled(enabled) { // ★ 追加
    undoBtn.disabled = !enabled;
    redoBtn.disabled = !enabled;
}

/** 通知エリアにメッセージを表示する (数秒後に消える) */
export function showNotification(message) { // ★ 追加
    notificationArea.textContent = message;
    setTimeout(() => {
        notificationArea.textContent = '';
    }, 3000); // 3秒後にメッセージを消す
}

/** 棋譜スライダーの最大値と現在値を更新する */
export function updateKifuSlider(max, value) { // ★ 追加
    kifuSlider.max = max;
    kifuSlider.value = value;
}