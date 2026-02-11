import * as Game from './game.js';
import * as Board from './board.js';
import * as UI from './ui.js';
import { soundManager } from './audio.js';
let isScoringMode = false;
let lastGameSettings = {};
let lastGhostPosition = null; // 直前のゴーストの位置を記憶
let result = null

// --- イベントリスナーの設定 ---
UI.newGameBtn.addEventListener('click', () => UI.gameSetupModal.classList.remove('hidden'));
UI.studyBtn.addEventListener('click', () => UI.showPage('study'));
UI.backToTopBtn.addEventListener('click', () => UI.showPage('top'));
UI.studyBackBtn.addEventListener('click', () => UI.showPage('top'));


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

    // パス、投了ボタン表示
    UI.passBtn.classList.remove("hidden")
    UI.resignBtn.classList.remove("hidden")


    Game.initializeGameState(size, matta, mode);
    UI.setMattaButtonsEnabled(matta); // 待ったボタンの状態を設定

    UI.updateGameInfo();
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
    if (Game.blackCaptures > 0 || Game.whiteCaptures > 0) { // アゲハマが増えていれば（厳密には前回との差分だが、簡易的に）
        // 厳密にはmakeMove内でアゲハマが発生したかを知る必要があるが、
        // 現状のGame.makeMoveはアゲハマ数を更新してしまうため、
        // 厳密にやるならmakeMoveが戻り値で「捕獲あり」を返すか、
        // ここで前回のアゲハマ数を比較する必要がある。
        // 面倒なので、着手後に必ず音を鳴らす実装にするが、
        // playStoneSoundの中に石音を含めているのでOK。
        // 捕獲音を鳴らすならアゲハマ数の変化を見る必要がある。
        // 今回はシンプルに「着手音」だけ鳴らす。
        // もし捕獲音を分けたいなら修正が必要。
    }

    UI.updateGameInfo();
    Board.drawBoard();
    UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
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
        //if (!isOffBoard(gridX, gridY) && Game.boardState[gridY][gridX] === 0){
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
    // スライダーの最大値を棋譜の総手数に設定し、現在の手番に合わせる
    UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
}

// 一手戻る・進むボタン (スライダーと連動)
UI.undoBtn.addEventListener('click', () => {
    if (Game.undo()) {
        UI.updateGameInfo();
        Board.drawBoard();
        UI.kifuSlider.value = Game.currentMoveIndex + 1;
    }
});
UI.redoBtn.addEventListener('click', () => {
    if (Game.redo()) {
        UI.updateGameInfo();
        Board.drawBoard();
        UI.kifuSlider.value = Game.currentMoveIndex + 1;
    }
});

// 棋譜スライダー
UI.kifuSlider.addEventListener('input', (event) => {
    const targetMove = parseInt(event.target.value) - 1;

    //  game.jsの関数を呼び出すように修正
    if (Game.goToMove(targetMove)) {
        UI.updateGameInfo();
        Board.drawBoard();
    }
});


// SGF保存ボタン
UI.saveSgfBtn.addEventListener('click', () => {
    // 結果をSGF形式に変換、ex)"W+R", "B+[score]"
    let winner = null
    if (typeof result !== "string") {
        const score = Math.abs(result.blackScore - result.whiteScore)
        winner = result.blackScore > result.whiteScore ? `B+[${score}]` : `W+[${score}]`;
    } else {
        winner = result
    }
    const sgfData = Game.generateSgf(winner);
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
    const x = clientX - rect.left;
    const y = clientY - rect.top;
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
            UI.updateGameInfo();
            Board.drawBoard();
            UI.updateKifuSlider(Game.kifu.length, Game.currentMoveIndex + 1);
        }
    }, 500);
}
UI.showPage('top');

