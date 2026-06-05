import { boardSize, boardState, deadStoneState, kifu, currentMoveIndex } from './game.js';

const canvas = document.getElementById('go-board');
const ctx = canvas.getContext('2d');
export const PADDING = 30;
export const CELL_SIZE = 30;

export function drawBoard() {
    const CANVAS_SIZE = (boardSize - 1) * CELL_SIZE + PADDING * 2;
    canvas.width = CANVAS_SIZE; canvas.height = CANVAS_SIZE;
    
    // 盤の背景（木材風のグラデーション）
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, '#e3c17a');
    gradient.addColorStop(1, '#b88a44');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawGrid();
    drawCoordinates(); // 座標を描画
    drawStarPoints();
    drawStones();
    drawLastMoveMarker(); // 最終手マーカーを描画
}

function drawCoordinates() {
    ctx.fillStyle = '#000000';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const chars = 'ABCDEFGHJKLMNOPQRST'.split(''); // Iを除く

    // 上下 (A, B, C...)
    for (let i = 0; i < boardSize; i++) {
        const char = chars[i];
        if (!char) break;
        const x = PADDING + i * CELL_SIZE;
        ctx.fillText(char, x, PADDING / 2); // 上
        ctx.fillText(char, x, canvas.height - PADDING / 2); // 下
    }

    // 左右 (1, 2, 3...)
    for (let i = 0; i < boardSize; i++) {
        const num = 1 + i;
        const y = PADDING + i * CELL_SIZE;
        ctx.fillText(num, PADDING / 2, y); // 左
        ctx.fillText(num, canvas.width - PADDING / 2, y); // 右
    }
}

function drawLastMoveMarker() {
    if (currentMoveIndex < 0 || currentMoveIndex >= kifu.length) return;

    const lastMove = kifu[currentMoveIndex];
    if (lastMove.pass) return;

    const x = lastMove.x;
    const y = lastMove.y;
    const canvasX = PADDING + x * CELL_SIZE;
    const canvasY = PADDING + y * CELL_SIZE;

    ctx.beginPath();
    ctx.arc(canvasX, canvasY, CELL_SIZE / 4, 0, 2 * Math.PI);

    // 直前の手が黒なら、マーカーは白。白なら赤（または黒）。
    ctx.fillStyle = (lastMove.color === 1) ? 'rgba(255, 255, 255, 0.8)' : 'rgba(0, 0, 0, 0.8)';
    ctx.fill();

    // 枠線を付ける
    ctx.strokeStyle = (lastMove.color === 1) ? '#000' : '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawGrid() {
    const gridSize = (boardSize - 1) * CELL_SIZE;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 1;
    for (let i = 0; i < boardSize; i++) {
        ctx.beginPath();
        ctx.moveTo(PADDING + i * CELL_SIZE, PADDING);
        ctx.lineTo(PADDING + i * CELL_SIZE, PADDING + gridSize);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(PADDING, PADDING + i * CELL_SIZE);
        ctx.lineTo(PADDING + gridSize, PADDING + i * CELL_SIZE);
        ctx.stroke();
    }
}

function getStarPoints(size) {
    if (size === 19) return [{ x: 3, y: 3 }, { x: 9, y: 3 }, { x: 15, y: 3 }, { x: 3, y: 9 }, { x: 9, y: 9 }, { x: 15, y: 9 }, { x: 3, y: 15 }, { x: 9, y: 15 }, { x: 15, y: 15 }];
    if (size === 13) return [{ x: 3, y: 3 }, { x: 9, y: 3 }, { x: 6, y: 6 }, { x: 3, y: 9 }, { x: 9, y: 9 }];
    if (size === 9) return [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 4, y: 4 }, { x: 2, y: 6 }, { x: 6, y: 6 }];
    return [];
}

function drawStarPoints() {
    const starPoints = getStarPoints(boardSize);
    ctx.fillStyle = '#000000';
    starPoints.forEach(point => {
        ctx.beginPath();
        const canvasX = PADDING + point.x * CELL_SIZE;
        const canvasY = PADDING + point.y * CELL_SIZE;
        ctx.arc(canvasX, canvasY, 4, 0, 2 * Math.PI);
        ctx.fill();
    });
}

function drawStones() {
    for (let y = 0; y < boardSize; y++) {
        for (let x = 0; x < boardSize; x++) {
            if (boardState[y][x] !== 0) {
                ctx.beginPath();
                const canvasX = PADDING + x * CELL_SIZE;
                const canvasY = PADDING + y * CELL_SIZE;
                ctx.arc(canvasX, canvasY, CELL_SIZE / 2 - 1.5, 0, 2 * Math.PI);

                // 死石なら半透明にする
                ctx.globalAlpha = (deadStoneState && deadStoneState[y][x] === 1) ? 0.5 : 1.0;

                // 石の影
                ctx.shadowColor = 'rgba(0,0,0,0.5)';
                ctx.shadowBlur = 4;
                ctx.shadowOffsetX = 2;
                ctx.shadowOffsetY = 2;

                // 立体感のあるグラデーション
                let stoneGrad = ctx.createRadialGradient(
                    canvasX - CELL_SIZE/6, canvasY - CELL_SIZE/6, CELL_SIZE/10,
                    canvasX, canvasY, CELL_SIZE/2
                );
                
                if (boardState[y][x] === 1) { // 黒
                    stoneGrad.addColorStop(0, '#666');
                    stoneGrad.addColorStop(0.3, '#111');
                    stoneGrad.addColorStop(1, '#000');
                } else { // 白
                    stoneGrad.addColorStop(0, '#fff');
                    stoneGrad.addColorStop(0.8, '#e0e0e0');
                    stoneGrad.addColorStop(1, '#a0a0a0');
                }

                ctx.fillStyle = stoneGrad;
                ctx.fill();

                // 影や透明度をリセット
                ctx.shadowColor = 'transparent';
                ctx.shadowBlur = 0;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 0;
                ctx.globalAlpha = 1.0;
            }
        }
    }
}

/** プレビュー用の半透明の石を描画する */
export function drawGhostStone(x, y, color) { // ★ 新規追加
    const canvasX = PADDING + x * CELL_SIZE;
    const canvasY = PADDING + y * CELL_SIZE;

    ctx.beginPath();
    ctx.arc(canvasX, canvasY, CELL_SIZE / 2 - 1.5, 0, 2 * Math.PI);

    ctx.globalAlpha = 0.5; // 半透明にする
    
    let stoneGrad = ctx.createRadialGradient(
        canvasX - CELL_SIZE/6, canvasY - CELL_SIZE/6, CELL_SIZE/10,
        canvasX, canvasY, CELL_SIZE/2
    );
    if (color === 1) {
        stoneGrad.addColorStop(0, '#666');
        stoneGrad.addColorStop(1, '#000');
    } else {
        stoneGrad.addColorStop(0, '#fff');
        stoneGrad.addColorStop(1, '#ccc');
    }
    
    ctx.fillStyle = stoneGrad;
    ctx.fill();
    ctx.globalAlpha = 1.0; // 透明度を元に戻す
}

