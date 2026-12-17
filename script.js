// ===== ① 준비 =====
const canvas = document.getElementById("game"); // id가 "game"인 캔버스 요소를 가져옵니다.
const ctx = canvas.getContext("2d"); // 캔버스에 2D 그림을 그릴 도구를 가져옵니다.

// ===== ② 상태 변수 =====
// 게임 상태와 점수 시작 시각을 관리합니다.
let gameState = "start";
let startTime = Date.now();
let score = 0;
let lastPointScore = 0;

// 저장된 최고 점수를 숫자로 불러오고 없으면 0부터 시작합니다.
let bestScore = Number(localStorage.getItem("bestScore"));
if (!Number.isFinite(bestScore)) {
  bestScore = 0;
}
let isNewRecord = false;

// 난이도 상승 간격과 상한을 코드 위쪽에 모아 둡니다.
let nextDifficultyTime = 10;
const difficultyInterval = 10;
const difficultySpeedIncrease = 0.15;
const difficultyMaxSpeed = 2.5;
const difficultyMaxCount = 6;

// 효과음 파일과 음소거 상태를 관리합니다.
const hitSound = new Audio("hit.mp3");
const pointSound = new Audio("point.mp3");
let isMuted = false;

// 효과음이 없거나 재생이 막혀도 게임을 멈추지 않습니다.
function playSound(sound) {
  if (isMuted) {
    return;
  }

  try {
    sound.currentTime = 0;
    const playPromise = sound.play();
    if (playPromise) {
      playPromise.catch(() => {});
    }
  } catch (error) {
    // 오디오를 사용할 수 없는 환경에서는 조용히 넘깁니다.
  }
}

// 열차의 위치와 이동 속도를 코드 위쪽에 모아 둡니다.
const player = {
  x: 400,
  y: 570,
  width: 120,
  height: 125,
  speed: 3,
};

// 디버그 정보를 표시할지 선택하고 히트박스도 함께 켜고 끕니다.
let showDebug = false;
let showHitbox = false;

// 눌린 방향키와 스페이스바의 상태를 저장합니다.
const keys = {
  ArrowLeft: false,
  ArrowRight: false,
  " ": false,
};

// ===== ③ 이벤트 =====
// 방향키와 스페이스바를 누른 상태를 저장하고 기본 스크롤을 막습니다.
document.addEventListener("keydown", (event) => {
  // 시작 화면에서 아무 키나 누르면 게임을 처음 상태로 시작합니다.
  if (gameState === "start") {
    resetGame();
  }

  if (event.key in keys) {
    keys[event.key] = true;
  }

  // M 키를 누르면 효과음 음소거를 켜고 끕니다.
  if (event.key.toLowerCase() === "m") {
    isMuted = !isMuted;
  }

  // D 키를 누르면 디버그 정보와 히트박스 표시를 함께 토글합니다.
  if (event.key.toLowerCase() === "d") {
    showDebug = !showDebug;
    showHitbox = showDebug;
  }

  // 게임 오버 상태에서 R 키를 누르면 초기 상태로 다시 시작합니다.
  if (gameState === "gameover" && event.key.toLowerCase() === "r") {
    resetGame();
  }

  if (["ArrowLeft", "ArrowRight", " "].includes(event.key)) {
    event.preventDefault();
  }
});

// 방향키와 스페이스바에서 손을 떼면 누름 상태를 해제합니다.
document.addEventListener("keyup", (event) => {
  if (event.key in keys) {
    keys[event.key] = false;
  }
});

// 화면 왼쪽을 누르면 왼쪽으로, 오른쪽을 누르면 오른쪽으로 이동합니다.
function handleTouch(event) {
  event.preventDefault();

  const touch = event.touches[0];
  if (!touch) {
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const touchX = (touch.clientX - rect.left) * (canvas.width / rect.width);

  keys.ArrowLeft = touchX < canvas.width / 2;
  keys.ArrowRight = touchX >= canvas.width / 2;
}

canvas.addEventListener("touchstart", handleTouch, { passive: false });
canvas.addEventListener("touchmove", handleTouch, { passive: false });
canvas.addEventListener("touchend", (event) => {
  event.preventDefault();
  keys.ArrowLeft = false;
  keys.ArrowRight = false;
}, { passive: false });

// 화면의 좌표와 크기를 바꾸고 싶을 때 아래 설정을 수정합니다.
const layout = {
  canvas: { width: 800, height: 600 },
  sky: { x: 0, y: 0, width: 800, height: 600 },
  ground: { x: 0, y: 450, width: 800, height: 150 },
  title: { text: "무한열차", x: 30, y: 55, font: "bold 34px sans-serif" },
  description: { text: "목적지 없이 계속 달려 보자!", x: 32, y: 84, font: "18px sans-serif" },
  lives: { text: "목숨  ♥  ♥  ♥", x: 610, y: 45, font: "bold 22px sans-serif" },
  controls: { text: "장애물은 화면 곳곳에 있어요", x: 505, y: 75, font: "16px sans-serif" },
  background: {
    horizonY: 380,
    ridgePoints: [0, 330, 95, 270, 180, 345, 290, 240, 405, 350, 520, 260, 650, 335, 735, 255, 800, 315],
    embers: Array.from({ length: 45 }, () => ({
      x: Math.random() * 800,
      y: 90 + Math.random() * 430,
      radius: 1 + Math.random() * 2.5,
      alpha: 0.25 + Math.random() * 0.65,
    })),
  },
  track: {
    horizonY: 438,
    topLeftX: 380,
    topRightX: 420,
    bottomLeftX: 250,
    bottomRightX: 550,
    sleeperYs: [455, 473, 495, 522, 555, 594],
    sleeperTopWidth: 3,
    sleeperBottomWidth: 9,
    railWidth: 5,
  },
  obstacle: { count: 3, minSize: 16, maxSize: 24, margin: 35, minY: -220, maxY: -20 },
  trainScale: 0.62,
  train: {
    boiler: { x: 350, y: 360, width: 100, height: 155 },
    boilerFront: { x: 400, y: 360, radiusX: 50, radiusY: 24 },
    cab: { x: 315, y: 475, width: 170, height: 82 },
    cabRoof: { x: 305, y: 465, width: 190, height: 24 },
    windows: [
      { x: 339, y: 491, width: 48, height: 36 },
      { x: 413, y: 491, width: 48, height: 36 },
    ],
    chimney: { x: 400, y: 340, radius: 18 },
    wheels: [
      { x: 320, y: 422, radius: 25 },
      { x: 480, y: 422, radius: 25 },
      { x: 320, y: 478, radius: 25 },
      { x: 480, y: 478, radius: 25 },
    ],
    wheelCenters: [
      { x: 320, y: 422, radius: 10 },
      { x: 480, y: 422, radius: 10 },
      { x: 320, y: 478, radius: 10 },
      { x: 480, y: 478, radius: 10 },
    ],
    bufferBeam: { x: 300, y: 552, width: 200, height: 18 },
    coupler: { x: 385, y: 570, width: 30, height: 18 },
  },
};

// 두 값 사이의 무작위 숫자를 만드는 함수입니다.
const randomBetween = (min, max) => min + Math.random() * (max - min);

// 떨어지는 적의 개수와 크기를 코드 위쪽에서 관리합니다.
const enemyCount = 3;
const enemyMinSize = 16;
const enemyMaxSize = 24;

// 각각의 위치와 속도가 다른 적 객체를 배열로 관리합니다.
const enemies = Array.from({ length: enemyCount }, (_, index) => {
  return {
    x: [130, 400, 670][index] || randomBetween(layout.obstacle.margin, layout.canvas.width - layout.obstacle.margin),
    y: -80 - index * 120,
    speed: 0.8 + index * 0.3,
    size: randomBetween(enemyMinSize, enemyMaxSize),
  };
});

// ===== ④ 함수들 =====
// 두 사각형이 가로와 세로로 모두 겹치는지 확인하는 충돌 판정 함수입니다.
function checkCollision(rectA, rectB) {
  return (
    rectA.x < rectB.x + rectB.width
    && rectA.x + rectA.width > rectB.x
    && rectA.y < rectB.y + rectB.height
    && rectA.y + rectA.height > rectB.y
  );
}

// 열차가 화면에 그려지는 위치와 같은 사각형 판정 영역을 만듭니다.
function getPlayerHitbox() {
  const width = 112;
  const height = 140;

  return {
    x: player.x - width / 2,
    y: 427,
    width,
    height,
  };
}

// 원 모양의 적을 감싸는 사각형 판정 영역을 만듭니다.
function getEnemyHitbox(enemy) {
  return {
    x: enemy.x - enemy.size,
    y: enemy.y - enemy.size,
    width: enemy.size * 2,
    height: enemy.size * 2,
  };
}

// 판정 사각형의 빨간 테두리를 그립니다.
function drawHitboxes() {
  if (!showDebug || !showHitbox) {
    return;
  }

  ctx.strokeStyle = "#ff0000";
  ctx.lineWidth = 2;

  const playerHitbox = getPlayerHitbox();
  ctx.strokeRect(playerHitbox.x, playerHitbox.y, playerHitbox.width, playerHitbox.height);

  for (const enemy of enemies) {
    const enemyHitbox = getEnemyHitbox(enemy);
    ctx.strokeRect(enemyHitbox.x, enemyHitbox.y, enemyHitbox.width, enemyHitbox.height);
  }
}

// 어두운 화산 하늘과 용암빛 산, 불씨가 있는 배경을 그립니다.
function drawBackground() {
  const skyGradient = ctx.createLinearGradient(0, 0, 0, layout.background.horizonY); // 위쪽은 어둡고 지평선은 붉게 빛나는 그라데이션을 만듭니다.
  skyGradient.addColorStop(0, "#100d1c"); // 하늘 위쪽을 밤처럼 짙은 남보라색으로 설정합니다.
  skyGradient.addColorStop(0.58, "#351326"); // 하늘 가운데를 어두운 자주색으로 설정합니다.
  skyGradient.addColorStop(1, "#b63818"); // 지평선을 용암처럼 붉은 주황색으로 설정합니다.
  ctx.fillStyle = skyGradient; // 만든 하늘 그라데이션을 배경색으로 사용합니다.
  ctx.fillRect(layout.sky.x, layout.sky.y, layout.sky.width, layout.sky.height); // 화면 전체에 어두운 배경을 그립니다.

  const glow = ctx.createRadialGradient(400, layout.background.horizonY, 10, 400, layout.background.horizonY, 330); // 지평선의 용암빛 광채를 만듭니다.
  glow.addColorStop(0, "rgba(255, 102, 20, 0.55)"); // 광채 중심을 밝은 주황색으로 설정합니다.
  glow.addColorStop(1, "rgba(255, 50, 10, 0)"); // 가장자리는 투명하게 사라지게 합니다.
  ctx.fillStyle = glow; // 용암빛 광채를 배경에 올립니다.
  ctx.fillRect(0, 120, layout.canvas.width, 420); // 지평선 주변에 광채를 그립니다.

  ctx.fillStyle = "#1b1018"; // 멀리 있는 산의 색을 어둡게 지정합니다.
  ctx.beginPath(); // 화산 능선 모양을 그리기 시작합니다.
  ctx.moveTo(0, layout.background.ridgePoints[1]); // 왼쪽 산 능선의 시작점으로 이동합니다.
  for (let i = 2; i < layout.background.ridgePoints.length; i += 2) { // 설정된 점들을 연결해 산 능선을 만듭니다.
    ctx.lineTo(layout.background.ridgePoints[i], layout.background.ridgePoints[i + 1]); // 산의 다음 꼭짓점을 추가합니다.
  }
  ctx.lineTo(layout.canvas.width, layout.canvas.height); // 능선 아래를 화면 오른쪽 아래까지 잇습니다.
  ctx.lineTo(0, layout.canvas.height); // 산의 바닥을 화면 왼쪽 아래까지 잇습니다.
  ctx.closePath(); // 화산 능선 영역을 닫습니다.
  ctx.fill(); // 짙은 실루엣으로 화산 능선을 채웁니다.

  ctx.fillStyle = "#302027"; // 전경 바닥을 어두운 화산재 색으로 지정합니다.
  ctx.fillRect(layout.ground.x, layout.ground.y, layout.ground.width, layout.ground.height); // 화면 아래에 화산재 바닥을 그립니다.
  ctx.strokeStyle = "#ff5a18"; // 용암 균열의 색을 선명한 주황색으로 지정합니다.
  ctx.lineWidth = 4; // 용암 균열의 두께를 설정합니다.
  for (const [startX, startY, bendX, endX] of [[20, 570, 70, 125], [680, 590, 735, 780], [115, 465, 145, 190], [625, 470, 660, 710]]) { // 바닥 가장자리에 용암 균열을 몇 개 그립니다.
    ctx.beginPath(); // 용암 균열 선을 그리기 시작합니다.
    ctx.moveTo(startX, startY); // 균열의 시작점으로 이동합니다.
    ctx.lineTo(bendX, startY - 18); // 균열을 비스듬히 꺾습니다.
    ctx.lineTo(endX, startY + 8); // 균열을 다시 꺾어 갈라진 모양을 만듭니다.
    ctx.stroke(); // 빛나는 용암 균열을 그립니다.
  }

  for (const ember of layout.background.embers) { // 배경에 흩어진 작은 불씨를 하나씩 그립니다.
    ctx.fillStyle = `rgba(255, ${Math.round(90 + ember.alpha * 100)}, 35, ${ember.alpha})`; // 불씨마다 주황빛과 투명도를 다르게 설정합니다.
    ctx.beginPath(); // 작은 불씨 원을 그리기 시작합니다.
    ctx.arc(ember.x, ember.y, ember.radius, 0, Math.PI * 2); // 불씨 하나를 원으로 만듭니다.
    ctx.fill(); // 불씨를 빛나는 색으로 채웁니다.
  }
}

// 화면 위쪽에 게임 제목, 목숨, 조작 방법을 표시합니다.
function drawInformation() {
  ctx.fillStyle = "#fff1d2"; // 제목과 설명의 색을 밝은 크림색으로 지정합니다.
  ctx.font = layout.title.font; // 제목의 글꼴과 크기를 설정합니다.
  ctx.fillText(layout.title.text, layout.title.x, layout.title.y); // 설정한 위치에 게임 제목을 씁니다.
  ctx.font = layout.description.font; // 설명의 글꼴과 크기를 설정합니다.
  ctx.fillText(layout.description.text, layout.description.x, layout.description.y); // 제목 아래에 게임 설명을 씁니다.

  // 살아남은 시간을 점수로 계산해 왼쪽 위에 표시합니다.
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(`점수: ${score}`, 32, 115);
  ctx.font = "16px sans-serif";
  ctx.fillText(`최고 점수: ${bestScore}`, 32, 138);

  ctx.fillStyle = "#fff1d2"; // 목숨과 조작 안내의 색을 밝은 크림색으로 지정합니다.
  ctx.font = layout.lives.font; // 목숨 표시의 글꼴과 크기를 설정합니다.
  ctx.fillText(layout.lives.text, layout.lives.x, layout.lives.y); // 시작할 때 목숨이 3개임을 표시합니다.
  ctx.font = layout.controls.font; // 조작 안내의 글꼴과 크기를 설정합니다.
  ctx.fillText(layout.controls.text, layout.controls.x, layout.controls.y); // 방향키 조작 방법을 씁니다.
}

// 게임 상태를 확인할 수 있도록 작은 디버그 정보를 화면에 표시합니다.
function drawDebugInfo() {
  if (!showDebug) {
    return;
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(12, 130, 210, 82);

  ctx.fillStyle = "#ffffff";
  ctx.font = "14px monospace";
  ctx.fillText(`player x: ${Math.round(player.x)}`, 24, 152);
  ctx.fillText(`player y: ${Math.round(player.y)}`, 24, 172);
  ctx.fillText(`적 개수: ${enemies.length}`, 24, 192);
  ctx.fillText(`gameState: ${gameState} / 점수: ${score}`, 24, 212);
}

// 화면 아래쪽에 열차가 지나가는 느낌만 나도록 작고 은은한 선로를 그립니다.
function drawTrack() {
  const trackXAt = (topX, bottomX, y) => { // 선로가 높이에 따라 어디에 있는지 계산합니다.
    const progress = (y - layout.track.horizonY) / (layout.canvas.height - layout.track.horizonY); // 위쪽에서 아래쪽까지의 진행 비율을 구합니다.
    return topX + (bottomX - topX) * progress; // 선로의 현재 가로 위치를 계산합니다.
  };

  ctx.fillStyle = "#686868"; // 선로 바닥의 색을 회색으로 지정합니다.
  ctx.beginPath(); // 선로 바닥 영역을 그리기 시작합니다.
  ctx.moveTo(layout.track.topLeftX, layout.track.horizonY); // 선로 바닥의 위쪽 왼쪽 점으로 이동합니다.
  ctx.lineTo(layout.track.topRightX, layout.track.horizonY); // 선로 바닥의 위쪽 오른쪽 점을 추가합니다.
  ctx.lineTo(layout.track.bottomRightX, layout.canvas.height); // 선로 바닥의 아래쪽 오른쪽 점을 추가합니다.
  ctx.lineTo(layout.track.bottomLeftX, layout.canvas.height); // 선로 바닥의 아래쪽 왼쪽 점을 추가합니다.
  ctx.closePath(); // 선로 바닥의 모양을 닫습니다.
  ctx.fill(); // 작고 좁은 선로 바닥을 회색으로 채웁니다.

  ctx.fillStyle = "#514a43"; // 침목의 색을 어두운 갈색으로 지정합니다.
  for (const y of layout.track.sleeperYs) { // 침목을 위쪽부터 아래쪽까지 배치합니다.
    const progress = (y - layout.track.horizonY) / (layout.canvas.height - layout.track.horizonY); // 위치에 따른 원근 비율을 구합니다.
    const left = trackXAt(layout.track.topLeftX, layout.track.bottomLeftX, y); // 침목 왼쪽 끝의 위치를 계산합니다.
    const right = trackXAt(layout.track.topRightX, layout.track.bottomRightX, y); // 침목 오른쪽 끝의 위치를 계산합니다.
    const thickness = layout.track.sleeperTopWidth + (layout.track.sleeperBottomWidth - layout.track.sleeperTopWidth) * progress; // 아래쪽 침목일수록 두껍게 만듭니다.
    ctx.fillRect(left, y, right - left, thickness); // 원근에 맞춘 침목을 그립니다.
  }

  ctx.strokeStyle = "#c8c3b9"; // 레일의 색을 은은한 금속색으로 지정합니다.
  ctx.lineWidth = layout.track.railWidth; // 레일을 얇게 설정합니다.
  for (const [topX, bottomX] of [
    [layout.track.topLeftX + 7, layout.track.bottomLeftX + 35],
    [layout.track.topRightX - 7, layout.track.bottomRightX - 35],
  ]) { // 왼쪽 레일과 오른쪽 레일을 각각 그립니다.
    ctx.beginPath(); // 레일 선을 그리기 시작합니다.
    ctx.moveTo(topX, layout.track.horizonY); // 레일의 위쪽 끝으로 이동합니다.
    ctx.lineTo(bottomX, layout.canvas.height); // 레일을 아래쪽 끝까지 연장합니다.
    ctx.stroke(); // 얇은 레일을 그립니다.
  }
}

// 적 배열의 모든 객체를 화면에 그립니다.
function drawEnemies() {
  for (const enemy of enemies) {
    ctx.fillStyle = "#9f2d20"; // 적의 기본 색을 어두운 붉은색으로 지정합니다.
    ctx.beginPath(); // 둥근 바위 모양을 그리기 시작합니다.
    ctx.arc(enemy.x, enemy.y, enemy.size, 0, Math.PI * 2); // 적 하나를 원으로 만듭니다.
    ctx.fill(); // 적의 기본 모양을 채웁니다.

    ctx.fillStyle = "#ff9b42"; // 적 표면의 밝은 부분을 용암빛 주황색으로 지정합니다.
    ctx.beginPath(); // 적 표면의 밝은 부분을 그리기 시작합니다.
    ctx.arc(enemy.x - enemy.size * 0.25, enemy.y - enemy.size * 0.25, enemy.size * 0.3, 0, Math.PI * 2);
    ctx.fill(); // 적 표면의 밝은 부분을 채웁니다.
  }
}

// 화면 아래 중앙에 앞쪽을 향한 기관차를 그립니다.
function drawTrain() {
  ctx.save(); // 열차에만 크기 조절을 적용하도록 현재 그리기 상태를 저장합니다.
  ctx.translate(player.x - 400, 0); // 열차를 가로 위치만큼 이동합니다.
  ctx.translate(400, 570); // 화면 아래 중앙을 크기 조절의 기준점으로 옮깁니다.
  ctx.scale(layout.trainScale, layout.trainScale); // 열차를 원래 크기의 62%로 줄입니다.
  ctx.translate(-400, -570); // 그리기 기준점을 원래 좌표로 되돌립니다.

  ctx.fillStyle = "#163b70"; // 기관차 보일러의 색을 짙은 파란색으로 지정합니다.
  ctx.fillRect(layout.train.boiler.x, layout.train.boiler.y, layout.train.boiler.width, layout.train.boiler.height); // 세로로 긴 보일러를 그립니다.
  ctx.beginPath(); // 보일러 앞쪽의 둥근 끝부분을 그리기 시작합니다.
  ctx.ellipse(
    layout.train.boilerFront.x,
    layout.train.boilerFront.y,
    layout.train.boilerFront.radiusX,
    layout.train.boilerFront.radiusY,
    0,
    0,
    Math.PI * 2,
  ); // 위쪽을 향한 보일러의 둥근 앞부분을 만듭니다.
  ctx.fill(); // 보일러 앞부분을 채웁니다.

  ctx.fillStyle = "#222"; // 굴뚝 안쪽과 바퀴의 색을 짙은 회색으로 지정합니다.
  ctx.beginPath(); // 보일러 앞쪽 굴뚝을 그리기 시작합니다.
  ctx.arc(layout.train.chimney.x, layout.train.chimney.y, layout.train.chimney.radius, 0, Math.PI * 2); // 둥근 굴뚝 입구를 만듭니다.
  ctx.fill(); // 굴뚝 입구를 채웁니다.
  for (const wheel of layout.train.wheels) { // 기관차 양옆의 구동 바퀴를 하나씩 그립니다.
    ctx.beginPath(); // 바퀴를 그리기 시작합니다.
    ctx.arc(wheel.x, wheel.y, wheel.radius, 0, Math.PI * 2); // 구동 바퀴 하나를 원으로 만듭니다.
    ctx.fill(); // 바퀴를 짙은 회색으로 채웁니다.
  }
  ctx.fillStyle = "#aaa"; // 바퀴 중심의 색을 밝은 회색으로 지정합니다.
  for (const center of layout.train.wheelCenters) { // 바퀴 중심 장식을 하나씩 그립니다.
    ctx.beginPath(); // 바퀴 중심 원을 그리기 시작합니다.
    ctx.arc(center.x, center.y, center.radius, 0, Math.PI * 2); // 바퀴 중심의 둥근 모양을 만듭니다.
    ctx.fill(); // 바퀴 중심을 밝은 회색으로 채웁니다.
  }

  ctx.fillStyle = "#24569a"; // 운전실의 색을 파란색으로 지정합니다.
  ctx.fillRect(layout.train.cab.x, layout.train.cab.y, layout.train.cab.width, layout.train.cab.height); // 기관차 뒤쪽 운전실을 그립니다.
  ctx.fillStyle = "#10294a"; // 운전실 지붕의 색을 더 어둡게 지정합니다.
  ctx.fillRect(layout.train.cabRoof.x, layout.train.cabRoof.y, layout.train.cabRoof.width, layout.train.cabRoof.height); // 운전실 위에 지붕을 그립니다.
  ctx.fillStyle = "#bfeeff"; // 운전실 창문의 색을 밝은 하늘색으로 지정합니다.
  for (const window of layout.train.windows) { // 운전실 창문을 하나씩 그립니다.
    ctx.fillRect(window.x, window.y, window.width, window.height); // 창문 하나를 그립니다.
  }

  ctx.fillStyle = "#aeb6bf"; // 열차 뒤쪽 완충기의 색을 금속색으로 지정합니다.
  ctx.fillRect(layout.train.bufferBeam.x, layout.train.bufferBeam.y, layout.train.bufferBeam.width, layout.train.bufferBeam.height); // 열차 뒤쪽 완충기를 그립니다.
  ctx.fillStyle = "#333"; // 연결기의 색을 짙은 회색으로 지정합니다.
  ctx.fillRect(layout.train.coupler.x, layout.train.coupler.y, layout.train.coupler.width, layout.train.coupler.height); // 열차 뒤쪽 중앙에 연결기를 그립니다.
  ctx.restore(); // 열차 크기 조절을 끝내고 원래 그리기 상태로 되돌립니다.
}

// 배경, 선로, 장애물, 열차를 순서대로 다시 그립니다.
function draw() {
  drawBackground(); // 하늘, 땅, 구름을 그립니다.
  drawTrack(); // 열차가 지나가는 느낌의 선로를 그립니다.
  drawEnemies(); // 화면 위에서 떨어지는 적들을 모두 그립니다.
  drawTrain(); // 화면 아래쪽의 기관차를 그립니다.
  drawInformation(); // 제목과 목숨, 조작 안내를 마지막에 표시합니다.
  drawDebugInfo(); // 플레이어와 게임 상태를 확인하는 디버그 정보를 표시합니다.

  // 음소거 상태를 화면 오른쪽 아래에 작게 표시합니다.
  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(650, 555, 138, 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = "14px sans-serif";
  ctx.fillText(isMuted ? "소리: 꺼짐 (M)" : "소리: 켜짐 (M)", 658, 576);
}

// 게임을 처음 상태로 되돌립니다.
function resetGame() {
  gameState = "playing";
  startTime = Date.now();
  score = 0;
  lastPointScore = 0;
  isNewRecord = false;
  nextDifficultyTime = 10;

  // 열차와 누른 키 상태를 처음 위치로 되돌립니다.
  player.x = 400;
  keys.ArrowLeft = false;
  keys.ArrowRight = false;
  keys[" "] = false;

  // 적도 처음 개수와 위치, 속도로 되돌립니다.
  enemies.length = enemyCount;
  for (let index = 0; index < enemies.length; index += 1) {
    enemies[index].x = [130, 400, 670][index] || randomBetween(layout.obstacle.margin, layout.canvas.width - layout.obstacle.margin);
    enemies[index].y = -80 - index * 120;
    enemies[index].speed = 0.8 + index * 0.3;
  }
}

// 시작 화면에 게임 제목과 조작 안내를 표시합니다.
function drawStartScreen() {
  ctx.fillStyle = "rgba(16, 13, 28, 0.92)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#fff1d2";
  ctx.textAlign = "center";
  ctx.font = "bold 52px sans-serif";
  ctx.fillText("무한열차", canvas.width / 2, 235);

  ctx.font = "22px sans-serif";
  ctx.fillText("용암 장애물을 피하며 최대한 오래 달려 보세요", canvas.width / 2, 290);

  ctx.font = "20px sans-serif";
  ctx.fillText("← → 방향키로 열차를 이동", canvas.width / 2, 330);

  ctx.fillStyle = "#ffffff";
  ctx.font = "18px sans-serif";
  const blinkVisible = Math.floor(Date.now() / 500) % 2 === 0;
  if (blinkVisible) {
    ctx.fillText("아무 키나 눌러 시작", canvas.width / 2, 390);
  }

  ctx.textAlign = "left";
}

// 게임 오버 화면에 최종 점수와 재시작 안내를 그립니다.
function drawGameOver() {
  ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "bold 52px sans-serif";
  ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 40);

  ctx.font = "bold 26px sans-serif";
  ctx.fillText(`최종 점수: ${score}`, canvas.width / 2, canvas.height / 2 + 10);
  ctx.fillText(`최고 점수: ${bestScore}`, canvas.width / 2, canvas.height / 2 + 42);

  if (isNewRecord) {
    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("신기록!", canvas.width / 2, canvas.height / 2 - 82);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = "18px sans-serif";
  ctx.fillText("R 키를 눌러 다시 시작", canvas.width / 2, canvas.height / 2 + 48);

  ctx.textAlign = "left";
}

// ===== ⑤ 게임 루프 =====
function gameLoop() {
  // 지우기
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 계산
  if (gameState === "playing") {
    // Date.now를 사용해 프레임 수와 관계없이 살아남은 시간을 점수로 계산합니다.
    const nextScore = Math.floor((Date.now() - startTime) / 1000);
    if (nextScore > score) {
      playSound(pointSound);
    }
    score = nextScore;
    lastPointScore = score;

    // 10초마다 속도를 조금 올리고 다음 상승 시점만 한 번 미룹니다.
    if (score >= nextDifficultyTime) {
      for (const enemy of enemies) {
        enemy.speed = Math.min(enemy.speed + difficultySpeedIncrease, difficultyMaxSpeed);
      }

      // 적 개수는 속도 상한과 별도로 최대 6개까지 20초마다 하나씩 늘립니다.
      if (enemies.length < difficultyMaxCount && score % 20 === 0) {
        const index = enemies.length;
        enemies.push({
          x: randomBetween(layout.obstacle.margin, layout.canvas.width - layout.obstacle.margin),
          y: -80 - index * 80,
          speed: Math.min(0.8 + index * 0.15, difficultyMaxSpeed),
          size: randomBetween(enemyMinSize, enemyMaxSize),
        });
      }

      nextDifficultyTime += difficultyInterval;
    }

    for (const enemy of enemies) {
      enemy.y += enemy.speed;

      // 화면 아래로 벗어난 적을 위쪽의 랜덤한 가로 위치로 다시 보냅니다.
      if (enemy.y - enemy.size > canvas.height) {
        enemy.y = randomBetween(-220, -40);
        enemy.x = randomBetween(layout.obstacle.margin, layout.canvas.width - layout.obstacle.margin);
      }
    }

    // keys 객체를 보고 플레이어를 매끄럽게 이동합니다.
    if (keys.ArrowLeft) {
      player.x -= player.speed;
    }
    if (keys.ArrowRight) {
      player.x += player.speed;
    }

    // 열차가 화면 좌우 벽 밖으로 나가지 않게 막습니다.
    const trainLeft = player.x - player.width / 2;
    const trainRight = player.x + player.width / 2;

    if (trainLeft < 0) {
      player.x = player.width / 2;
    }
    if (trainRight > canvas.width) {
      player.x = canvas.width - player.width / 2;
    }

    // 적 배열의 모든 판정 영역과 열차 판정 영역이 겹치는지 확인합니다.
    const playerHitbox = getPlayerHitbox();
    for (const enemy of enemies) {
      if (checkCollision(playerHitbox, getEnemyHitbox(enemy))) {
        playSound(hitSound);

        // 지금 점수가 기존 최고 점수보다 높을 때만 저장하고 신기록 표시를 켭니다.
        if (score > bestScore) {
          bestScore = score;
          isNewRecord = true;
          localStorage.setItem("bestScore", String(bestScore));
        }

        gameState = "gameover";
        break;
      }
    }
  }

  // 그리기
  draw();

  if (gameState === "start") {
    drawStartScreen();
  } else if (gameState === "playing") {
    drawHitboxes();
  } else {
    drawGameOver();
  }

  requestAnimationFrame(gameLoop);
}

// ===== ⑥ 시동 =====
// 처음에는 시작 화면을 띄우고 게임 계산은 시작 전까지 멈춥니다.
startTime = Date.now();
score = 0;
requestAnimationFrame(gameLoop);
