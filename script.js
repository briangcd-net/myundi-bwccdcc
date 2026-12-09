const GAS_API_URL = "https://script.google.com/macros/s/AKfycbx41rjtoMbMRAgUwqAQm-H4WALP14mjDEXrD4L1O6-Pk7CcTJFmvfHjRLBjuZ2D6awx/exec";

let currentVoterCode = null;
let currentActiveSessionId = null;
let currentActiveSessionSignature = null;
let selectedChartJawatanId = null;
let adminDataCache = null;
let pollInterval = null;

async function apiGet(params) {
  const url = new URL(GAS_API_URL);
  Object.keys(params).forEach(key => url.searchParams.append(key, params[key]));
  const response = await fetch(url.toString());
  if (!response.ok) throw new Error("Ralat rangkaian pelayan.");
  return await response.json();
}

async function apiPost(payload) {
  const response = await fetch(GAS_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error("Ralat rangkaian pelayan.");
  return await response.json();
}

// --- NAVIGASI MOD ---
function switchMode(mode) {
  const isVoter = mode === 'voter';
  document.getElementById('voterSection').classList.toggle('hidden', !isVoter);
  document.getElementById('adminSection').classList.toggle('hidden', isVoter);

  const btnVoter = document.getElementById('btnModeVoter');
  const btnAdmin = document.getElementById('btnModeAdmin');

  if (isVoter) {
    btnVoter.className = 'py-2 px-3 rounded-lg text-xs sm:text-sm font-bold bg-white text-indigo-900 shadow-sm transition';
    btnAdmin.className = 'py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold text-indigo-100 hover:bg-indigo-800/70 transition';
    startVoterPolling();
  } else {
    btnAdmin.className = 'py-2 px-3 rounded-lg text-xs sm:text-sm font-bold bg-white text-indigo-900 shadow-sm transition';
    btnVoter.className = 'py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold text-indigo-100 hover:bg-indigo-800/70 transition';
    loadAdminData();
    startAdminPolling();
  }
}

// --- LOGIK PERWAKILAN ---
async function loginVoter() {
  const kod = document.getElementById('inputKodUnik').value.trim();
  const errEl = document.getElementById('voterErrorMsg');
  const btn = document.getElementById('btnLoginVoter');

  if (kod.length !== 4) {
    errEl.textContent = 'Sila masukkan 4 digit nombor.';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  btn.disabled = true;
  btn.textContent = 'Menyemak...';

  try {
    const res = await apiGet({ action: 'getVoterState', kodUnik: kod });
    btn.disabled = false;
    btn.textContent = 'Sahkan Kod Unik';

    if (res.error) {
      errEl.textContent = res.error;
      errEl.classList.remove('hidden');
      return;
    }

    currentVoterCode = kod;
    document.getElementById('voterLoginCard').classList.add('hidden');
    document.getElementById('voterBallotCard').classList.remove('hidden');
    document.getElementById('voterDisplayName').textContent = `${res.voter.nama} (Kod: ${res.voter.kod})`;
    renderVoterScreen(res);
    startVoterPolling();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Sahkan Kod Unik';
    alert('Ralat sambungan: ' + err.message);
  }
}

function logoutVoter() {
  currentVoterCode = null;
  currentActiveSessionId = null;
  currentActiveSessionSignature = null;
  clearInterval(pollInterval);
  document.getElementById('inputKodUnik').value = '';
  document.getElementById('voterLoginCard').classList.remove('hidden');
  document.getElementById('voterBallotCard').classList.add('hidden');
}

function startVoterPolling() {
  clearInterval(pollInterval);
  pollInterval = setInterval(async () => {
    if (!currentVoterCode) return;
    try {
      const res = await apiGet({ action: 'getVoterState', kodUnik: currentVoterCode });
      renderVoterScreen(res);
    } catch (e) {
      console.error('Ralat polling perwakilan:', e);
    }
  }, 3500);
}

function renderVoterScreen(res) {
  if (!res || !res.voter) return;
  const waitEl = document.getElementById('voterWaitingState');
  const ballotEl = document.getElementById('voterActiveBallot');
  const votedEl = document.getElementById('voterVotedState');

  if (!res.activeSession) {
    currentActiveSessionId = null;
    currentActiveSessionSignature = null;
    waitEl.classList.remove('hidden');
    ballotEl.classList.add('hidden');
    votedEl.classList.add('hidden');
    return;
  }

  if (res.voter.sudahUndiSesiIni) {
    waitEl.classList.add('hidden');
    ballotEl.classList.add('hidden');
    votedEl.classList.remove('hidden');
    return;
  }

  waitEl.classList.add('hidden');
  votedEl.classList.add('hidden');
  ballotEl.classList.remove('hidden');

  const signature = res.activeSession.id + '|' + res.activeSession.jawatan + '|' + res.activeSession.calon.map(c => c.nama).join(',');
  if (currentActiveSessionSignature !== signature) {
    currentActiveSessionId = res.activeSession.id;
    currentActiveSessionSignature = signature;
    document.getElementById('ballotCategoryBadge').textContent = res.activeSession.kategori;
    document.getElementById('ballotPositionTitle').textContent = res.activeSession.jawatan;
    
    const candidatesHtml = res.activeSession.calon.map(c => {
      const subInfo = (c.pencadang || c.penyokong)
        ? `<span class="block text-xs text-slate-500 font-normal mt-0.5">Pencadang: ${c.pencadang || '-'} • Penyokong: ${c.penyokong || '-'}</span>`
        : '';
      return `
        <label class="flex items-start p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-indigo-50 transition">
          <input type="radio" name="calonPilihan" value="${c.nama}" class="w-5 h-5 mt-0.5 text-indigo-600">
          <div class="ml-3">
            <span class="block font-semibold text-slate-800">${c.nama}</span>
            ${subInfo}
          </div>
        </label>
      `;
    }).join('');

    const abstainHtml = `
      <div class="pt-2 mt-2 border-t border-dashed border-slate-200">
        <label class="flex items-start p-3.5 border border-slate-200 bg-slate-50/80 rounded-xl cursor-pointer hover:bg-slate-100 transition">
          <input type="radio" name="calonPilihan" value="Berkecuali" class="w-5 h-5 mt-0.5 text-slate-600">
          <div class="ml-3">
            <span class="block font-semibold text-slate-700">Berkecuali</span>
            <span class="block text-xs text-slate-500 font-normal mt-0.5">Tidak memilih mana-mana calon bagi jawatan ini</span>
          </div>
        </label>
      </div>
    `;

    document.getElementById('candidateRadioList').innerHTML = candidatesHtml + abstainHtml;
  }
}

async function castVote() {
  const selected = document.querySelector('input[name="calonPilihan"]:checked');
  if (!selected) {
    alert('Sila pilih seorang calon atau Berkecuali sebelum menghantar undian.');
    return;
  }
  const btn = document.getElementById('btnSubmitVote');
  btn.disabled = true;
  btn.textContent = 'Menghantar Undian...';

  try {
    const res = await apiPost({
      action: 'submitVote',
      kodUnik: currentVoterCode,
      jawatanId: currentActiveSessionId,
      namaCalon: selected.value
    });
    btn.disabled = false;
    btn.textContent = 'Hantar Undian Saya';

    if (res.success) {
      document.getElementById('voterActiveBallot').classList.add('hidden');
      document.getElementById('voterVotedState').classList.remove('hidden');
    } else {
      alert(res.message);
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Hantar Undian Saya';
    alert('Ralat menghantar undian: ' + err.message);
  }
}

// --- LOGIK ADMIN ---
function openAdminModal() {
  document.getElementById('adminAuthModal').classList.remove('hidden');
}
function closeAdminModal() {
  document.getElementById('adminAuthModal').classList.add('hidden');
}

async function submitAdminLogin() {
  const pass = document.getElementById('inputAdminPass').value;
  const btn = document.getElementById('btnSubmitAdminLogin');
  btn.disabled = true;
  btn.textContent = 'Menyemak...';

  try {
    const res = await apiPost({ action: 'verifyAdmin', password: pass });
    btn.disabled = false;
    btn.textContent = 'Masuk';

    if (res.ok) {
      closeAdminModal();
      switchMode('admin');
    } else {
      alert('Kata laluan Admin salah.');
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Masuk';
    alert('Ralat log masuk: ' + err.message);
  }
}

function switchAdminTab(tabName) {
  document.querySelectorAll('.admin-tab-content').forEach(el => el.classList.add('hidden'));
  document.getElementById('tab-' + tabName).classList.remove('hidden');
  document.querySelectorAll('.admin-tab').forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.className = active
      ? 'admin-tab px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white'
      : 'admin-tab px-4 py-2 rounded-lg text-sm font-semibold bg-white text-slate-600 border';
  });
}

function startAdminPolling() {
  clearInterval(pollInterval);
  pollInterval = setInterval(loadAdminData, 4000);
}

async function loadAdminData() {
  try {
    const data = await apiGet({ action: 'getAdminDashboardData' });
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    console.error('Gagal memuat data admin:', err);
  }
}

function renderAdminUI(data) {
  if (!data || !data.jawatanList) return;

  const totalPerwakilan = data.perwakilanList ? data.perwakilanList.length : 0;

  // 1. Senarai Kawalan Sesi
  const sessionHtml = data.jawatanList.map(item => {
    const isAktif = data.aktifId === item.id;
    const kurangCalon = item.calon.length < 2;
    return `
      <div class="p-3 rounded-xl border ${isAktif ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'} flex justify-between items-center gap-2">
        <div>
          <span class="text-[11px] font-bold uppercase text-indigo-600">${item.kategori}</span>
          <p class="font-bold text-sm text-slate-800">${item.jawatan}</p>
          <p class="text-xs text-slate-500">${item.calon.length} calon • ${item.totalUndi} / ${totalPerwakilan} undi masuk</p>
        </div>
        <div class="flex flex-col gap-1 min-w-[95px]">
          <button onclick="changeSession('${item.id}')" ${kurangCalon && !isAktif ? 'disabled title="Perlu sekurang-kurangnya 2 calon"' : ''}
            class="px-3 py-1 rounded-lg text-xs font-bold ${isAktif ? 'bg-emerald-600 text-white' : (kurangCalon ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700')}">
            ${isAktif ? 'Sedang Dibuka' : 'Buka Undian'}
          </button>
          <button onclick="selectChart('${item.id}')" class="px-3 py-1 rounded-lg text-xs bg-slate-100 hover:bg-slate-200 text-slate-700">
            Papar Graf
          </button>
          <button onclick="confirmResetVotes('${item.id}', '${item.jawatan.replace(/'/g, "\\'")}')" 
            class="px-3 py-1 rounded-lg text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 font-semibold">
            Reset Undi
          </button>
        </div>
      </div>
    `;
  }).join('');
  document.getElementById('adminSessionControlList').innerHTML = sessionHtml || '<p class="text-sm text-slate-400">Tiada jawatan didaftarkan lagi.</p>';

  // 2. Papar Graf Keputusan & Peraturan Majoriti Mudah (50% + 1)
  const targetId = selectedChartJawatanId || data.aktifId || (data.jawatanList[0] && data.jawatanList[0].id);
  if (targetId) {
    const target = data.jawatanList.find(j => j.id === targetId);
    if (target) renderChart(target);
  }

  // 3. Kemas kini Dropdown & Kad Senarai Jawatan (Tab 2)
  const selectJawatanEl = document.getElementById('selectTargetJawatan');
  const previousSelection = selectJawatanEl.value;
  
  if (data.jawatanList.length === 0) {
    selectJawatanEl.innerHTML = '<option value="">-- Tiada jawatan didaftarkan --</option>';
  } else {
    selectJawatanEl.innerHTML = data.jawatanList.map(j => 
      `<option value="${j.id}">[${j.kategori}] ${j.jawatan}</option>`
    ).join('');
    if (previousSelection && data.jawatanList.some(j => j.id === previousSelection)) {
      selectJawatanEl.value = previousSelection;
    }
  }

  document.getElementById('registeredJawatanList').innerHTML = data.jawatanList.map(j => {
    const displayList = j.semuaCalon || j.calon;
    return `
      <div class="p-4 border border-slate-200 rounded-xl bg-slate-50/50">
        <div class="flex justify-between items-start mb-2 gap-2">
          <div>
            <span class="text-xs font-bold uppercase text-indigo-600">${j.kategori}</span>
            <h4 class="font-bold text-slate-900 text-base">${j.jawatan}</h4>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs px-2.5 py-1 rounded-full ${displayList.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'} font-semibold">
              ${displayList.length} Calon
            </span>
            <button onclick="removeJawatan('${j.id}', '${j.jawatan.replace(/'/g, "\\'")}')" 
              class="text-xs px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold transition" 
              title="Padam Jawatan">
              Padam
            </button>
          </div>
        </div>
        
        ${displayList.length === 0 
          ? '<p class="text-xs italic text-slate-400">Belum ada calon dimasukkan bagi jawatan ini.</p>'
          : `<div class="space-y-2 mt-3">
              ${displayList.map(c => `
                <div class="flex justify-between items-center bg-white border border-slate-200 px-3.5 py-2.5 rounded-xl">
                  <div>
                    <p class="text-sm font-bold text-slate-800">${c.nama}</p>
                    <p class="text-xs text-slate-500 mt-0.5">
                      Pencadang: <span class="font-medium text-slate-700">${c.pencadang || '-'}</span>  |  
                      Penyokong: <span class="font-medium text-slate-700">${c.penyokong || '-'}</span>
                    </p>
                  </div>
                  <button onclick="deleteCalon('${j.id}', '${c.nama.replace(/'/g, "\\'")}')" 
                    class="text-xs px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold transition" 
                    title="Padam calon">
                    Padam
                  </button>
                </div>
              `).join('')}
            </div>`
        }
      </div>
    `;
  }).join('') || '<p class="text-sm text-slate-400">Sila tambah jawatan di panel sebelah kiri.</p>';

  // 4. Senarai Perwakilan (Tab 3)
  document.getElementById('totalPerwakilanCount').textContent = data.perwakilanList.length;
  document.getElementById('perwakilanTableBody').innerHTML = data.perwakilanList.map(p => `
    <tr>
      <td class="py-2.5 px-3 font-medium text-slate-800">${p.nama}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-indigo-700 text-base">${p.kod}</td>
      <td class="py-2.5 px-3 text-xs text-slate-500">${p.sudahUndi.length} jawatan diundi</td>
      <td class="py-2.5 px-3 text-right no-print">
        <button onclick="removePerwakilan('${p.id}', '${p.kod}', '${p.nama.replace(/'/g, "\\'")}')" 
          class="text-xs px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold transition">
          Padam
        </button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="4" class="py-4 text-center text-sm text-slate-400">Tiada perwakilan didaftarkan lagi.</td></tr>';
}

function selectChart(id) {
  selectedChartJawatanId = id;
  if (adminDataCache) renderAdminUI(adminDataCache);
}

function renderChart(jawatanObj) {
  document.getElementById('chartTitle').textContent = `${jawatanObj.kategori}: ${jawatanObj.jawatan}`;
  
  const candidateResults = jawatanObj.results
    .filter(c => !c.isBerkecuali && c.nama !== 'Berkecuali')
    .sort((a, b) => b.undi - a.undi);
  const abstainResult = jawatanObj.results.find(c => c.isBerkecuali || c.nama === 'Berkecuali');

  const totalUndi = jawatanObj.totalUndi || 0;
  const majorityRequired = totalUndi > 0 ? Math.floor(totalUndi / 2) + 1 : 0;
  const topCandidate = candidateResults.length > 0 ? candidateResults[0] : null;
  const hasSimpleMajority = totalUndi > 0 && topCandidate && topCandidate.undi >= majorityRequired;

  const winnerBanner = document.getElementById('winnerBanner');

  if (totalUndi > 0 && topCandidate) {
    winnerBanner.classList.remove('hidden');

    if (hasSimpleMajority) {
      winnerBanner.className = 'mb-5 p-4 rounded-xl bg-emerald-50 border-2 border-emerald-400 flex flex-wrap items-center justify-between gap-3';
      winnerBanner.innerHTML = `
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-600 text-white mb-1">
            ✓ Dipilih • Majoriti Mudah Tercapai (50%+1 = ${majorityRequired} undi)
          </span>
          <p class="text-xl md:text-2xl font-extrabold text-emerald-950">${topCandidate.nama}</p>
        </div>
        <div class="text-right">
          <span class="text-2xl md:text-3xl font-black text-emerald-700">${topCandidate.undi} / ${totalUndi}</span>
          <span class="text-xs text-emerald-800 block font-semibold">undi (${Math.round((topCandidate.undi / totalUndi) * 100)}%)</span>
        </div>
      `;
    } else {
      winnerBanner.className = 'mb-5 p-4 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-3';
      const topTwo = candidateResults.slice(0, 2);
      const canRunoff = candidateResults.length > 2 && topTwo.length === 2;
      const topTwoJson = JSON.stringify(topTwo.map(c => c.nama)).replace(/"/g, '"');
      const nextRoundNum = (jawatanObj.pusinganSemasa || 1) + 1;

      winnerBanner.innerHTML = `
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-600 text-white mb-1">
              ! Tiada Majoriti Mudah (Perlu sekurang-kurangnya ${majorityRequired} daripada ${totalUndi} undi)
            </span>
            <p class="text-sm font-bold text-amber-950 mt-1">
              2 Calon Undian Tertinggi: 
              <span class="underline">${topTwo.map(c => `${c.nama} (${c.undi})`).join(' & ')}</span>
            </p>
          </div>
        </div>
        ${canRunoff ? `
          <div class="pt-2 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-amber-800">Jika pengundian pusingan ini sudah tamat, teruskan pusingan ke-${nextRoundNum} untuk 2 calon di atas:</p>
            <button onclick="triggerRunoffRound('${jawatanObj.id}', '${jawatanObj.jawatanAsal.replace(/'/g, "\\'")}', ${topTwoJson}, ${nextRoundNum})"
              class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow transition">
              Mulakan Pengundian Pusingan ${nextRoundNum} (2 Calon Tertinggi) →
            </button>
          </div>
        ` : ''}
      `;
    }
  } else {
    winnerBanner.classList.add('hidden');
  }

  const denom = totalUndi || 1;

  const candidateBarsHtml = candidateResults.map((c, index) => {
    const pct = totalUndi > 0 ? Math.round((c.undi / denom) * 100) : 0;
    const isWinner = hasSimpleMajority && index === 0;
    const isTopTwo = !hasSimpleMajority && totalUndi > 0 && index < 2 && c.undi > 0;

    return `
      <div>
        <div class="flex justify-between text-sm font-semibold mb-1">
          <span class="${isWinner ? 'text-emerald-700 font-bold' : (isTopTwo ? 'text-amber-700 font-bold' : 'text-slate-700')}">
            ${c.nama} ${isWinner ? '★ (Dipilih)' : (isTopTwo ? '• (Layak Pusingan Seterusnya)' : '')}
          </span>
          <span>${c.undi} undi (${pct}%)</span>
        </div>
        <div class="w-full bg-slate-100 rounded-full h-5 overflow-hidden">
          <div class="bar-fill h-5 rounded-full ${isWinner ? 'bg-emerald-600' : (isTopTwo ? 'bg-amber-500' : 'bg-indigo-600')}" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');

  let abstainBarHtml = '';
  if (abstainResult) {
    const pct = totalUndi > 0 ? Math.round((abstainResult.undi / denom) * 100) : 0;
    abstainBarHtml = `
      <div class="pt-3 mt-3 border-t border-dashed border-slate-200">
        <div class="flex justify-between text-sm font-semibold mb-1 text-slate-500">
          <span>${abstainResult.nama}</span>
          <span>${abstainResult.undi} undi (${pct}%)</span>
        </div>
        <div class="w-full bg-slate-100 rounded-full h-4 overflow-hidden">
          <div class="bar-fill h-4 rounded-full bg-slate-400" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }

  document.getElementById('resultsBarChart').innerHTML = candidateBarsHtml + abstainBarHtml;
}

// --- PENJANAAN PDF LAPORAN KEPUTUSAN RASMI ---
async function downloadResultsPDF() {
  const btn = document.getElementById('btnDownloadPDF');
  btn.disabled = true;
  btn.textContent = 'Menjana PDF...';

  try {
    // Pastikan data terkini dimuat turun terus dari Google Sheet sebelum jana PDF
    const data = await apiGet({ action: 'getAdminDashboardData' });
    adminDataCache = data;
    renderAdminUI(data);

    if (!data || !data.jawatanList || data.jawatanList.length === 0) {
      alert('Tiada data jawatan atau undian untuk dijana ke PDF.');
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // Tajuk Utama Dokumen
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 27, 75);
    doc.text('LAPORAN RASMI KEPUTUSAN PENGUNDIAN', 14, 18);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Jawatankuasa Majlis Gereja & Majlis Pastoral BWCCDCC Sesi 2027-2028', 14, 24);

    const tarikhCetak = new Date().toLocaleString('ms-MY', {
      dateStyle: 'long',
      timeStyle: 'short'
    });
    const jumlahPerwakilan = data.perwakilanList ? data.perwakilanList.length : 0;
    doc.setFontSize(8.5);
    doc.text(`Tarikh Dijana: ${tarikhCetak}   |   Jumlah Perwakilan Berdaftar: ${jumlahPerwakilan} orang`, 14, 30);

    doc.setDrawColor(203, 213, 225);
    doc.line(14, 33, 196, 33);

    let currentY = 39;

    data.jawatanList.forEach((jawatan, jIdx) => {
      const maxPusingan = jawatan.maxPusingan || 1;
      const roundSummary = jawatan.roundSummary || {};
      const finalRoundData = roundSummary[maxPusingan] || { votes: {}, totalUndi: 0 };
      const finalTotal = finalRoundData.totalUndi || 0;
      const majorityReq = finalTotal > 0 ? Math.floor(finalTotal / 2) + 1 : 0;

      const semuaCalon = jawatan.semuaCalon || jawatan.calon || [];

      // Kenal pasti calon yang terpilih (majoriti mudah 50%+1 pada pusingan terakhir)
      let electedName = null;
      let highestFinalVotes = -1;

      semuaCalon.forEach(c => {
        const isEligibleFinal = maxPusingan === 1 || (c.layakPusingan && c.layakPusingan.includes(maxPusingan));
        if (isEligibleFinal) {
          const v = finalRoundData.votes[c.nama] || 0;
          if (v >= majorityReq && majorityReq > 0 && v > highestFinalVotes) {
            highestFinalVotes = v;
            electedName = c.nama;
          }
        }
      });

      // Susun calon: Calon terpilih di paling atas, diikuti undi tertinggi pusingan akhir, kemudian pusingan 1
      const sortedCalon = [...semuaCalon].sort((a, b) => {
        if (a.nama === electedName) return -1;
        if (b.nama === electedName) return 1;

        const aFinal = finalRoundData.votes[a.nama] || 0;
        const bFinal = finalRoundData.votes[b.nama] || 0;
        if (bFinal !== aFinal) return bFinal - aFinal;

        const aR1 = (roundSummary[1] && roundSummary[1].votes[a.nama]) || 0;
        const bR1 = (roundSummary[1] && roundSummary[1].votes[b.nama]) || 0;
        return bR1 - aR1;
      });

      // Semak ruang halaman sebelum melukis tajuk jawatan
      if (currentY > 250) {
        doc.addPage();
        currentY = 18;
      }

      // Tajuk Jawatan
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const tajukJawatan = `${jIdx + 1}. [${jawatan.kategori}] ${jawatan.jawatanAsal || jawatan.jawatan}`;
      doc.text(tajukJawatan, 14, currentY);
      currentY += 3;

      // Bina kepala jadual (tambah lajur setiap pusingan jika > 1 pusingan)
      const headRow = ['Bil.', 'Nama Calon', 'Pencadang', 'Penyokong'];
      if (maxPusingan === 1) {
        headRow.push('Jumlah Undi');
      } else {
        for (let r = 1; r <= maxPusingan; r++) {
          headRow.push(`Undi Pusingan ${r}`);
        }
      }
      headRow.push('Status');

      // Bina baris calon
      const bodyRows = sortedCalon.map((c, idx) => {
        const isElected = c.nama === electedName;
        const row = [
          String(idx + 1),
          c.nama,
          c.pencadang || '-',
          c.penyokong || '-'
        ];

        if (maxPusingan === 1) {
          const v = (roundSummary[1] && roundSummary[1].votes[c.nama]) || 0;
          row.push(String(v));
        } else {
          for (let r = 1; r <= maxPusingan; r++) {
            const eligibleInRound = r === 1 || (c.layakPusingan && c.layakPusingan.includes(r));
            if (!eligibleInRound) {
              row.push('- (Gugur)');
            } else {
              const v = (roundSummary[r] && roundSummary[r].votes[c.nama]) || 0;
              row.push(String(v));
            }
          }
        }

        row.push(isElected ? 'TERPILIH' : '-');
        return { cells: row, isElected: isElected, isAbstain: false };
      });

      // Tambah baris Berkecuali di bahagian bawah
      const abstainRow = ['', 'Berkecuali', '-', '-'];
      if (maxPusingan === 1) {
        const abst = (roundSummary[1] && roundSummary[1].votes['Berkecuali']) || 0;
        abstainRow.push(String(abst));
      } else {
        for (let r = 1; r <= maxPusingan; r++) {
          const abst = (roundSummary[r] && roundSummary[r].votes['Berkecuali']) || 0;
          abstainRow.push(String(abst));
        }
      }
      abstainRow.push('-');
      bodyRows.push({ cells: abstainRow, isElected: false, isAbstain: true });

      // Tambah baris Jumlah Keseluruhan Undi
      const totalRow = ['', 'JUMLAH UNDI KESELURUHAN', '', ''];
      if (maxPusingan === 1) {
        totalRow.push(String((roundSummary[1] && roundSummary[1].totalUndi) || 0));
      } else {
        for (let r = 1; r <= maxPusingan; r++) {
          totalRow.push(String((roundSummary[r] && roundSummary[r].totalUndi) || 0));
        }
      }
      totalRow.push(electedName ? `Majoriti: ${majorityReq}` : 'Belum Selesai');
      bodyRows.push({ cells: totalRow, isElected: false, isTotal: true });

      doc.autoTable({
        startY: currentY,
        head: [headRow],
        body: bodyRows.map(r => r.cells),
        theme: 'grid',
        margin: { left: 14, right: 14 },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.5,
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2
        },
        headStyles: {
          fillColor: [49, 46, 129],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left'
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10 },
          [headRow.length - 1]: { halign: 'center', cellWidth: 26 }
        },
        didParseCell: function (hookData) {
          if (hookData.section === 'body') {
            const rowMeta = bodyRows[hookData.row.index];
            // Pastikan calon terpilih ditulis dalam huruf tebal (BOLD) dan di atas
            if (rowMeta && rowMeta.isElected) {
              hookData.cell.styles.fontStyle = 'bold';
              hookData.cell.styles.fillColor = [236, 253, 245];
              hookData.cell.styles.textColor = [6, 78, 59];
            } else if (rowMeta && rowMeta.isAbstain) {
              hookData.cell.styles.fontStyle = 'italic';
              hookData.cell.styles.textColor = [100, 116, 139];
            } else if (rowMeta && rowMeta.isTotal) {
              hookData.cell.styles.fontStyle = 'bold';
              hookData.cell.styles.fillColor = [241, 245, 249];
            }

            // Jajarkan lajur angka undi ke tengah
            if (hookData.column.index >= 4 && hookData.column.index < headRow.length - 1) {
              hookData.cell.styles.halign = 'center';
            }
          }
        }
      });

      currentY = doc.lastAutoTable.finalY + 9;
    });

    // Nombor muka surat di bahagian bawah setiap halaman
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text(`Muka Surat ${i} daripada ${pageCount}  •  Sistem MyUndi BWCCDCC`, 14, 290);
    }

    const fileName = `Keputusan_Pengundian_BWCCDCC_${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
  } catch (err) {
    alert('Gagal menjana PDF: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '↓ Muat Turun Keputusan (PDF)';
  }
}

async function triggerRunoffRound(jawatanId, namaJawatan, topTwoNames, nextRoundNum) {
  const msg = `PENGUNDIAN PUSINGAN ${nextRoundNum} (MAJORITI MUDAH)\n\nJawatan: ${namaJawatan}\n2 Calon Layak:\n1. ${topTwoNames[0]}\n2. ${topTwoNames[1]}\n\nRekod undian pusingan sebelumnya disimpan untuk laporan PDF, dan sesi undian Pusingan ${nextRoundNum} akan dibuka kepada semua perwakilan. Teruskan?`;
  if (!confirm(msg)) return;

  try {
    const data = await apiPost({
      action: 'startRunoffRound',
      jawatanId: jawatanId,
      topTwoNames: topTwoNames
    });
    adminDataCache = data;
    renderAdminUI(data);
    alert(`Pengundian Pusingan ${nextRoundNum} bagi "${namaJawatan}" telah dibuka untuk ${topTwoNames[0]} dan ${topTwoNames[1]}.`);
  } catch (err) {
    alert('Gagal memulakan pusingan seterusnya: ' + err.message);
  }
}

async function changeSession(jawatanId) {
  if (adminDataCache && adminDataCache.aktifId && adminDataCache.aktifId !== jawatanId) {
    const activeJawatan = adminDataCache.jawatanList.find(j => j.id === adminDataCache.aktifId);
    if (activeJawatan) {
      const totalPerwakilan = adminDataCache.perwakilanList ? adminDataCache.perwakilanList.length : 0;
      const belumUndi = Math.max(0, totalPerwakilan - activeJawatan.totalUndi);
      const amaran = belumUndi > 0
        ? `Tutup sesi "${activeJawatan.jawatan}"?\n\nNota: Terdapat ${belumUndi} perwakilan yang belum mengundi. Undi mereka akan direkodkan secara automatik sebagai "Berkecuali".`
        : `Tutup sesi "${activeJawatan.jawatan}"? Semua perwakilan telah pun mengundi.`;
      if (!confirm(amaran)) return;
    }
  }

  if (jawatanId) {
    selectedChartJawatanId = jawatanId;
  }

  try {
    const data = await apiPost({ action: 'setActiveSession', jawatanId: jawatanId });
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    alert('Gagal menukar sesi: ' + err.message);
  }
}

async function confirmResetVotes(jawatanId, namaJawatan) {
  if (!confirm(`AMARAN: Semua undian bagi jawatan "${namaJawatan}" (termasuk semua pusingan) akan dipadam menjadi 0 dan perwakilan boleh mengundi semula dari Pusingan 1. Teruskan?`)) return;

  selectedChartJawatanId = jawatanId;
  try {
    const data = await apiPost({ action: 'resetJawatanVotes', jawatanId: jawatanId });
    adminDataCache = data;
    renderAdminUI(data);
    alert(`Undian bagi jawatan "${namaJawatan}" berjaya direset.`);
  } catch (err) {
    alert('Gagal mereset undian: ' + err.message);
  }
}

async function saveNewJawatanOnly() {
  const kat = document.getElementById('inputKategori').value;
  const jaw = document.getElementById('inputNamaJawatan').value.trim();
  if (!jaw) return alert('Sila masukkan nama jawatan.');

  const btn = document.getElementById('btnSaveJawatan');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const data = await apiPost({ action: 'addJawatanOnly', kategori: kat, namaJawatan: jaw });
    btn.disabled = false;
    btn.textContent = '+ Simpan Jawatan';
    document.getElementById('inputNamaJawatan').value = '';
    adminDataCache = data;
    renderAdminUI(data);
    if (data.jawatanList.length > 0) {
      document.getElementById('selectTargetJawatan').value = data.jawatanList[data.jawatanList.length - 1].id;
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = '+ Simpan Jawatan';
    alert('Gagal menyimpan jawatan: ' + err.message);
  }
}

async function saveCalonToJawatan() {
  const jawId = document.getElementById('selectTargetJawatan').value;
  const namaCalon = document.getElementById('inputNamaCalon').value.trim();
  const namaPencadang = document.getElementById('inputNamaPencadang').value.trim();
  const namaPenyokong = document.getElementById('inputNamaPenyokong').value.trim();

  if (!jawId) return alert('Sila cipta dan pilih jawatan terlebih dahulu.');
  if (!namaCalon) return alert('Sila masukkan nama calon.');
  if (!namaPencadang) return alert('Sila masukkan nama pencadang.');
  if (!namaPenyokong) return alert('Sila masukkan nama penyokong.');

  const btn = document.getElementById('btnSaveCalon');
  btn.disabled = true;
  btn.textContent = 'Menyimpan Calon...';

  try {
    const data = await apiPost({
      action: 'addCalonToJawatan',
      jawatanId: jawId,
      namaCalon: namaCalon,
      namaPencadang: namaPencadang,
      namaPenyokong: namaPenyokong
    });
    btn.disabled = false;
    btn.textContent = '+ Tambah Calon ke Jawatan Ini';
    document.getElementById('inputNamaCalon').value = '';
    document.getElementById('inputNamaPencadang').value = '';
    document.getElementById('inputNamaPenyokong').value = '';
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = '+ Tambah Calon ke Jawatan Ini';
    alert('Gagal menyimpan calon: ' + err.message);
  }
}

async function deleteCalon(jawId, namaCalon) {
  if (!confirm(`Padam calon "${namaCalon}" daripada jawatan ini?`)) return;
  try {
    const data = await apiPost({ action: 'removeCalonFromJawatan', jawatanId: jawId, namaCalon: namaCalon });
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    alert('Gagal memadam calon: ' + err.message);
  }
}

async function removeJawatan(jawId, namaJawatan) {
  if (!confirm(`Adakah anda pasti mahu memadam jawatan "${namaJawatan}" beserta semua calon dan rekod undiannya?`)) return;

  try {
    const data = await apiPost({ action: 'deleteJawatan', jawatanId: jawId });
    if (selectedChartJawatanId === jawId) {
      selectedChartJawatanId = null;
      document.getElementById('chartTitle').textContent = 'Pilih Jawatan Untuk Papar Graf';
      document.getElementById('winnerBanner').classList.add('hidden');
      document.getElementById('resultsBarChart').innerHTML = '';
    }
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    alert('Gagal memadam jawatan: ' + err.message);
  }
}

async function registerPerwakilan() {
  const raw = document.getElementById('inputNamaPerwakilan').value.trim();
  if (!raw) return alert('Sila masukkan sekurang-kurangnya satu nama perwakilan.');

  const btn = document.getElementById('btnRegisterPerwakilan');
  btn.disabled = true;
  btn.textContent = 'Menjana Kod...';

  try {
    const data = await apiPost({ action: 'registerPerwakilanBulk', namaBulkStr: raw });
    btn.disabled = false;
    btn.textContent = 'Daftar & Jana Kod 4-Digit';
    document.getElementById('inputNamaPerwakilan').value = '';
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Daftar & Jana Kod 4-Digit';
    alert('Gagal mendaftar perwakilan: ' + err.message);
  }
}

async function removePerwakilan(perwakilanId, kodUnik, namaPerwakilan) {
  if (!confirm(`Adakah anda pasti mahu memadam perwakilan "${namaPerwakilan}" (Kod: ${kodUnik})? Rekod undiannya juga akan dipadam.`)) return;

  try {
    const data = await apiPost({ action: 'deletePerwakilan', perwakilanId: perwakilanId, kodUnik: kodUnik });
    adminDataCache = data;
    renderAdminUI(data);
  } catch (err) {
    alert('Gagal memadam perwakilan: ' + err.message);
  }
}

// --- KAWALAN SKRIN PROJEKTOR ---
function enterProjectorMode() {
  document.getElementById('projectorArea').classList.add('projector-fullscreen');
  document.getElementById('projectorTopBar').classList.remove('hidden');
}

function exitProjectorMode() {
  document.getElementById('projectorArea').classList.remove('projector-fullscreen');
  document.getElementById('projectorTopBar').classList.add('hidden');
}

document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    const area = document.getElementById('projectorArea');
    if (area && area.classList.contains('projector-fullscreen')) {
      exitProjectorMode();
    }
  }
});
