import * as Game from './game.js';
import * as Board from './board.js';
import * as UI from './ui.js';
import * as API from './api.js';
import { soundManager } from './audio.js';
let isScoringMode = false;
let lastGameSettings = {};
let lastGhostPosition = null; // 直前のゴーストの位置を記憶
let result = null

// === 認証UI ===
let isRegisterMode = false;
let githubExchangeInProgress = false;
const GITHUB_OAUTH_PENDING_CODE_KEY = 'go_github_oauth_pending_code';
const GITHUB_OAUTH_EXCHANGE_ATTEMPTS_KEY = 'go_github_oauth_exchange_attempts';

/** 認証状態に応じてUIを更新する */
function updateAuthUI() {
    if (API.isLoggedIn()) {
        UI.authSection.classList.add('hidden');
        UI.userBar.classList.remove('hidden');
        UI.userBarName.textContent = API.getUsername();
        UI.historyBtn.classList.remove('hidden');
    } else {
        UI.authSection.classList.remove('hidden');
        UI.userBar.classList.add('hidden');
        UI.historyBtn.classList.add('hidden');
    }
}

// ログイン/登録の切り替え
UI.authToggleLink.addEventListener('click', (e) => {
    e.preventDefault();
    isRegisterMode = !isRegisterMode;
    UI.authTitle.textContent = isRegisterMode ? '新規登録' : 'ログイン';
    UI.authSubmitBtn.textContent = isRegisterMode ? '登録' : 'ログイン';
    UI.authToggleText.textContent = isRegisterMode ? 'アカウントをお持ちの場合は' : 'アカウントがない場合は';
    UI.authToggleLink.textContent = isRegisterMode ? 'ログイン' : '新規登録';
    UI.authError.textContent = '';
});

// ログイン/登録の送信
UI.authSubmitBtn.addEventListener('click', async () => {
    const username = UI.authUsername.value.trim();
    const password = UI.authPassword.value;
    UI.authError.textContent = '';

    try {
        if (isRegisterMode) {
            await API.register(username, password);
        } else {
            await API.login(username, password);
        }
        UI.authUsername.value = '';
        UI.authPassword.value = '';
        updateAuthUI();
    } catch (err) {
        UI.authError.textContent = err.message;
    }
});

// Enterキーでもログイン/登録できるようにする
UI.authPassword.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') UI.authSubmitBtn.click();
});

// GitHub OAuthの認可画面へ移動する
UI.githubLoginBtn.addEventListener('click', () => {
    UI.authError.textContent = '';
    API.startGithubLogin();
});

/** callback URLの短命コードをJWTに交換する。同一タブでは失敗後に一度だけ再試行できる。 */
async function processGithubOAuthCallback() {
    const callbackUrl = new URL(window.location.href);
    const callbackCode = callbackUrl.searchParams.get('github_oauth_code');
    const storedCode = sessionStorage.getItem(GITHUB_OAUTH_PENDING_CODE_KEY);

    // 新しい認可結果だけが、前回の失敗回数をリセットできる。
    if (callbackCode && callbackCode !== storedCode) {
        sessionStorage.setItem(GITHUB_OAUTH_PENDING_CODE_KEY, callbackCode);
        sessionStorage.removeItem(GITHUB_OAUTH_EXCHANGE_ATTEMPTS_KEY);
    }

    const code = callbackCode || storedCode;
    if (!code || githubExchangeInProgress) return;

    const attempts = Number(sessionStorage.getItem(GITHUB_OAUTH_EXCHANGE_ATTEMPTS_KEY) || '0');
    if (attempts >= 2) {
        UI.authError.textContent = 'GitHubログインに2回失敗しました。GitHubでログインを最初からやり直してください。';
        return;
    }

    githubExchangeInProgress = true;
    sessionStorage.setItem(GITHUB_OAUTH_EXCHANGE_ATTEMPTS_KEY, String(attempts + 1));

    UI.authError.textContent = 'GitHubログインを完了しています…';
    UI.githubLoginBtn.disabled = true;
    try {
        await API.exchangeGithubCode(code);
        // JWT交換が成功した時だけ、認可コードをURLと同一タブの一時領域から消す。
        callbackUrl.searchParams.delete('github_oauth_code');
        window.history.replaceState({}, document.title, `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`);
        sessionStorage.removeItem(GITHUB_OAUTH_PENDING_CODE_KEY);
        sessionStorage.removeItem(GITHUB_OAUTH_EXCHANGE_ATTEMPTS_KEY);
        UI.authError.textContent = '';
        updateAuthUI();
    } catch (err) {
        const message = err.message || 'GitHubログインに失敗しました。';
        UI.authError.textContent = attempts === 0
            ? `${message} ページを再読み込みすると、このタブで1回だけ再試行できます。`
            : `${message} GitHubでログインを最初からやり直してください。`;
    } finally {
        UI.githubLoginBtn.disabled = false;
        githubExchangeInProgress = false;
    }
}

// ログアウト
UI.logoutBtn.addEventListener('click', () => {
    API.logout();
    updateAuthUI();
});

// === 対戦履歴 ===
UI.historyBtn.addEventListener('click', async () => {
    UI.showPage('history');
    await loadHistory();
});
UI.historyBackBtn.addEventListener('click', () => UI.showPage('top'));

/** 対戦履歴を読み込んで表示する */
async function loadHistory() {
    UI.historyList.innerHTML = '<p>読み込み中...</p>';
    UI.historyStats.innerHTML = '';

    try {
        const [matches, me] = await Promise.all([API.getMatches(), API.getMe()]);

        // 統計情報
        if (me.stats) {
            UI.historyStats.innerHTML = `
                総対局数: <b>${me.stats.total_matches}</b>
            `;
        }

        if (matches.length === 0) {
            UI.historyList.innerHTML = '<p>対局履歴がありません。</p>';
            return;
        }

        let html = `<table>
            <tr><th>日時</th><th>黒</th><th>白</th><th>盤</th><th>結果</th><th>棋譜</th></tr>`;
        for (const m of matches) {
            const date = new Date(m.played_at).toLocaleString('ja-JP', {
                month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            html += `<tr>
                <td>${date}</td>
                <td>${m.black_player || '不明'}</td>
                <td>${m.white_player || '不明'}</td>
                <td>${m.board_size}路</td>
                <td>${formatResult(m.result)}</td>
                <td><button class="btn-load-sgf" data-id="${m.id}">再生</button></td>
            </tr>`;
        }
        html += '</table>';
        UI.historyList.innerHTML = html;

        // 棋譜再生ボタンのイベント
        UI.historyList.querySelectorAll('.btn-load-sgf').forEach(btn => {
            btn.addEventListener('click', async () => {
                try {
                    const sgf = await API.getMatchSgf(btn.dataset.id);
                    Game.parseSgf(sgf);
                    UI.showPage('game');
                    Board.drawBoard();
                    UI.updateGameInfo();

                    // 感想戦モードとして表示
                    isScoringMode = false;
                    UI.passBtn.classList.add("hidden");
                    UI.resignBtn.classList.add("hidden");
                    UI.setMattaButtonsEnabled(true);
                    UI.reviewPanel.classList.remove('hidden');
                    UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
                } catch (err) {
                    alert('棋譜の読み込みに失敗しました: ' + err.message);
                }
            });
        });
    } catch (err) {
        UI.historyList.innerHTML = '<p>履歴の取得に失敗しました。</p>';
    }
}


// --- イベントリスナーの設定 ---
UI.newGameBtn.addEventListener('click', () => UI.gameSetupModal.classList.remove('hidden'));
UI.studyBtn.addEventListener('click', () => UI.showPage('study'));
UI.backToTopBtn.addEventListener('click', () => UI.showPage('top'));
UI.studyBackBtn.addEventListener('click', () => UI.showPage('top'));
UI.setupCancelBtn.addEventListener('click', () => UI.gameSetupModal.classList.add('hidden'));


//開始ボタン
UI.startGameBtn.addEventListener('click', () => {
    const size = parseInt(UI.boardSizeSelect.value);
    const matta = UI.mattaCheckbox.checked;
    const mode = document.querySelector('input[name="game-mode"]:checked').value;
    lastGameSettings = { size, matta, mode };
    startGame(size, matta, mode);
});

//もう一度対戦ボタン
UI.playAgainBtn.addEventListener('click', () => {
    startGame(lastGameSettings.size, lastGameSettings.matta, lastGameSettings.mode);
});

/** ゲームを開始する共通関数 */
function startGame(size, matta, mode) {
    isScoringMode = false;
    // 感想戦パネル、整地パネル、不要なボタンを隠す
    UI.gameSetupModal.classList.add('hidden');//対局設定
    UI.scoringPanel.classList.add('hidden');//判定計算
    UI.scoreResult.classList.add('hidden');//判定結果
    UI.reviewPanel.classList.add('hidden');//感想戦
    UI.saveSgfBtn.classList.add("hidden")//棋譜保存
    UI.saveServerBtn.classList.add("hidden")//サーバー保存
    UI.saveServerBtn.disabled = false; // 前局の「保存済み」状態をリセット
    UI.saveServerBtn.textContent = 'サーバーに保存';

    // パス、投了ボタン表示
    UI.passBtn.classList.remove("hidden")
    UI.resignBtn.classList.remove("hidden")


    Game.initializeGameState(size, matta, mode);
    UI.setMattaButtonsEnabled(matta); // 待ったボタンの状態を設定

    // プレイヤーの色を記録（CPUが先手＝CPUが黒）
    lastGameSettings.playerIsBlack = !Game.cpuTurn;

    // プレイヤー名の表示更新
    const username = API.getUsername() || 'ゲスト';
    if (mode === 'pvc') {
        UI.playerBlackName.textContent = lastGameSettings.playerIsBlack ? username : 'CPU';
        UI.playerWhiteName.textContent = lastGameSettings.playerIsBlack ? 'CPU' : username;
    } else {
        UI.playerBlackName.textContent = 'プレイヤー1';
        UI.playerWhiteName.textContent = 'プレイヤー2';
    }

    UI.updateGameInfo();
    renderGameLog(); // 追加
    Board.drawBoard();

    UI.showPage('game');
    soundManager.playGameStartSound(); // 開始音
    if (Game.cpuTurn) handleCpuTurn();
}

function isOffBoard(gridX, gridY) {
    return (gridX < 0 || gridX >= Game.boardSize || gridY < 0 || gridY >= Game.boardSize)
}

// --- 対局中のクリック処理 ---
UI.canvas.addEventListener('click', (event) => {
    if (Game.cpuTurn) return;

    const [gridX, gridY] = clientToGrid(event.clientX, event.clientY) //座標変換

    //画面外クリックは無効
    if (isOffBoard(gridX, gridY)) {
        return;
    }

    // 感想戦モード（対局終了後）は着手を無効化
    if (!UI.reviewPanel.classList.contains('hidden')) {
        return;
    }

    // 整地モードの場合、死石の選択処理
    if (isScoringMode) {
        Game.toggleDeadGroup(gridX, gridY);
        Board.drawBoard();
        return;
    }
    //着手禁止点
    if (Game.boardState[gridY][gridX] !== 0 ||
        Game.isSuicideMove(gridX, gridY, Game.currentPlayer)) {
        return;
    }

    if (Game.makeMove(gridX, gridY) === false) {
        // コウなどで着手禁止の場合
        UI.showNotification("その場所には打てません（コウ）");
        return;
    }

    soundManager.playStoneSound(); // 着手音

    UI.updateGameInfo();
    Board.drawBoard();
    UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
    renderGameLog(); // 追加
    if (Game.cpuTurn) handleCpuTurn();



});
/** マウスカーソルが盤上を移動した時の処理 */
UI.canvas.addEventListener('mousemove', (event) => {
    // 対局中・感想戦中のみ有効
    if (UI.pages.game.classList.contains('hidden') || isScoringMode) return;

    const [gridX, gridY] = clientToGrid(event.clientX, event.clientY)
    // 同じ位置なら再描画しない
    if (lastGhostPosition && lastGhostPosition.x === gridX && lastGhostPosition.y === gridY) return;



    // 盤面を再描画して、前のゴーストを消す
    Board.drawBoard();

    // 盤面の範囲内で、かつ石が置かれていない場所ならゴーストを描画

    if (gridX >= 0 && gridX < Game.boardSize && gridY >= 0 && gridY < Game.boardSize && Game.boardState[gridY][gridX] === 0) {
        Board.drawGhostStone(gridX, gridY, Game.currentPlayer);
        lastGhostPosition = { x: gridX, y: gridY };
    } else {
        lastGhostPosition = null;
    }
});

/** マウスカーソルが盤外に出た時の処理 */
UI.canvas.addEventListener('mouseout', () => {
    // ゴーストが残っていれば盤面を再描画して消す
    if (lastGhostPosition) {
        Board.drawBoard();
        lastGhostPosition = null;
    }
});


// --- 対局情報 ---
//  投了ボタン
UI.resignBtn.addEventListener('click', () => {
    alert(`${Game.currentPlayer === 1 ? '黒' : '白'}が投了したため、終局しました。感想戦モードに移行します。`);
    result = Game.currentPlayer === 1 ? 'W+R' : 'B+R';
    enterReviewMode();
});
// パスボタン
UI.passBtn.addEventListener('click', () => {
    const isGameOver = Game.passTurn();
    UI.updateGameInfo();
    soundManager.playPassSound(); // パス音
    UI.showNotification(`${Game.currentPlayer === 1 ? '白' : '黒'}がパスしました。`);
    if (isGameOver) {
        alert("両者がパスしたため、終局しました。整地モードに移行します。");
        isScoringMode = true;
        UI.passBtn.classList.add("hidden")
        UI.resignBtn.classList.add("hidden")
        UI.scoringPanel.classList.remove('hidden'); // 整地パネルを表示
        UI.setMattaButtonsEnabled(false)
    } else {
        UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
    }
    renderGameLog(); // 追加

});

// 結果判定
UI.calculateScoreBtn.addEventListener('click', () => {
    result = Game.calculateScore();
    enterReviewMode() //感想戦モードへ
});

/** ゲームを終了させる共通関数 */
function enterReviewMode() {
    isScoringMode = false; // 整地モードoff

    UI.displayScore(result); // 結果表示

    // 操作ボタンを無効化
    UI.passBtn.classList.add("hidden")
    UI.resignBtn.classList.add("hidden")
    UI.setMattaButtonsEnabled(true);// 「一手戻る/進む」を有効化


    UI.reviewPanel.classList.remove('hidden');// 感想戦パネルを表示
    UI.saveSgfBtn.classList.remove("hidden")//棋譜保存ボタンを表示

    // ログイン中ならサーバー保存ボタンも表示
    if (API.isLoggedIn()) {
        UI.saveServerBtn.classList.remove("hidden");
    }

    // スライダーの最大値を棋譜の総手数に設定し、現在の手番に合わせる
    UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
}

// 一手戻る・進むボタン (スライダーと連動)
UI.undoBtn.addEventListener('click', () => {
    if (Game.undo()) {
        UI.updateGameInfo();
        Board.drawBoard();
        UI.kifuSlider.value = Game.currentMoveIndex + 1;
        renderGameLog(); // 追加
    }
});
UI.redoBtn.addEventListener('click', () => {
    if (Game.redo()) {
        UI.updateGameInfo();
        Board.drawBoard();
        UI.kifuSlider.value = Game.currentMoveIndex + 1;
        renderGameLog(); // 追加
    }
});

// 棋譜スライダー
UI.kifuSlider.addEventListener('input', (event) => {
    const targetMove = parseInt(event.target.value) - 1;

    //  game.jsの関数を呼び出すように修正
    if (Game.goToMove(targetMove)) {
        UI.updateGameInfo();
        Board.drawBoard();
        renderGameLog(); // 追加
    }
});


// SGF保存ボタン（ローカルダウンロード）
UI.saveSgfBtn.addEventListener('click', () => {
    const sgfData = generateSgfFromResult();
    const blob = new Blob([sgfData], { type: 'application/x-go-sgf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `game_${new Date().toISOString().slice(0, 10)}.sgf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

// サーバーに棋譜を保存するボタン
UI.saveServerBtn.addEventListener('click', async () => {
    if (!API.isLoggedIn()) {
        alert('ログインが必要です。');
        return;
    }

    const sgfData = generateSgfFromResult();
    const resultStr = getResultString();
    const username = API.getUsername() || 'ゲスト';

    let blackPlayer, whitePlayer;
    if (lastGameSettings.mode === 'pvc') {
        blackPlayer = lastGameSettings.playerIsBlack ? username : 'CPU';
        whitePlayer = lastGameSettings.playerIsBlack ? 'CPU' : username;
    } else {
        blackPlayer = 'プレイヤー1';
        whitePlayer = 'プレイヤー2';
    }

    try {
        await API.saveMatch(blackPlayer, whitePlayer, Game.boardSize, resultStr, sgfData);
        UI.showNotification('サーバーに保存しました');
        UI.saveServerBtn.disabled = true;
        UI.saveServerBtn.textContent = '保存済み';
    } catch (err) {
        alert('保存に失敗しました: ' + err.message);
    }
});

/** 結果文字列を生成するヘルパー */
function getResultString() {
    if (typeof result === "string") {
        return result;
    }
    const score = Math.abs(result.blackScore - result.whiteScore);
    return result.blackScore > result.whiteScore ? `B+${score}` : `W+${score}`;
}

/** 結果文字列を日本語に変換する（履歴表示用） */
function formatResult(resultStr) {
    if (!resultStr) return '不明';
    // 投了: "B+R" or "W+R"
    if (resultStr === 'B+R') return '黒 中押し勝ち';
    if (resultStr === 'W+R') return '白 中押し勝ち';
    // 目数: "B+10.5" or "W+3"
    const match = resultStr.match(/^([BW])\+(.+)$/);
    if (match) {
        const color = match[1] === 'B' ? '黒' : '白';
        return `${color}の${match[2]}目勝ち`;
    }
    return resultStr;
}

/** SGFデータを生成するヘルパー */
function generateSgfFromResult() {
    const winner = getResultString();
    return Game.generateSgf(winner);
}

// SGF読み込みボタン
UI.loadSgfBtn.addEventListener('click', () => {
    UI.sgfFileInput.click(); //隠れたファイル選択ダイアログを開く
});

// ファイルが選択された時の処理
UI.sgfFileInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            Game.parseSgf(e.target.result);
            UI.showPage('game'); //ゲーム画面に遷移
            Board.drawBoard(); //盤面を更新
            UI.updateGameInfo();

            // 感想戦モードとして表示
            isScoringMode = false;
            UI.passBtn.classList.add("hidden");
            UI.resignBtn.classList.add("hidden");
            UI.setMattaButtonsEnabled(true);
            UI.reviewPanel.classList.remove('hidden');
            UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
            renderGameLog(); // 追加
        } catch (error) {
            alert('棋譜ファイルの解析に失敗しました。');
            console.error(error);
        }
    };
    reader.readAsText(file);
    event.target.value = ''; //同じファイルを連続で読み込めるように
});

// マウスカーソルの座標を盤面の座標に変換
function clientToGrid(clientX, clientY) {
    const rect = UI.canvas.getBoundingClientRect();
    // CSSで盤面を縮小表示しても、内部canvas座標に換算して着手位置を保つ。
    const x = (clientX - rect.left) * (UI.canvas.width / rect.width);
    const y = (clientY - rect.top) * (UI.canvas.height / rect.height);
    const gridX = Math.round((x - Board.PADDING) / Board.CELL_SIZE);
    const gridY = Math.round((y - Board.PADDING) / Board.CELL_SIZE);
    return [gridX, gridY];


}
//cpuの導いた手を受け取り、着手
function handleCpuTurn() {
    if (!Game.cpuTurn) return;

    // 0.5秒後にCPUが着手（人間が視認できるようにするため）
    setTimeout(() => {
        const move = Game.findCpuMove();
        //  ここからが修正点
        if (move.resign) {
            // CPUが投了する場合
            UI.resignBtn.click()

        } else if (move.pass) {
            UI.passBtn.click()

        } else {
            // CPUが着手する場合
            Game.makeMove(move.x, move.y);
            soundManager.playStoneSound(); // CPU着手音
            UI.updateGameInfo();
            Board.drawBoard();
            UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
            renderGameLog(); // 追加
        }
    }, 500);
}

// 初期化
updateAuthUI();
UI.showPage('top');
processGithubOAuthCallback();

/** 座標(x,y)を囲碁風の表記に変換 (例: K10) */
function gridToCoord(x, y) {
    const chars = 'ABCDEFGHJKLMNOPQRST'.split('');
    const col = chars[x];
    const row = y + 1;
    return `${col}${row}`;
}

/** Game Logを再描画し、プレイヤーハイライトを更新する */
function renderGameLog() {
    if (!UI.gameLog) return;
    UI.gameLog.innerHTML = '';
    Game.kifu.forEach((move, index) => {
        if (index > Game.currentMoveIndex) return; // 現在の手数以降は表示しない
        
        const colorStr = move.color === 1 ? '黒' : '白';
        const coordStr = move.pass ? 'パス' : gridToCoord(move.x, move.y);
        
        const logItem = document.createElement('div');
        logItem.className = 'game-log-item';
        logItem.innerHTML = `<span class="log-move-num">#${index + 1}</span> <span class="log-player">${colorStr}</span> <span class="log-coord">${coordStr}</span>`;
        UI.gameLog.appendChild(logItem);
    });
    UI.gameLog.scrollTop = UI.gameLog.scrollHeight;

    // 現在の手番プレイヤーをハイライト
    const playerBlackBox = document.getElementById('player-black-box');
    const playerWhiteBox = document.getElementById('player-white-box');
    if (playerBlackBox && playerWhiteBox) {
        if (Game.currentPlayer === 1) { // 黒番
            playerBlackBox.style.border = '2px solid #dcb35c';
            playerWhiteBox.style.border = '2px solid transparent';
        } else { // 白番
            playerWhiteBox.style.border = '2px solid #dcb35c';
            playerBlackBox.style.border = '2px solid transparent';
        }
    }
}
