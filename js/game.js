export let boardSize, boardState, currentPlayer, passCount, kifu, currentMoveIndex;
export let deadStoneState;
export let mattaEnabled;
export let blackCaptures, whiteCaptures;
export let gameMode, cpuTurn;

export function initializeGameState(size, matta = true, mode = "pvp") {
    boardSize = size;
    mattaEnabled = matta

    gameMode = mode;
    boardState = Array(boardSize).fill(0).map(() => Array(boardSize).fill(0));
    deadStoneState = Array(boardSize).fill(0).map(() => Array(boardSize).fill(0));
    currentPlayer = 1;
    passCount = 0;
    kifu = [];
    currentMoveIndex = -1;
    blackCaptures = 0;
    whiteCaptures = 0;

    cpuTurn = mode === "pvp" ? false : Math.random() < 0.5; // CPUの手番はランダム

}
// --- ゲーム進行の関数群 ---

/** 石を打つ処理をまとめた関数 */
export function makeMove(x, y) {
    // コウのチェック
    if (isKoViolation(x, y)) {
        return false; // 着手失敗
    }

    // 棋譜の分岐処理
    if (currentMoveIndex < kifu.length - 1) {
        kifu.splice(currentMoveIndex + 1);
    }
    kifu.push({ x, y, color: currentPlayer });
    currentMoveIndex++;

    // 盤面の更新
    boardState[y][x] = currentPlayer;
    passCount = 0;
    handleCaptures(x, y);

    // 手番交代
    currentPlayer = (currentPlayer === 1) ? 2 : 1;
    if (gameMode === 'pvc') {
        cpuTurn = !cpuTurn
    }
}

/** 
 * 着手がコウ（同形反復）のルールに違反していないかチェックする
 * @param {number} x 
 * @param {number} y 
 * @returns {boolean} - 違反していればtrue
 */
export function isKoViolation(x, y) {
    if (kifu.length < 2) return false; // 2手目以前ならコウはありえない

    // 1. 仮に石を置いてみる
    const originalBoard = boardState.map(row => [...row]); // ディープコピー
    const originalBlackCaptures = blackCaptures;
    const originalWhiteCaptures = whiteCaptures;

    boardState[y][x] = currentPlayer;
    handleCaptures(x, y);

    // 2. 現在の盤面状態を文字列化
    const currentBoardStr = JSON.stringify(boardState);

    // 3. 元に戻す
    boardState = originalBoard;
    blackCaptures = originalBlackCaptures;
    whiteCaptures = originalWhiteCaptures;

    // 4. 1手前の盤面状態と比較
    // ヒストリーから1手前の状態を復元するのはコストがかかるため、
    // makeMove内で「着手前の状態」を保存しておくのがベストだが、
    // ここではkifuから「1手前の時点での盤面」を一時的に再現して比較する。
    // しかし、makeMove内で呼ばれるため、現在のboardStateは「着手前」の状態である。
    // つまり、「着手した結果」が「1手前の着手前（＝2手前の着手後）」と同じになるかをチェックすればよい。

    // 正確には：
    // kifu[currentMoveIndex] は「直前の手」。
    // 「直前の手」が打たれる前の盤面 と 「今回の手を打った後の盤面」 が同じならコウ。

    // これを効率よくやるには、各手番での盤面ハッシュをkifuに保存しておくのが良い。
    // 今回は追加実装として、既存のkifu構造に影響を与えない範囲でやるため、
    // 少し重いが「仮定の着手後の盤面」と「1手前の盤面」を比較する。

    // 1手前の盤面を取得するために、一時的にundoして比較する？ -> 再描画などが走ると厄介。
    // boardStateの履歴を持っておくのが安全。

    // ★前回の改修で `previousBoardHash` などを導入していないので、
    // ここで簡易的にチェックするロジックを実装します。

    // コウが発生するのは「石を1つ取って、即座に取り返そうとする」時のみ。
    // なので、
    // 1. 今回の手で相手の石を1つだけ取る
    // 2. その取った石は、直前に打たれた石である
    // 3. 自分もアタリになる（取り返される状態）
    // この3条件を満たす場合、盤面が戻る可能性がある。

    // より厳密な盤面比較を行う：
    // 現在のboardState (着手前) は、kifu[currentMoveIndex] (直前の手) を打った後の状態。
    // kifu[currentMoveIndex - 1] を打った後の状態 (= 直前の手が打たれる前の状態) と、
    // 今回の手を打った後の状態 が一致するか？

    // これを判定するには、「直前の手が打たれる前の状態」を知る必要がある。
    // これは currentMoveIndex - 1 の時点の盤面。

    // 重いが確実な方法：syncBoardToKifuを使って比較用の盤面を作る
    // ただしこれを毎回やると重いので、Koの可能性がある場合だけやるのが良いが、
    // シンプルに「全盤面比較」を実装する。

    // 一時的に boardState を退避
    // const backupBoard = JSON.stringify(boardState);

    // ...このアプローチは複雑になりそうなので、
    // initializeGameState で boardHistory を持つように変更するのがベストだが、
    // 既存コードへの影響を最小限にするため、
    // 「直前の手が、石を1つだけ取る手だったか？」をチェックし、
    // そうであれば、その取られた石の場所に打ち返す手がコウの候補。

    // もっとシンプルに実装します。
    const lastMove = kifu[currentMoveIndex];
    if (!lastMove) return false;

    // 直前の手で石が取られていないなら、コウではない
    // しかし、kifuには取った石の記録がない... handleCapturesで計算しているだけ。
    // 棋譜に「取った石の数」や「取った石の座標」を記録していない。

    // なので、やはり「盤面比較」しかありません。

    // 妥協案：
    // 直前の手が打たれた場所 (lastMove.x, lastMove.y) が、今回の手で取られる石に含まれていて、
    // かつ、今回の手で取れる石がその1個だけで、
    // かつ、今回の手を打った後、自分の石もアタリ（1個だけで取られる状態）になる場合。

    // この判定ロジックを実装します。

    const opponentColor = (currentPlayer === 1) ? 2 : 1;

    // 1. 今回の手で取れる相手の石を調べる
    const capturedStones = [];
    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];

    // 仮に置いてみる（handleCapturesのロジックの一部）
    boardState[y][x] = currentPlayer;

    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize) continue;
        if (boardState[ny][nx] === opponentColor) {
            const group = getGroup(nx, ny); // js/game.js内で使える前提（exportされていないが同一ファイル内）
            if (group.liberties.size === 0) {
                capturedStones.push(...group.stones);
            }
        }
    }

    // 元に戻す
    boardState[y][x] = 0;

    // コウの条件：
    // 1. 取れる石が1つだけ
    if (capturedStones.length !== 1) return false;

    // 2. その取れる石が、直前に打たれた石である
    const capturedStone = capturedStones[0];
    if (capturedStone.x !== lastMove.x || capturedStone.y !== lastMove.y) return false;

    // 3. 自分もアタリになる（置いてみた後の自分のグループが1個だけで、呼吸点が1つ）
    // 再度置いて確認
    boardState[y][x] = currentPlayer;
    // 取られる石を一時的に消す（打った後の状態をシミュレート）
    boardState[capturedStone.y][capturedStone.x] = 0;

    const myGroup = getGroup(x, y);

    // 盤面を復元
    boardState[capturedStone.y][capturedStone.x] = opponentColor;
    boardState[y][x] = 0;

    if (myGroup.stones.length === 1 && myGroup.liberties.size === 1) {
        return true; // コウです
    }

    return false;
}



/** 一手戻る処理 */
export function undo() {
    if (currentMoveIndex < 0) return false;
    currentMoveIndex--;
    syncBoardToKifu();
    return true;
}

/** 一手進む処理 */
export function redo() {
    if (currentMoveIndex >= kifu.length - 1) return false;
    currentMoveIndex++;
    syncBoardToKifu();
    return true;
}
// ---内部関数---
export function syncBoardToKifu() {
    // 1. 盤面とアゲハマを完全に初期状態に戻す
    boardState = Array(boardSize).fill(0).map(() => Array(boardSize).fill(0));
    blackCaptures = 0; // アゲハマをリセット
    whiteCaptures = 0; // アゲハマをリセット

    // 2. 棋譜の最初から現在の手数までを一手ずつ再現
    for (let i = 0; i <= currentMoveIndex; i++) {
        const move = kifu[i];
        if (move.pass) continue; // パスは盤面に影響しない
        boardState[move.y][move.x] = move.color;
        // 石を取る処理も忘れずに再現 (ここでアゲハマが再計算される)
        handleCaptures(move.x, move.y);
    }

    // 3. 現在の手番を設定
    if (currentMoveIndex < 0) {
        currentPlayer = 1; // 初期状態
    } else {
        const lastColor = kifu[currentMoveIndex].color;
        currentPlayer = (lastColor === 1) ? 2 : 1;
    }
}
function getGroup(startX, startY) {
    const color = boardState[startY][startX];
    if (color === 0) return { stones: [], liberties: new Set() };
    const stones = [], liberties = new Set(), visited = Array(boardSize).fill(false).map(() => Array(boardSize).fill(false)), queue = [{ x: startX, y: startY }];
    visited[startY][startX] = true;
    while (queue.length > 0) {
        const { x, y } = queue.shift();
        stones.push({ x, y });
        const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
        for (const n of neighbors) {
            const nx = x + n.dx, ny = y + n.dy;
            if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize || visited[ny][nx]) continue;
            if (boardState[ny][nx] === 0) liberties.add(`${nx},${ny}`);
            else if (boardState[ny][nx] === color) {
                visited[ny][nx] = true;
                queue.push({ x: nx, y: ny });
            }
        }
    }
    return { stones, liberties };
}

export function handleCaptures(placedX, placedY) {
    const placedColor = boardState[placedY][placedX];
    if (!placedColor) return;
    const opponentColor = (placedColor === 1) ? 2 : 1;
    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
    for (const n of neighbors) {
        const nx = placedX + n.dx, ny = placedY + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize) continue;
        if (boardState[ny][nx] === opponentColor) {
            const group = getGroup(nx, ny);
            if (group.liberties.size === 0) {
                // アゲハマを加算
                if (placedColor === 1) blackCaptures += group.stones.length;
                else whiteCaptures += group.stones.length;

                group.stones.forEach(stone => { boardState[stone.y][stone.x] = 0; });
            }
        }
    }
}

/** 整地モードでクリックされた石のグループの生死状態を切り替える */
export function toggleDeadGroup(x, y) {
    if (boardState[y][x] === 0) return;
    const group = getGroup(x, y);
    const isCurrentlyDead = deadStoneState[y][x] === 1;
    group.stones.forEach(stone => {
        deadStoneState[stone.y][stone.x] = isCurrentlyDead ? 0 : 1;
    });
}

/** 地の計算を実行する */
export function calculateScore(komi = 6.5) {
    const territory = Array(boardSize).fill(0).map(() => Array(boardSize).fill(0)); // 0:未確定, 1:黒地, 2:白地
    let blackTerritory = 0, whiteTerritory = 0;

    // 死石を一時的に盤上から取り除く
    const boardWithDeadStonesRemoved = boardState.map((row, y) =>
        row.map((val, x) => deadStoneState[y][x] === 1 ? 0 : val)
    );

    // 盤上の全ての空点を探索
    for (let y = 0; y < boardSize; y++) {
        for (let x = 0; x < boardSize; x++) {
            if (boardWithDeadStonesRemoved[y][x] === 0 && territory[y][x] === 0) {
                const q = [{ x, y }];
                const region = [];
                let bordersBlack = false, bordersWhite = false;
                territory[y][x] = -1; //訪問済みにする

                while (q.length > 0) {
                    const current = q.shift();
                    region.push(current);
                    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
                    for (const n of neighbors) {
                        const nx = current.x + n.dx, ny = current.y + n.dy;
                        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize) continue;

                        const neighborState = boardWithDeadStonesRemoved[ny][nx];
                        if (neighborState === 1) bordersBlack = true;
                        else if (neighborState === 2) bordersWhite = true;
                        else if (territory[ny][nx] === 0) {
                            territory[ny][nx] = -1;
                            q.push({ x: nx, y: ny });
                        }
                    }
                }

                // 領域の所有者を決定
                if (bordersBlack && !bordersWhite) {
                    blackTerritory += region.length;
                    region.forEach(p => territory[p.y][p.x] = 1);
                } else if (!bordersBlack && bordersWhite) {
                    whiteTerritory += region.length;
                    region.forEach(p => territory[p.y][p.x] = 2);
                }
            }
        }
    }

    // 死石の数を加算
    for (let y = 0; y < boardSize; y++) {
        for (let x = 0; x < boardSize; x++) {
            if (deadStoneState[y][x] === 1) {
                if (boardState[y][x] === 1) whiteCaptures++;
                else if (boardState[y][x] === 2) blackCaptures++;
            }
        }
    }

    return {
        komi,
        blackTerritory,
        whiteTerritory,
        blackCaptures,
        whiteCaptures,
        blackScore: blackTerritory + blackCaptures,
        whiteScore: whiteTerritory + whiteCaptures + komi
    };
}

export function isSuicideMove(x, y, color) {
    const opponentColor = color === 1 ? 2 : 1;
    let capturesOpponent = false;
    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize) continue;
        if (boardState[ny][nx] === opponentColor) {
            const group = getGroup(nx, ny);
            if (group.liberties.size === 1 && group.liberties.has(`${x},${y}`)) {
                capturesOpponent = true;
                break;
            }
        }
    }
    if (capturesOpponent) return false;
    boardState[y][x] = color;
    const group = getGroup(x, y);
    boardState[y][x] = 0;
    return group.liberties.size === 0;
}



//現在の棋譜データからSGF形式の文字列を生成

export function generateSgf(winner) {
    const chars = 'abcdefghijklmnopqrs';
    let sgf = `(;GM[1]FF[4]CA[UTF-8]AP[WebGoGame:1.0]RU[Japanese]SZ[${boardSize}]KM[6.5]RE[${winner}]`;

    kifu.forEach(move => {
        const color = move.color === 1 ? 'B' : 'W';
        // パスの場合の処理を追加
        if (move.pass) {
            sgf += `;${color}[]`; // パスは座標を空にするのがSGFの仕様
        } else {
            const x = chars[move.x];
            const y = chars[move.y];
            sgf += `;${color}[${x}${y}]`;
        }
    });

    sgf += ')';
    return sgf;
}

/**
 * SGF形式の文字列を解析して棋譜データに変換する
 * @param {string} sgfText - SGFファイルの内容
 */
export function parseSgf(sgfText) {
    // 盤サイズを取得 (例: SZ[19])
    const sizeMatch = sgfText.match(/SZ\[(\d+)\]/);
    const size = sizeMatch ? parseInt(sizeMatch[1]) : 19;

    initializeGameState(size, true, "pvp");

    // 棋譜を取得 (例: ;B[pd], パスは ;B[] または ;B[tt])
    const moves = sgfText.match(/;[BW]\[[a-s]{0,2}\]/g) || [];
    const chars = 'abcdefghijklmnopqrs';

    moves.forEach(move => {
        // move[3], move[4] が存在するか確認
        if (move.length < 6 || (move[3] === 't' && move[4] === 't')) {
            // パス
            passTurn();
        } else {
            const x = chars.indexOf(move[3]);
            const y = chars.indexOf(move[4]);

            if (x > -1 && y > -1) {
                makeMove(x, y);
            }
        }
    });

    // 棋譜の最後に進める
    currentMoveIndex = kifu.length - 1;
    syncBoardToKifu();
}

/** 指定した手数へ移動する */
export function goToMove(moveIndex) { // ★ 追加
    if (moveIndex < -1 || moveIndex >= kifu.length) return false;
    currentMoveIndex = moveIndex;
    syncBoardToKifu();
    return true;
}

/** パスの処理 */
export function passTurn() {
    // 棋譜の分岐（読み戻りからのパス）に対応
    if (currentMoveIndex < kifu.length - 1) {
        kifu.splice(currentMoveIndex + 1);
    }
    //  パスの情報を棋譜に追加
    kifu.push({ pass: true, color: currentPlayer });
    currentMoveIndex++;

    passCount++;
    currentPlayer = (currentPlayer === 1) ? 2 : 1;
    return passCount >= 2; // 終局ならtrueを返す
}



//CPUのプログラム
export function findCpuMove() {
    //  1. 形勢判断の実行
    const scoreEstimate = estimateScore();
    const myColor = currentPlayer;
    const myScore = myColor === 1 ? scoreEstimate.blackScore : scoreEstimate.whiteScore;
    const opponentScore = myColor === 1 ? scoreEstimate.whiteScore : scoreEstimate.blackScore;

    //  2. 戦略の決定
    // 40手以上経過していて、大差で負けているなら投了
    if (kifu.length >= 40 && myScore < opponentScore - 20) {
        return { resign: true };
    }

    let bestMove = null;
    let bestScore = -Infinity;

    const emptyPoints = [];
    for (let y = 0; y < boardSize; y++) {
        for (let x = 0; x < boardSize; x++) {
            if (boardState[y][x] === 0 && !isSuicideMove(x, y, currentPlayer)) {
                emptyPoints.push({ x, y });
            }
        }
    }

    for (const point of emptyPoints) {
        const score = evaluateMove(point.x, point.y, currentPlayer);
        if (score > bestScore) {
            bestScore = score;
            bestMove = point;
        }
    }

    // 40手以上経過していて、大差で勝っており、かつ緊急性の高い手がないならパス
    if (kifu.length > 40 && myScore > opponentScore + 20 && bestScore < 50) { // 50点未満はアタリなどではない単純な手
        return { pass: true };
    }

    if (bestMove) {
        return bestMove;
    }

    return { pass: true }; //打つ手がなければパス
}


/**
 * CPUが内部で使用する簡易的な地合い計算（形勢判断）関数
 * @returns {object} - 黒と白の予測スコア
 */
function estimateScore() {
    const territory = Array(boardSize).fill(0).map(() => Array(boardSize).fill(0));
    let blackTerritory = 0, whiteTerritory = 0;

    for (let y = 0; y < boardSize; y++) {
        for (let x = 0; x < boardSize; x++) {
            if (boardState[y][x] === 0 && territory[y][x] === 0) {
                const q = [{ x, y }];
                const region = [];
                let bordersBlack = false, bordersWhite = false;
                territory[y][x] = -1;

                while (q.length > 0) {
                    const current = q.shift();
                    region.push(current);
                    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
                    for (const n of neighbors) {
                        const nx = current.x + n.dx, ny = current.y + n.dy;
                        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize) continue;

                        const neighborState = boardState[ny][nx];
                        if (neighborState === 1) bordersBlack = true;
                        else if (neighborState === 2) bordersWhite = true;
                        else if (territory[ny][nx] === 0) {
                            territory[ny][nx] = -1;
                            q.push({ x: nx, y: ny });
                        }
                    }
                }

                if (bordersBlack && !bordersWhite) blackTerritory += region.length;
                else if (!bordersBlack && bordersWhite) whiteTerritory += region.length;
            }
        }
    }

    // この時点でのアゲハマも考慮に入れる
    const komi = 6.5;
    return {
        blackScore: blackTerritory + blackCaptures,
        whiteScore: whiteTerritory + whiteCaptures + komi
    };
}

/**
 * 特定の着手の評価値を計算するヘルパー関数
 * @param {number} x - 着手するX座標
 * @param {number} y - 着手するY座標
 * @param {number} color - 着手する石の色
 * @returns {number} - その手の評価値
 */
function evaluateMove(x, y, color) {
    let score = Math.random(); // 基本点に少しランダム性を加える
    const opponentColor = color === 1 ? 2 : 1;
    const neighbors = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];

    // ★★★ 新ロジック1: 序盤の布石評価 ★★★
    if (kifu.length < 40) {
        const edgeDist = Math.min(x, y, boardSize - 1 - x, boardSize - 1 - y);
        if (edgeDist === 2) score += 3; // 3線
        if (edgeDist === 3) score += 4; // 4線
        if (edgeDist < 2) score -= 5;  // 1,2線は評価を下げる
    }

    // --- シミュレーションのために一時的に石を置く ---
    boardState[y][x] = color;

    // 1. 相手の石を取れるか？ (最高評価)
    let capturedStones = 0;
    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize || boardState[ny][nx] !== opponentColor) continue;
        const group = getGroup(nx, ny);
        if (group.liberties.size === 0) capturedStones += group.stones.length;
    }
    if (capturedStones > 0) score += 200 * capturedStones;

    // 2. 自分の石をアタリから助けられるか？ (高評価)
    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize || boardState[ny][nx] !== color) continue;
        boardState[y][x] = 0; // 一時的に石を取り除く
        const oldGroup = getGroup(nx, ny);
        boardState[y][x] = color; // 元に戻す
        if (oldGroup.liberties.size === 1) {
            const newGroup = getGroup(nx, ny);
            if (newGroup.liberties.size > 1) score += 200;
        }
    }

    // ★★★ 新ロジック2: 連絡と切断の評価 ★★★
    const adjacentOwnGroups = new Set();
    const adjacentOpponentGroups = new Set();
    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize || boardState[ny][nx] === 0) continue;

        // 隣接するグループのID(最初の石の座標)を記録
        const group = getGroup(nx, ny);
        const groupId = `${group.stones[0].x},${group.stones[0].y}`;
        if (boardState[ny][nx] === color) adjacentOwnGroups.add(groupId);
        else adjacentOpponentGroups.add(groupId);
    }
    if (adjacentOwnGroups.size >= 2) score += 60; // 自分の石を2つ以上繋げる手は高評価
    if (adjacentOpponentGroups.size >= 2) score += 70; // 相手の石を2つ以上分断する手は高評価

    // 3. 相手をアタリにできるか？ (中評価)
    for (const n of neighbors) {
        const nx = x + n.dx, ny = y + n.dy;
        if (nx < 0 || nx >= boardSize || ny < 0 || ny >= boardSize || boardState[ny][nx] !== opponentColor) continue;
        const group = getGroup(nx, ny);
        if (group.liberties.size === 1) score += 50;
    }

    // 4. 自分の石の呼吸点を減らしすぎる手は評価を下げる
    const ownGroup = getGroup(x, y);
    if (ownGroup.liberties.size === 1 && capturedStones === 0) { // 取る手以外でアタリになるのは悪手
        score -= 100;
    }

    // --- シミュレーションの石を取り除く ---
    boardState[y][x] = 0;

    return score;
}