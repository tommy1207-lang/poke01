// 全域變數
let globalZhDict = {};
let currentDraw = [];
let playerPokemon = null;
let opponentPokemon = null;

// 3D 旋轉相關變數
let currentAngle = 0;
let isDragging = false;
let startX = 0;
let previousAngle = 0;

// 【1. 初始化與 GraphQL 預載入】
async function initGame() {
  const drawBtn = document.getElementById('drawBtn');
  
  // 透過 GraphQL 取得語言 ID 為 4 (繁體中文) 或 12 (簡體中文) 的資料
  const query = `
    query {
      pokemon_v2_pokemonspeciesname(where: {language_id: {_in: [4, 12]}}) {
        pokemon_species_id
        name
        language_id
      }
    }
  `;

  try {
    const response = await fetch('https://beta.pokeapi.co/graphql/v1beta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    
    const data = await response.json();
    const names = data.data.pokemon_v2_pokemonspeciesname;
    
    // 存入 Dictionary，若有繁中(4)優先覆蓋
    names.forEach(item => {
      if (!globalZhDict[item.pokemon_species_id] || item.language_id === 4) {
        globalZhDict[item.pokemon_species_id] = item.name;
      }
    });

    drawBtn.innerText = '抽取 5 張';
    drawBtn.disabled = false;
    drawBtn.addEventListener('click', handleDraw);
  } catch (error) {
    console.error("圖鑑下載失敗", error);
    drawBtn.innerText = '載入失敗，請重整';
  }
}

// 綁定載入事件
window.onload = initGame;

// 隨機整數產生器 (1~1025)
const getRandomId = () => Math.floor(Math.random() * 1025) + 1;

// 取得單一隻寶可夢詳細資料
async function fetchPokemonData(id) {
  const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
  const pkmn = await res.json();
  
  const hpStat = pkmn.stats.find(s => s.stat.name === 'hp').base_stat * 3; // HP * 3
  const atkStat = pkmn.stats.find(s => s.stat.name === 'attack').base_stat;
  const types = pkmn.types.map(t => t.type.name);
  
  // 取得高畫質圖片，若無則降級
  const imgUrl = pkmn.sprites.other['official-artwork'].front_default || pkmn.sprites.front_default;

  return {
    id: pkmn.id,
    nameEn: pkmn.name.charAt(0).toUpperCase() + pkmn.name.slice(1),
    nameZh: globalZhDict[pkmn.id] || pkmn.name, // 查表中文
    types: types,
    hp: hpStat,
    maxHp: hpStat,
    attack: atkStat,
    img: imgUrl
  };
}

// 【2. 第一階段：抽卡與 3D 舞台】
async function handleDraw() {
  const drawBtn = document.getElementById('drawBtn');
  drawBtn.disabled = true;
  drawBtn.innerText = '抽卡中...';
  
  document.getElementById('battleScene').classList.add('hidden');
  document.getElementById('carouselScene').style.display = 'flex';
  const carousel = document.getElementById('carousel');
  carousel.innerHTML = ''; // 清空上一輪
  
  currentDraw = [];
  let usedTypes = new Set();
  
  // 確保抽出 5 隻「屬性絕對不重複」的寶可夢
  while (currentDraw.length < 5) {
    let id = getRandomId();
    let tempPkmn = await fetchPokemonData(id);
    
    // 檢查屬性衝突
    let hasConflict = tempPkmn.types.some(t => usedTypes.has(t));
    if (!hasConflict) {
      tempPkmn.types.forEach(t => usedTypes.add(t)); // 記錄已使用的屬性
      currentDraw.push(tempPkmn);
    }
  }

  // 渲染 3D 卡牌
  currentDraw.forEach((pkmn, index) => {
    const card = document.createElement('div');
    card.className = 'card';
    // 5 張卡牌，每張間隔 72 度 (360/5)
    let angle = index * 72;
    card.style.transform = `rotateY(${angle}deg) translateZ(280px)`;
    
    card.innerHTML = `
      <img src="${pkmn.img}" alt="${pkmn.nameEn}" draggable="false">
      <h3>${pkmn.nameZh}</h3>
      <p>${pkmn.nameEn}</p>
      <div class="types">${pkmn.types.join(' / ')}</div>
      <p>⚔️ ATK: ${pkmn.attack}</p>
      <p>❤️ HP: ${pkmn.hp}</p>
      <button class="select-btn" onclick="selectPokemon(${index})">選擇</button>
    `;
    carousel.appendChild(card);
  });

  drawBtn.innerText = '重新抽取';
  drawBtn.disabled = false;
  
  // 初始化 3D 旋轉事件
  initCarouselEvents();
}

// 【跨裝置滑動支援】處理 3D 拖曳
function initCarouselEvents() {
  const carousel = document.getElementById('carousel');
  const scene = document.getElementById('carouselScene');
  
  // 為了避免重複綁定，先移除舊事件 (簡易做法：覆寫 on事件)
  const pointerDown = (x) => {
    isDragging = true;
    startX = x;
    previousAngle = currentAngle;
    carousel.style.transition = 'none'; // 拖曳時取消動畫延遲，更跟手
  };
  
  const pointerMove = (x) => {
    if (!isDragging) return;
    const deltaX = x - startX;
    // 滑動靈敏度調整
    currentAngle = previousAngle + (deltaX * 0.5);
    carousel.style.transform = `rotateY(${currentAngle}deg)`;
  };
  
  const pointerUp = () => {
    isDragging = false;
    carousel.style.transition = 'transform 0.3s ease-out';
  };

  // 電腦滑鼠事件
  scene.onmousedown = (e) => pointerDown(e.clientX);
  window.onmousemove = (e) => pointerMove(e.clientX);
  window.onmouseup = pointerUp;

  // 手機觸控事件
  scene.ontouchstart = (e) => pointerDown(e.touches[0].clientX);
  window.ontouchmove = (e) => pointerMove(e.touches[0].clientX);
  window.ontouchend = pointerUp;
}

// 【3. 第二階段：準備戰鬥】
async function selectPokemon(index) {
  playerPokemon = JSON.parse(JSON.stringify(currentDraw[index])); // 深拷貝
  
  // 隱藏 3D 舞台，顯示戰鬥桌面
  document.getElementById('carouselScene').style.display = 'none';
  const battleScene = document.getElementById('battleScene');
  battleScene.classList.remove('hidden');
  
  // 禁用抽卡按鈕直到戰鬥結束
  document.getElementById('drawBtn').disabled = true;

  // 為對手隨機抽一隻寶可夢
  document.getElementById('battleLog').innerHTML = '<p>對手正在派出寶可夢...</p>';
  opponentPokemon = await fetchPokemonData(getRandomId());
  
  renderBattleUI();
  
  const fightBtn = document.getElementById('startFightBtn');
  fightBtn.style.display = 'block';
  fightBtn.disabled = false;
  fightBtn.onclick = startBattleLogic;
}

function renderBattleUI() {
  // 渲染玩家
  document.getElementById('playerZone').innerHTML = `
    <div class="battle-card">
      <div style="font-weight:bold; color:blue;">【你】</div>
      <img src="${playerPokemon.img}">
      <h3>${playerPokemon.nameZh}</h3>
      <p>ATK: ${playerPokemon.attack}</p>
      <div class="hp-bar-container">
        <div id="playerHpBar" class="hp-bar" style="width:100%;"></div>
      </div>
      <p id="playerHpText">HP: ${playerPokemon.hp} / ${playerPokemon.maxHp}</p>
    </div>
  `;
  
  // 渲染對手
  document.getElementById('opponentZone').innerHTML = `
    <div class="battle-card">
      <div style="font-weight:bold; color:red;">【對手】</div>
      <img src="${opponentPokemon.img}">
      <h3>${opponentPokemon.nameZh}</h3>
      <p>ATK: ${opponentPokemon.attack}</p>
      <div class="hp-bar-container">
        <div id="opponentHpBar" class="hp-bar" style="width:100%;"></div>
      </div>
      <p id="opponentHpText">HP: ${opponentPokemon.hp} / ${opponentPokemon.maxHp}</p>
    </div>
  `;
}

function updateHpUI() {
  // 玩家血條更新
  let pPercent = Math.max(0, (playerPokemon.hp / playerPokemon.maxHp) * 100);
  document.getElementById('playerHpBar').style.width = `${pPercent}%`;
  document.getElementById('playerHpText').innerText = `HP: ${Math.max(0, playerPokemon.hp)} / ${playerPokemon.maxHp}`;
  
  // 對手血條更新
  let oPercent = Math.max(0, (opponentPokemon.hp / opponentPokemon.maxHp) * 100);
  document.getElementById('opponentHpBar').style.width = `${oPercent}%`;
  document.getElementById('opponentHpText').innerText = `HP: ${Math.max(0, opponentPokemon.hp)} / ${opponentPokemon.maxHp}`;
}

// 輔助函數：停頓感製造器
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// 【4. 回合制戰鬥邏輯】
async function startBattleLogic() {
  const fightBtn = document.getElementById('startFightBtn');
  fightBtn.style.display = 'none'; // 隱藏按鈕
  
  const log = document.getElementById('battleLog');
  log.innerHTML = `<p style="color: yellow;">戰鬥開始！${playerPokemon.nameZh} VS ${opponentPokemon.nameZh}</p>`;
  
  await sleep(1000);

  // 持續互毆直到一方倒下
  while (playerPokemon.hp > 0 && opponentPokemon.hp > 0) {
    // 【玩家攻擊】
    // 傷害加入亂數浮動 (80% ~ 120%)
    let dmg1 = Math.floor(playerPokemon.attack * (0.8 + Math.random() * 0.4));
    opponentPokemon.hp -= dmg1;
    log.innerHTML += `<p>🔵 你的 <b>${playerPokemon.nameZh}</b> 攻擊！對手受到 ${dmg1} 點傷害。</p>`;
    updateHpUI();
    log.scrollTop = log.scrollHeight; // 自動捲動到底部
    
    await sleep(800); // 停頓感

    if (opponentPokemon.hp <= 0) {
      log.innerHTML += `<p style="color: #32cd32; font-size: 20px;">🎉 對手的 ${opponentPokemon.nameZh} 倒下了，你贏了！</p>`;
      break;
    }

    // 【對手反擊】
    let dmg2 = Math.floor(opponentPokemon.attack * (0.8 + Math.random() * 0.4));
    playerPokemon.hp -= dmg2;
    log.innerHTML += `<p>🔴 對手的 <b>${opponentPokemon.nameZh}</b> 反擊！你受到 ${dmg2} 點傷害。</p>`;
    updateHpUI();
    log.scrollTop = log.scrollHeight;
    
    await sleep(800);

    if (playerPokemon.hp <= 0) {
      log.innerHTML += `<p style="color: #ff4d4d; font-size: 20px;">💀 你的 ${playerPokemon.nameZh} 倒下了，你輸了...</p>`;
      break;
    }
  }

  // 戰鬥結束，解鎖抽卡按鈕讓玩家可以再玩一局
  document.getElementById('drawBtn').disabled = false;
  log.scrollTop = log.scrollHeight;
}