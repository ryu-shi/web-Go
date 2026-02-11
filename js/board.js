import { boardSize, boardState, deadStoneState } from './game.js';

const canvas = document.getElementById('go-board');
const ctx = canvas.getContext('2d');
export const PADDING = 30;
export const CELL_SIZE = 30;

export function drawBoard() {
    const CANVAS_SIZE = (boardSize - 1) * CELL_SIZE + PADDING * 2;
    canvas.width = CANVAS_SIZE; canvas.height = CANVAS_SIZE;
    ctx.fillStyle = '#dcb35c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawGrid();
    drawStarPoints();
    drawStones();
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

                ctx.fillStyle = (boardState[y][x] === 1) ? '#000000' : '#FFFFFF';
                ctx.fill();

                ctx.globalAlpha = 1.0; // 透明度を元に戻す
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
    ctx.fillStyle = (color === 1) ? '#000000' : '#FFFFFF';
    ctx.fill();
    ctx.globalAlpha = 1.0; // 透明度を元に戻す
}

