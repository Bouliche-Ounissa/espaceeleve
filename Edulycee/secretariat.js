const API = 'api/';
let allClasses = [];
let currentElevesList = [];
let parsedExcelRows = [];

const pageTitles = {
    overview: 'Tableau de bord — Secrétariat',
    eleves: 'Gestion des Élèves',
    classes: 'Liste des Classes'
};

function page(id, el) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('page-' + id)?.classList.add('active');
    if (el) el.classList.add('active');
    document.getElementById('pageTitle').textContent = pageTitles[id] || id;
    if (id === 'eleves') loadEleves();
    if (id === 'classes') loadClasses();
}

function toggleTheme() {
    document.body.classList.toggle('light');
    localStorage.setItem('adminTheme', document.body.classList.contains('light') ? 'light' : 'dark');
}
if (localStorage.getItem('adminTheme') === 'light') document.body.classList.add('light');

function toast(msg) {
    const t = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 4000);
}

function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-bg').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); }));

async function api(endpoint, method = 'GET', body = null) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API + endpoint, opts);
    return res.json();
}

async function initSec() {
    const me = await api('me.php');
    if (!me || me.error || (me.role !== 'secretaire' && me.role !== 'directeur')) {
        window.location.href = 'index.html';
        return;
    }
    document.getElementById('secNom').textContent = `${me.prenom} ${me.nom}`;
    document.getElementById('secAvatar').textContent = ((me.prenom?.[0] || '') + (me.nom?.[0] || '')).toUpperCase();
    await loadStats();
}

async function loadStats() {
    const [eleves, classes] = await Promise.all([api('users.php?role=eleve'), api('classes.php')]);
    if (Array.isArray(eleves)) {
        document.getElementById('countEleves').textContent = eleves.length;
    }
    if (Array.isArray(classes)) {
        allClasses = classes;
        document.getElementById('countClasses').textContent = classes.length;
        const s1 = document.getElementById('filtreClasse');
        s1.innerHTML = '<option value="">Toutes les classes</option>' + classes.map(c => `<option value="${c.id}">${c.nom}</option>`).join('');
    }
}

async function loadEleves() {
    const classeId = document.getElementById('filtreClasse')?.value || '';
    const data = await api(`users.php?role=eleve${classeId ? '&classe_id=' + classeId : ''}`);
    if (!Array.isArray(data)) return;
    currentElevesList = data;
    renderEleves(data);
}

function filterElevesLocal() {
    const q = document.getElementById('searchEleve').value.trim().toLowerCase();
    if (!q) { renderEleves(currentElevesList); return; }
    const filtered = currentElevesList.filter(u =>
        `${u.nom} ${u.prenom}`.toLowerCase().includes(q) ||
        (u.numero_inscription || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q)
    );
    renderEleves(filtered);
}

function renderEleves(list) {
    const body = document.getElementById('elevesBody');
    body.innerHTML = list.length === 0
        ? `<div style="padding:22px;text-align:center;color:var(--text3);font-size:13px">Aucun élève trouvé</div>`
        : list.map(u => `<div class="tbl-row" style="grid-template-columns:2fr 1fr 1.5fr 1.5fr 0.8fr 0.8fr">
            <div><div style="font-size:13px;font-weight:600">${u.prenom} ${u.nom}</div></div>
            <div style="font-size:12px;color:var(--text3)">${u.numero_inscription || '—'}</div>
            <div><span class="tag t-blue">${u.classe_nom || '—'}</span></div>
            <div style="font-size:12.5px;color:var(--text2)">${u.username}</div>
            <div><span class="tag ${u.actif ? 't-green' : 't-red'}">${u.actif ? 'Actif' : 'Inactif'}</span></div>
            <div style="display:flex;gap:5px">
                <button class="btn btn-ghost" style="padding:4px 9px;font-size:11.5px" onclick="editEleve(${u.id})">✏️</button>
                <button class="btn btn-danger" style="padding:4px 9px;font-size:11.5px" onclick="deleteEleve(${u.id},'${u.prenom} ${u.nom}')">🗑️</button>
            </div></div>`).join('');
}

function openModalEleve() {
    document.getElementById('modal-user').classList.add('open');
    document.getElementById('modal-user-title').textContent = '🎒 Nouvel Élève';
    ['user-id', 'u-nom', 'u-prenom', 'u-username', 'u-num-insc', 'u-email', 'u-tel', 'u-dob'].forEach(i => document.getElementById(i).value = '');
    document.getElementById('u-classe').innerHTML = '<option value="">— Choisir —</option>' + allClasses.map(c => `<option value="${c.id}">${c.nom}</option>`).join('');
}

async function editEleve(id) {
    const data = await api(`users.php?id=${id}`);
    openModalEleve();
    document.getElementById('user-id').value = data.id;
    document.getElementById('u-nom').value = data.nom;
    document.getElementById('u-prenom').value = data.prenom;
    document.getElementById('u-username').value = data.username;
    document.getElementById('u-email').value = data.email || '';
    document.getElementById('u-tel').value = data.telephone || '';
    document.getElementById('u-num-insc').value = data.numero_inscription || '';
    document.getElementById('u-classe').value = data.classe_id || '';
    document.getElementById('u-dob').value = data.date_naissance || '';
    document.getElementById('modal-user-title').textContent = `✏️ Modifier — ${data.prenom} ${data.nom}`;
}

async function saveEleve() {
    const isEdit = !!document.getElementById('user-id').value;
    const body = {
        role: 'eleve',
        nom: document.getElementById('u-nom').value.trim(),
        prenom: document.getElementById('u-prenom').value.trim(),
        username: document.getElementById('u-username').value.trim(),
        numero_inscription: document.getElementById('u-num-insc').value.trim(),
        email: document.getElementById('u-email').value.trim(),
        telephone: document.getElementById('u-tel').value.trim(),
        classe_id: document.getElementById('u-classe').value,
        date_naissance: document.getElementById('u-dob').value
    };
    if (isEdit) body.id = document.getElementById('user-id').value;
    const res = await api('users.php', isEdit ? 'PUT' : 'POST', body);
    if (res.success) {
        toast('✅ ' + (isEdit ? 'Élève modifié !' : 'Élève inscrit !'));
        closeModal('modal-user');
        loadEleves();
        loadStats();
    } else {
        toast('❌ ' + (res.error || 'Erreur'));
    }
}

async function deleteEleve(id, name) {
    if (!confirm(`Supprimer l'élève ${name} ?`)) return;
    const res = await api(`users.php?id=${id}`, 'DELETE');
    if (res.success) {
        toast('🗑️ Élève supprimé');
        loadEleves();
        loadStats();
    } else {
        toast('❌ ' + (res.error || 'Erreur'));
    }
}

async function loadClasses() {
    const data = await api('classes.php');
    if (!Array.isArray(data)) return;
    document.getElementById('classesBody').innerHTML = data.map(c => `
        <div class="tbl-row" style="grid-template-columns:2fr 1fr 1fr 1fr">
            <div style="font-size:13px;font-weight:600">${c.nom}</div>
            <div style="font-size:12.5px;color:var(--text2)">${c.niveau}</div>
            <div style="font-size:12.5px;color:var(--text2)">${c.filiere || '—'}</div>
            <div style="font-size:12.5px;color:var(--text3)">${c.annee}</div>
        </div>`).join('');
}

function openExcelModal() {
    parsedExcelRows = [];
    document.getElementById('excel-file-input').value = '';
    document.getElementById('excel-preview').style.display = 'none';
    document.getElementById('btnConfirmExcel').disabled = true;
    document.getElementById('excel-default-classe').innerHTML = '<option value="">— Utiliser la colonne classe du fichier —</option>' + allClasses.map(c => `<option value="${c.id}">${c.nom}</option>`).join('');
    document.getElementById('modal-excel').classList.add('open');
}

function downloadExcelTemplate() {
    const wsData = [
        ['nom', 'prenom', 'numero_inscription', 'classe', 'username', 'email'],
        ['Benali', 'Yasmine', '2026-1001', allClasses[0]?.nom || '1AM1', 'benali.yasmine', 'yasmine@cem.dz'],
        ['Khelifi', 'Karim', '2026-1002', allClasses[0]?.nom || '1AM1', 'khelifi.karim', 'karim@cem.dz']
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Eleves');
    XLSX.writeFile(wb, 'modele_import_eleves.xlsx');
}

function handleExcelFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
        const workbook = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        parsedExcelRows = json.map(row => {
            const clean = {};
            for (const k in row) clean[k.trim().toLowerCase().replace(/\s+/g, '_')] = String(row[k]).trim();
            return clean;
        });
        const prev = document.getElementById('excel-preview');
        if (!parsedExcelRows.length) {
            prev.style.display = 'block';
            prev.innerHTML = '<span style="color:var(--red)">Fichier vide.</span>';
            return;
        }
        const cols = Object.keys(parsedExcelRows[0]);
        prev.style.display = 'block';
        prev.innerHTML = `<div style="margin-bottom:6px;font-weight:700;color:var(--green)">${parsedExcelRows.length} élève(s) détecté(s) :</div>
            <table style="width:100%;border-collapse:collapse;text-align:left">
                <thead><tr>${cols.map(c => `<th style="padding:4px 6px;border-bottom:1px solid var(--border)">${c}</th>`).join('')}</tr></thead>
                <tbody>${parsedExcelRows.slice(0, 8).map(r => `<tr>${cols.map(c => `<td style="padding:4px 6px">${r[c]}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>`;
        document.getElementById('btnConfirmExcel').disabled = false;
    };
    reader.readAsArrayBuffer(file);
}

async function submitExcelImport() {
    if (!parsedExcelRows.length) return;
    const btn = document.getElementById('btnConfirmExcel');
    btn.disabled = true; btn.textContent = 'Importation...';
    const res = await api('import_excel.php', 'POST', {
        type: 'eleves',
        rows: parsedExcelRows,
        default_classe_id: document.getElementById('excel-default-classe').value
    });
    btn.disabled = false; btn.textContent = 'Importer les élèves';
    if (res.success) {
        let msg = `✅ ${res.inserted} élève(s) importé(s) !`;
        if (res.errors && res.errors.length) alert(msg + '\n\nAvertissements :\n' + res.errors.join('\n'));
        else toast(msg);
        closeModal('modal-excel');
        loadEleves();
        loadStats();
    } else {
        toast('❌ ' + (res.error || 'Erreur'));
    }
}

function logout() {
    const m = document.getElementById('modal-logout');
    m.style.display = 'flex';
}
function closeLogoutModal() { document.getElementById('modal-logout').style.display = 'none'; }
async function confirmLogout() {
    await api('login.php?action=logout', 'POST').catch(() => {});
    sessionStorage.removeItem('edulycee_user');
    window.location.href = 'index.html';
}

initSec();
