/**
 * 전통 오목 (Traditional Omok) - 100×100 초대형 대국 로직
 * 10,000칸 무부하 그래픽 처리 및 고속 AI 최적화 탑재
 */

document.addEventListener('DOMContentLoaded', () => {
    // 게임 상수 정의
    const BOARD_SIZE = 100; // 100x100 격자
    const WINNING_COUNT = 5;
    const CELL_SIZE = 40; // 1셀당 40px
    const BOARD_PIXELS = 4000; // 전체 크기 4000px
    
    // 게임 상태 변수
    let board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0));
    let gameMode = 'pve'; // 'pve' 또는 'pvp'
    let currentTurn = 1; // 1 (흑돌, 플레이어1) 또는 2 (백돌, 컴퓨터 / 플레이어2)
    let turnsCount = 0;
    let isGameOver = false;
    let winningCoords = [];
    
    // 스크린 컨테이너 및 UI 요소
    const screenIntro = document.getElementById('intro-screen');
    const screenGame = document.getElementById('game-screen');
    const screenResult = document.getElementById('result-screen');
    
    const boardElement = document.getElementById('board');
    const boardWrapper = document.querySelector('.board-wrapper');
    const boardPreview = document.getElementById('board-preview');
    
    const turnIndicator = document.getElementById('turn-indicator');
    const turnDot = turnIndicator.querySelector('.turn-dot');
    const turnText = turnIndicator.querySelector('.turn-text');
    
    const statTurns = document.getElementById('stat-turns');
    const statEmpty = document.getElementById('stat-empty');
    
    const resultTitle = document.getElementById('result-title');
    const resultMessage = document.getElementById('result-message');
    const resultContainer = document.querySelector('.result-container');
    const winnerStoneDisplay = document.getElementById('winner-stone-display');
    const resTurns = document.getElementById('res-stat-turns');
    const resOutcome = document.getElementById('res-stat-outcome');
    
    // 버튼 바인딩
    const btnStartPve = document.getElementById('btn-start-pve');
    const btnStartPvp = document.getElementById('btn-start-pvp');
    const btnReset = document.getElementById('btn-reset');
    const btnHome = document.getElementById('btn-home');
    const btnReplay = document.getElementById('btn-replay');
    const btnResultHome = document.getElementById('btn-result-home');
    
    // 100x100 보드에 맞춰 격조 있게 분산 배치한 9개의 대칭 화점 좌표 (0-indexed)
    const starPoints = [
        { r: 20, c: 20 }, { r: 20, c: 50 }, { r: 20, c: 80 },
        { r: 50, c: 20 }, { r: 50, c: 50 }, { r: 50, c: 80 },
        { r: 80, c: 20 }, { r: 80, c: 50 }, { r: 80, c: 80 }
    ];

    // ==========================================================================
    // 화면 및 뷰포트 정렬 제어
    // ==========================================================================
    function showScreen(screen) {
        [screenIntro, screenGame, screenResult].forEach(s => {
            s.classList.remove('active');
        });
        screen.classList.add('active');
    }

    function initGame(mode = gameMode) {
        gameMode = mode;
        board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0));
        currentTurn = 1;
        turnsCount = 0;
        isGameOver = false;
        winningCoords = [];
        
        statTurns.textContent = '0';
        statEmpty.textContent = '10000';
        
        // 프리뷰 숨김
        boardPreview.style.display = 'none';
        
        // 렌더링 시작
        buildBoardUI();
        updateTurnUI();
        
        showScreen(screenGame);
        
        // 대형 오목판 시작 시 중앙 영역(50, 50 주변)으로 초점 부드럽게 고정
        setTimeout(() => {
            if (boardWrapper) {
                const scrollX = (BOARD_PIXELS + 40 - boardWrapper.clientWidth) / 2;
                const scrollY = (BOARD_PIXELS + 40 - boardWrapper.clientHeight) / 2;
                boardWrapper.scrollLeft = scrollX;
                boardWrapper.scrollTop = scrollY;
            }
        }, 150);
    }
    
    function updateTurnUI() {
        if (currentTurn === 1) {
            screenGame.classList.remove('white-active');
            turnDot.className = 'turn-dot user-turn';
            turnText.textContent = (gameMode === 'pve') ? '흑돌(플레이어) 차례' : '흑돌(플레이어 1) 차례';
        } else {
            screenGame.classList.add('white-active');
            turnDot.className = 'turn-dot pc-turn';
            turnText.textContent = (gameMode === 'pve') ? '백돌(컴퓨터) 분석 중...' : '백돌(플레이어 2) 차례';
        }
    }

    // ==========================================================================
    // 고성능 보드 빌더 (화점 절대 마커 배치)
    // ==========================================================================
    function buildBoardUI() {
        // 이전에 배치된 돌과 잔상들 일괄 청소
        boardElement.innerHTML = '';
        boardElement.appendChild(boardPreview);
        
        // 9개의 대칭 화점(Star Points)만 절대 좌표로 띄워 10,000칸 오목판의 품격을 살림
        starPoints.forEach(p => {
            const marker = document.createElement('div');
            marker.classList.add('star-point-marker');
            marker.style.left = (p.c * CELL_SIZE + 20) + 'px';
            marker.style.top = (p.r * CELL_SIZE + 20) + 'px';
            boardElement.appendChild(marker);
        });
    }

    // ==========================================================================
    // 마우스 조작 좌표 역산 및 이벤트 위임
    // ==========================================================================
    // 마우스 움직임에 따른 실시간 돌 preview 계산
    boardElement.addEventListener('mousemove', (e) => {
        if (isGameOver) {
            boardPreview.style.display = 'none';
            return;
        }
        
        if (gameMode === 'pve' && currentTurn !== 1) {
            boardPreview.style.display = 'none';
            return;
        }
        
        const rect = boardElement.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const col = Math.floor(mouseX / CELL_SIZE);
        const row = Math.floor(mouseY / CELL_SIZE);
        
        if (isValidIndex(row, col) && board[row][col] === 0) {
            // 돌의 크기가 34px이므로 교차점 중앙 정렬 공식 적용: col * 40px + 3px
            boardPreview.style.left = (col * CELL_SIZE + 3) + 'px';
            boardPreview.style.top = (row * CELL_SIZE + 3) + 'px';
            boardPreview.style.display = 'block';
        } else {
            boardPreview.style.display = 'none';
        }
    });

    boardElement.addEventListener('mouseleave', () => {
        boardPreview.style.display = 'none';
    });

    // 바둑판 통합 클릭 제어
    boardElement.addEventListener('click', (e) => {
        if (isGameOver) return;
        if (gameMode === 'pve' && currentTurn !== 1) return;
        
        const rect = boardElement.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const col = Math.floor(mouseX / CELL_SIZE);
        const row = Math.floor(mouseY / CELL_SIZE);
        
        if (isValidIndex(row, col) && board[row][col] === 0) {
            boardPreview.style.display = 'none';
            placeStone(row, col, currentTurn);
        }
    });

    // ==========================================================================
    // 돌 착수 및 승패 제어
    // ==========================================================================
    function placeStone(r, c, playerCode) {
        board[r][c] = playerCode;
        turnsCount++;
        
        // 절대 좌표 기반 입체 3D 바둑돌 렌더링
        const stone = document.createElement('div');
        stone.classList.add('stone');
        stone.dataset.row = r;
        stone.dataset.col = c;
        
        if (playerCode === 1) {
            stone.classList.add('stone-black-placed');
        } else {
            stone.classList.add('stone-white-placed');
        }
        
        // 돌 크기 맞춤식 정렬 배치
        stone.style.left = (c * CELL_SIZE + 3) + 'px';
        stone.style.top = (r * CELL_SIZE + 3) + 'px';
        boardElement.appendChild(stone);
        
        // 기록판 갱신
        statTurns.textContent = turnsCount;
        statEmpty.textContent = (BOARD_SIZE * BOARD_SIZE) - turnsCount;
        
        // 승리 판정
        const winResult = checkWin(r, c, playerCode);
        if (winResult) {
            isGameOver = true;
            winningCoords = winResult;
            highlightWinningStones();
            
            setTimeout(() => {
                let outcomeLabel = 'draw';
                if (gameMode === 'pve') {
                    outcomeLabel = (playerCode === 1) ? 'user' : 'pc';
                } else {
                    outcomeLabel = (playerCode === 1) ? 'player1' : 'player2';
                }
                endGame(outcomeLabel);
            }, 1600);
            return;
        }
        
        // 무승부
        if (turnsCount >= BOARD_SIZE * BOARD_SIZE) {
            isGameOver = true;
            setTimeout(() => {
                endGame('draw');
            }, 1000);
            return;
        }
        
        // 턴 교체
        currentTurn = (playerCode === 1) ? 2 : 1;
        updateTurnUI();
        
        // 컴퓨터 PVE 구동
        if (gameMode === 'pve' && currentTurn === 2) {
            setTimeout(executeComputerMove, Math.random() * 300 + 400);
        }
    }

    // ==========================================================================
    // 5-연속 확인 알고리즘 (동일)
    // ==========================================================================
    function checkWin(r, c, playerCode) {
        const directions = [
            { dr: 0, dc: 1 },  // 가로
            { dr: 1, dc: 0 },  // 세로
            { dr: 1, dc: 1 },  // 우하향 대각선
            { dr: -1, dc: 1 }  // 우상향 대각선
        ];
        
        for (const dir of directions) {
            let lineCoords = [{ r, c }];
            
            // 순방향
            let step = 1;
            while (true) {
                const nr = r + dir.dr * step;
                const nc = c + dir.dc * step;
                if (isValidIndex(nr, nc) && board[nr][nc] === playerCode) {
                    lineCoords.push({ r: nr, c: nc });
                    step++;
                } else {
                    break;
                }
            }
            
            // 역방향
            step = 1;
            while (true) {
                const nr = r - dir.dr * step;
                const nc = c - dir.dc * step;
                if (isValidIndex(nr, nc) && board[nr][nc] === playerCode) {
                    lineCoords.push({ r: nr, c: nc });
                    step++;
                } else {
                    break;
                }
            }
            
            if (lineCoords.length >= WINNING_COUNT) {
                return lineCoords;
            }
        }
        
        return null;
    }
    
    function isValidIndex(r, c) {
        return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
    }
    
    function highlightWinningStones() {
        winningCoords.forEach(coord => {
            const stone = boardElement.querySelector(`[data-row="${coord.r}"][data-col="${coord.c}"]`);
            if (stone) {
                stone.classList.add('winning-stone');
            }
        });
    }

    // ==========================================================================
    // 100x100 고속화: Chebyshev 거리 기반 인접 탐색 AI
    // ==========================================================================
    function executeComputerMove() {
        if (isGameOver) return;
        
        let bestScore = -1;
        let bestMoves = [];
        
        // 1. 평가 대상 필터링 (돌이 놓인 모든 지점의 반경 2칸 이내만 추출)
        const candidates = getActiveCandidates();
        
        // 만약 대국판이 완전히 비어있어 평가 대상이 없을 경우 정중앙(50, 50) 착안
        if (candidates.length === 0) {
            placeStone(Math.floor(BOARD_SIZE / 2), Math.floor(BOARD_SIZE / 2), 2);
            return;
        }
        
        // 2. 압축된 후보지만 개별 스코어 연산 (초고속화)
        candidates.forEach(pos => {
            const score = evaluateCellScore(pos.r, pos.c);
            
            if (score > bestScore) {
                bestScore = score;
                bestMoves = [pos];
            } else if (score === bestScore) {
                bestMoves.push(pos);
            }
        });
        
        // 3. 최선책 중 무작위 1택
        if (bestMoves.length > 0) {
            const selectedMove = bestMoves[Math.floor(Math.random() * bestMoves.length)];
            placeStone(selectedMove.r, selectedMove.c, 2);
        }
    }
    
    /**
     * 바둑판 전체(10,000칸) 중 돌 주변 반경 2칸 이내의 빈 셀들만 선별
     * Chebyshev 거리를 활용하여 무의미한 연산 범위 99% 삭감
     */
    function getActiveCandidates() {
        const candidates = [];
        const visited = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(false));
        
        for (let r = 0; r < BOARD_SIZE; r++) {
            for (let c = 0; c < BOARD_SIZE; c++) {
                if (board[r][c] !== 0) { // 돌이 놓여있음
                    // 주변 반경 2칸 탐색
                    for (let dr = -2; dr <= 2; dr++) {
                        for (let dc = -2; dc <= 2; dc++) {
                            const nr = r + dr;
                            const nc = c + dc;
                            
                            if (isValidIndex(nr, nc) && board[nr][nc] === 0 && !visited[nr][nc]) {
                                visited[nr][nc] = true;
                                candidates.push({ r: nr, c: nc });
                            }
                        }
                    }
                }
            }
        }
        
        return candidates;
    }
    
    function evaluateCellScore(r, c) {
        let totalScore = 0;
        const directions = [
            { dr: 0, dc: 1 },
            { dr: 1, dc: 0 },
            { dr: 1, dc: 1 },
            { dr: -1, dc: 1 }
        ];
        
        directions.forEach(dir => {
            for (let offset = -4; offset <= 0; offset++) {
                let userCount = 0;
                let pcCount = 0;
                let emptyCount = 0;
                let validInterval = true;
                
                for (let step = 0; step < 5; step++) {
                    const checkR = r + dir.dr * (offset + step);
                    const checkC = c + dir.dc * (offset + step);
                    
                    if (!isValidIndex(checkR, checkC)) {
                        validInterval = false;
                        break;
                    }
                    
                    const value = board[checkR][checkC];
                    if (value === 1) {
                        userCount++;
                    } else if (value === 2) {
                        pcCount++;
                    } else {
                        emptyCount++;
                    }
                }
                
                if (validInterval) {
                    if (pcCount > 0 && userCount === 0) {
                        switch (pcCount) {
                            case 4: totalScore += 100000; break;
                            case 3: totalScore += 10000; break;
                            case 2: totalScore += 500; break;
                            case 1: totalScore += 50; break;
                        }
                    } else if (userCount > 0 && pcCount === 0) {
                        switch (userCount) {
                            case 4: totalScore += 50000; break;
                            case 3: totalScore += 5000; break;
                            case 2: totalScore += 300; break;
                            case 1: totalScore += 30; break;
                        }
                    }
                }
            }
        });
        
        // 포석 가치 보정 (대국판 전체 중심점인 (49.5, 49.5)을 기준으로 가중치 산정)
        const centerOffsetScore = (49.5 - Math.abs(r - 49.5)) + (49.5 - Math.abs(c - 49.5));
        totalScore += centerOffsetScore * 0.15;
        
        return totalScore;
    }

    // ==========================================================================
    // 대국 결과 종료
    // ==========================================================================
    function endGame(winner) {
        resTurns.textContent = turnsCount;
        winnerStoneDisplay.innerHTML = '';
        
        const winnerStone = document.createElement('div');
        winnerStone.classList.add('stone');
        winnerStone.style.position = 'static'; // 결과 전시창에서는 static 정렬
        
        if (winner === 'user') {
            resultTitle.textContent = '대국 승리!';
            resultMessage.textContent = '컴퓨터의 인공지능 포석을 뚫고 훌륭한 묘수로 완승을 거두셨습니다!';
            resOutcome.textContent = '플레이어 승리';
            resOutcome.className = 'res-value highlighted';
            
            winnerStone.classList.add('stone-black-placed');
            winnerStoneDisplay.appendChild(winnerStone);
            winnerStone.style.display = 'block';
        } else if (winner === 'pc') {
            resultTitle.textContent = '대국 패배';
            resultMessage.textContent = '컴퓨터의 주도면밀한 연계 공격에 패하였습니다. 복기 후 다시 도전해 보세요.';
            resOutcome.textContent = '컴퓨터 승리';
            resOutcome.className = 'res-value highlighted';
            
            winnerStone.classList.add('stone-white-placed');
            winnerStoneDisplay.appendChild(winnerStone);
            winnerStone.style.display = 'block';
        } else if (winner === 'player1') {
            resultTitle.textContent = '흑돌 승리!';
            resultMessage.textContent = '플레이어 1(흑돌)이 정교한 포석으로 대국에서 완벽히 승리하였습니다!';
            resOutcome.textContent = '플레이어 1 승리';
            resOutcome.className = 'res-value highlighted';
            
            winnerStone.classList.add('stone-black-placed');
            winnerStoneDisplay.appendChild(winnerStone);
            winnerStone.style.display = 'block';
        } else if (winner === 'player2') {
            resultTitle.textContent = '백돌 승리!';
            resultMessage.textContent = '플레이어 2(백돌)가 예리한 맞대응을 펼쳐 대국에서 최후의 승리를 거두었습니다!';
            resOutcome.textContent = '플레이어 2 승리';
            resOutcome.className = 'res-value highlighted';
            
            winnerStone.classList.add('stone-white-placed');
            winnerStoneDisplay.appendChild(winnerStone);
            winnerStone.style.display = 'block';
        } else {
            resultTitle.textContent = '판막음 무승부';
            resultMessage.textContent = '치열한 격전 끝에 바둑판에 더 이상 둘 수 있는 빈 공간이 없어 대국이 비겼습니다.';
            resOutcome.textContent = '무승부 (TIE)';
            resOutcome.className = 'res-value';
            
            winnerStone.style.display = 'none';
        }
        
        showScreen(screenResult);
    }

    // ==========================================================================
    // 초기화 및 버튼 바인딩 연계
    // ==========================================================================
    btnStartPve.addEventListener('click', () => initGame('pve'));
    btnStartPvp.addEventListener('click', () => initGame('pvp'));
    btnReset.addEventListener('click', () => initGame(gameMode));
    
    btnHome.addEventListener('click', () => {
        showScreen(screenIntro);
    });
    
    btnReplay.addEventListener('click', () => initGame(gameMode));
    
    btnResultHome.addEventListener('click', () => {
        showScreen(screenIntro);
    });
    
    buildBoardUI();
});
