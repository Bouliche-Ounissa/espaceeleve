/* EduLycée — workflow Directeur / Secrétariat
   Chargé après dashboard.js (directeur) ou secretariat.js (secrétariat).
   Ajoute : notifications, missions (todo list), messagerie, validations,
   emplois du temps (secrétariat), enseignants (secrétariat), exports. */
(function () {
    const $ = id => document.getElementById(id);
    const ESC = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const nl2br = s => ESC(s).replace(/\n/g, '<br>');
    const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi'];
    const STAT = { a_faire: ['À faire', '#5b8def'], en_cours: ['En cours', '#e0902a'], pret: ['Prêt à valider', '#9b6cf0'], valide: ['Validée', '#2fb67c'], refuse: ['À reprendre', '#e5534b'] };
    const EDT_STAT = { brouillon: ['Brouillon', '#8a8fa3'], soumis: ['Soumis', '#e0902a'], valide: ['Validé', '#2fb67c'], refuse: ['Refusé', '#e5534b'] };
    const PRIO = { basse: ['Basse', '#8a8fa3'], normale: ['Normale', '#5b8def'], haute: ['Haute', '#e0902a'], urgente: ['Urgente', '#e5534b'] };
    const tag = (t, c) => `<span class="wf-tag" style="--c:${c}">${ESC(t)}</span>`;
    const hhmm = t => String(t || '').slice(0, 5);
    const fail = r => toast('❌ ' + ((r && r.error) || 'Erreur'), 'var(--red)');

    let ME = null, ROLE = null, DIR = false, bannerShown = false;
    function banner(msg) {
        if (bannerShown) return; bannerShown = true;
        const b = document.createElement('div');
        b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#c0392b;color:#fff;padding:10px 16px;font:600 13px system-ui;text-align:center';
        b.innerHTML = msg + ' <a href="#" style="color:#fff;margin-left:12px" onclick="this.parentNode.remove();return false">✖</a>';
        document.body.appendChild(b);
    }
    // api() local : ne jette jamais, affiche toute erreur serveur au lieu de la cacher
    async function api(endpoint, method = 'GET', body = null) {
        const opts = { method, headers: { 'Content-Type': 'application/json' } };
        if (body) opts.body = JSON.stringify(body);
        let res, txt;
        try { res = await fetch(API + endpoint, opts); txt = await res.text(); }
        catch (e) { banner('Serveur injoignable (' + endpoint + ')'); return { error: 'Serveur injoignable' }; }
        try { return JSON.parse(txt); }
        catch (e) {
            console.error('Réponse non JSON de ' + endpoint + ' (HTTP ' + res.status + ') :', txt.slice(0, 600));
            banner('Erreur serveur sur ' + endpoint + ' (HTTP ' + res.status + ') — ouvrez <u>api/install_v2.php</u> puis rechargez (Ctrl+F5). Détail : console F12.');
            return { error: 'Erreur serveur (' + endpoint + ', HTTP ' + res.status + ')' };
        }
    }
    const WF = window.WF = {};

    /* ---------- styles ---------- */
    const css = document.createElement('style');
    css.textContent = `
    .wf-bell{position:relative}.wf-badge{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;border-radius:9px;background:var(--red);color:#fff;font-size:10px;font-weight:700;display:none;align-items:center;justify-content:center;padding:0 4px}
    .wf-panel{position:absolute;top:52px;right:20px;width:340px;max-height:420px;overflow:auto;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.35);z-index:300;display:none}
    .wf-panel.open{display:block}.wf-panel h4{padding:12px 14px;font-size:13px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border)}
    .wf-notif{padding:10px 14px;border-bottom:1px solid var(--border);font-size:12.5px;color:var(--text2);cursor:pointer;line-height:1.45}.wf-notif.new{background:rgba(120,120,255,.08);color:var(--text);font-weight:600}.wf-notif small{display:block;color:var(--text3);font-weight:400;margin-top:2px;font-size:11px}
    .wf-tag{display:inline-block;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:600;color:var(--c);background:color-mix(in srgb,var(--c) 15%,transparent);white-space:nowrap}
    .wf-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px 18px;margin-bottom:12px}
    .wf-card h4{font-size:14px;margin-bottom:4px;color:var(--text)}.wf-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .wf-desc{font-size:12.5px;color:var(--text2);line-height:1.55;margin:8px 0}.wf-lbl{font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.4px;margin:10px 0 4px}
    .wf-card textarea,.wf-card input[type=text],.wf-card input[type=date],.wf-card input[type=time],.wf-card input[type=password],.wf-card input[type=email],.wf-card select,.wf-in{width:100%;padding:8px 11px;background:transparent;border:1.5px solid var(--border);border-radius:9px;font-size:13px;color:var(--text);font-family:inherit;box-sizing:border-box}
    .wf-card textarea{min-height:64px;resize:vertical}.wf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
    .wf-file{display:inline-block;margin:2px 8px 2px 0;font-size:12px;color:var(--blue);text-decoration:none}.wf-file:hover{text-decoration:underline}
    .wf-progress{height:9px;border-radius:6px;background:var(--border);overflow:hidden;margin:8px 0}.wf-progress>div{height:100%;background:linear-gradient(90deg,var(--green),#7ee0b4)}
    .wf-stats{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.wf-stat{flex:1;min-width:110px;background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 14px}.wf-stat b{display:block;font-size:22px;font-family:'Sora',sans-serif}.wf-stat span{font-size:11px;color:var(--text3)}
    .wf-chat{display:flex;flex-direction:column;height:calc(100vh - 230px);min-height:320px}.wf-msgs{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px}
    .wf-b{max-width:70%;padding:9px 13px;border-radius:14px;font-size:13px;line-height:1.45;word-break:break-word}.wf-b.me{align-self:flex-end;background:linear-gradient(135deg,var(--purple),var(--blue));color:#fff}.wf-b.o{align-self:flex-start;background:var(--border);color:var(--text)}.wf-b small{display:block;opacity:.65;font-size:10px;margin-top:3px}
    .wf-nbadge{margin-left:auto;background:var(--red);color:#fff;border-radius:9px;font-size:10px;font-weight:700;padding:1px 6px;display:none}`;
    document.head.appendChild(css);

    /* ---------- injection UI ---------- */
    function addNav(label, items) {
        const sb = document.querySelector('.sidebar'); if (!sb || document.querySelector('[data-wf]')) return;
        const sec = document.createElement('div'); sec.className = 'nav-section';
        sec.innerHTML = `<div class="nav-label">${label}</div>` + items.map(([id, ico, txt]) =>
            `<div class="nav-item" onclick="page('${id}',this)"><span style="font-size:15px;width:20px;text-align:center">${ico}</span><span>${txt}</span>${id === 'messagerie' ? '<span class="wf-nbadge" id="wfMsgBadge"></span>' : ''}</div>`).join('');
        sb.insertBefore(sec, sb.querySelector('.sidebar-bottom'));
    }
    function addPage(id, title, html) {
        pageTitles[id] = title;
        if ($('page-' + id)) return;
        const d = document.createElement('div'); d.className = 'page'; d.id = 'page-' + id; d.innerHTML = html;
        document.querySelector('main.main').appendChild(d);
    }
    const header = (ico, title, sub, right = '') => `<div class="sec-header"><div class="sec-icon" style="font-size:20px;display:flex;align-items:center;justify-content:center">${ico}</div><div><h2>${title}</h2><p>${sub}</p></div><div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">${right}</div></div>`;

    const missionForm = () => `
      <div class="wf-card"><h4>${DIR ? '➕ Générer une mission pour le secrétariat' : '➕ Ajouter une mission'}</h4>
        <div class="wf-grid" style="margin-top:8px">
          <div style="grid-column:1/-1"><div class="wf-lbl">Titre</div><input type="text" id="wfmTitre" placeholder="Ex : Préparer les listes de classe 2026/2027"></div>
          <div><div class="wf-lbl">Priorité</div><select id="wfmPrio"><option value="normale">Normale</option><option value="basse">Basse</option><option value="haute">Haute</option><option value="urgente">Urgente</option></select></div>
          <div><div class="wf-lbl">Échéance</div><input type="date" id="wfmEch"></div>
          <div><div class="wf-lbl">Fichier joint (optionnel)</div><input type="file" id="wfmFile" class="wf-in"></div>
        </div>
        <div class="wf-lbl">Description / consigne</div><textarea id="wfmDesc" placeholder="Détails du travail demandé…"></textarea>
        <div style="margin-top:10px"><button class="btn btn-primary" onclick="WF.createMission()">${DIR ? 'Envoyer la mission' : 'Ajouter à ma liste'}</button></div>
      </div>`;

    const messagerieHtml = `
      <div class="wf-card" style="padding:0;overflow:hidden"><div class="wf-chat">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px"><b id="wfChatWith" style="font-size:13.5px">—</b><select id="wfContact" class="wf-in" style="width:auto;margin-left:auto;display:none" onchange="WF.openChat(this.value)"></select></div>
        <div class="wf-msgs" id="wfMsgs"></div>
        <div style="display:flex;gap:8px;padding:10px;border-top:1px solid var(--border)"><input class="wf-in" id="wfMsgInput" placeholder="Votre message…" onkeydown="if(event.key==='Enter')WF.sendMsg()"><button class="btn btn-primary" onclick="WF.sendMsg()">Envoyer</button></div>
      </div></div>`;

    function build() {
        // Cloche notifications
        const tr = document.querySelector('.topbar-right');
        if (tr && !$('wfBell')) {
            const b = document.createElement('div'); b.className = 'icon-btn wf-bell'; b.title = 'Notifications';
            b.innerHTML = '<span style="font-size:16px">🔔</span><span class="wf-badge" id="wfBadge">0</span>';
            b.onclick = () => $('wfPanel').classList.toggle('open');
            tr.insertBefore(b, tr.firstChild);
            const p = document.createElement('div'); p.className = 'wf-panel'; p.id = 'wfPanel';
            document.body.appendChild(p);
            document.addEventListener('click', e => { if (!e.target.closest('.wf-bell') && !e.target.closest('#wfPanel')) p.classList.remove('open'); });
        }

        if (DIR) {
            addNav('Pilotage', [['validations', '✅', 'Validations'], ['missions', '📋', 'Missions'], ['messagerie', '💬', 'Messagerie']]);
            addPage('validations', 'Validations', header('✅', 'Validations en attente', 'Enseignants proposés et emplois du temps soumis par le secrétariat') +
                '<div id="wfValProfs"></div><div id="wfValEdt"></div>');
            addPage('missions', 'Missions du secrétariat', header('📋', 'Missions du secrétariat', 'Générer des missions, suivre l\'avancement et valider le travail prêt') +
                '<div class="wf-stats" id="wfMStats"></div>' + missionForm() +
                '<div style="margin:6px 0 12px"><select id="wfMFilter" class="wf-in" style="width:auto" onchange="WF.renderMissions()"><option value="">Toutes les missions</option><option value="pret">Prêtes à valider</option><option value="en_cours">En cours</option><option value="a_faire">À faire</option><option value="refuse">À reprendre</option><option value="valide">Validées</option></select></div><div id="wfMList"></div>');
            addPage('messagerie', 'Messagerie', header('💬', 'Messagerie', 'Échanges avec le secrétariat') + messagerieHtml);
            injectExport('eleves', 'eleve'); injectExport('profs', 'professeur');
        } else {
            addNav('Travail', [['missions', '📋', 'Mes missions'], ['edt', '🗓️', 'Emplois du temps'], ['profs', '🧑‍🏫', 'Enseignants'], ['messagerie', '💬', 'Messagerie']]);
            addPage('missions', 'Mes missions', header('📋', 'Ma liste de missions', 'Missions demandées par le directeur et vos propres missions') +
                '<div class="wf-stats" id="wfMStats"></div>' + missionForm() + '<div id="wfMList"></div>');
            addPage('edt', 'Emplois du temps', header('🗓️', 'Emplois du temps', 'Créer les créneaux puis les soumettre à la validation du directeur') +
                `<div class="wf-card"><div class="wf-grid">
                   <div><div class="wf-lbl">Classe</div><select id="wfeClasse" onchange="WF.renderEdt()"><option value="">— Choisir —</option></select></div>
                   <div><div class="wf-lbl">Professeur</div><select id="wfeProf"><option value="">—</option></select></div>
                   <div><div class="wf-lbl">Matière</div><select id="wfeMat"><option value="">—</option></select></div>
                   <div><div class="wf-lbl">Jour</div><select id="wfeJour">${DAYS.map(d => `<option>${d}</option>`).join('')}</select></div>
                   <div><div class="wf-lbl">Début</div><input type="time" id="wfeDeb" value="08:00"></div>
                   <div><div class="wf-lbl">Fin</div><input type="time" id="wfeFin" value="09:00"></div>
                   <div><div class="wf-lbl">Salle</div><input type="text" id="wfeSalle" placeholder="Salle 12"></div>
                 </div><div class="wf-row" style="margin-top:12px"><button class="btn btn-primary" onclick="WF.addSlot()">➕ Ajouter le créneau</button>
                 <button class="btn btn-ghost" id="wfeSubmit" onclick="WF.submitEdt()">📤 Soumettre au directeur</button></div></div>
                 <div id="wfeInfo"></div><div class="tbl-wrap"><div class="tbl-head" style="grid-template-columns:1fr 1fr 1.5fr 1.5fr 1fr 1fr .6fr"><div>Jour</div><div>Horaire</div><div>Matière</div><div>Professeur</div><div>Salle</div><div>Statut</div><div></div></div><div id="wfeBody"></div></div>`);
            addPage('profs', 'Enseignants', header('🧑‍🏫', 'Enseignants', 'Proposer un enseignant : il sera actif après validation du directeur',
                '<button class="btn btn-ghost" onclick="WF.exportList(\'professeur\',\'xlsx\')">📤 Excel</button><button class="btn btn-ghost" onclick="WF.exportList(\'professeur\',\'csv\')">📤 CSV</button>') +
                `<div class="wf-card"><h4>Proposer un nouvel enseignant</h4><div class="wf-grid" style="margin-top:8px">
                  <div><div class="wf-lbl">Nom</div><input type="text" id="wfpNom"></div><div><div class="wf-lbl">Prénom</div><input type="text" id="wfpPrenom"></div>
                  <div><div class="wf-lbl">Nom d'utilisateur</div><input type="text" id="wfpUser"></div><div><div class="wf-lbl">Email</div><input type="email" id="wfpMail"></div>
                  <div><div class="wf-lbl">Mot de passe initial</div><input type="password" id="wfpPwd" placeholder="6 caractères min."></div></div>
                  <div style="margin-top:12px"><button class="btn btn-primary" onclick="WF.proposeProf()">📨 Envoyer pour validation</button></div></div>
                 <div class="tbl-wrap"><div class="tbl-head" style="grid-template-columns:2fr 1.5fr 2fr 1fr"><div>Enseignant</div><div>Username</div><div>Email</div><div>Statut</div></div><div id="wfpBody"></div></div>`);
            addPage('messagerie', 'Messagerie', header('💬', 'Messagerie', 'Échanges avec le directeur') + messagerieHtml);
            injectExport('eleves', 'eleve');
        }

        const origPage = window.page;
        window.page = function (id, el) {
            origPage(id, el);
            if (id !== 'messagerie') clearInterval(chatTimer);
            const h = { missions: WF.loadMissions, messagerie: WF.loadContacts, validations: WF.loadValidations, edt: WF.loadEdt, profs: DIR ? null : WF.loadProfs }[id];
            if (h) h();
        };
    }

    function injectExport(pageId, role) {
        if (document.querySelector(`#page-${pageId} .wf-export`)) return;
        const h = document.querySelector(`#page-${pageId} .sec-header > div[style*="margin-left:auto"], #page-${pageId} .sec-header > button[style*="margin-left:auto"]`);
        const box = document.createElement('span'); box.style.cssText = 'display:inline-flex;gap:8px';
        box.innerHTML = `<button class="btn btn-ghost" onclick="WF.exportList('${role}','xlsx')">📤 Exporter Excel</button><button class="btn btn-ghost" onclick="WF.exportList('${role}','csv')">📤 CSV</button>`;
        if (h && h.tagName === 'DIV') h.appendChild(box);
        else document.querySelector(`#page-${pageId} .sec-header`)?.appendChild(box);
    }

    /* ---------- export ---------- */
    WF.exportList = async (role, fmt) => {
        const d = await api('users.php?role=' + role + (role === 'professeur' ? '&statut=valide' : ''));
        if (!Array.isArray(d)) return fail(d);
        const isE = role === 'eleve';
        const head = isE ? ['Nom', 'Prénom', 'N° inscription', 'Classe', 'Username', 'Email', 'Statut'] : ['Nom', 'Prénom', 'Username', 'Email', 'Statut'];
        const rows = d.map(u => isE ? [u.nom, u.prenom, u.numero_inscription || '', u.classe_nom || '', u.username, u.email || '', u.actif ? 'Actif' : 'Inactif']
            : [u.nom, u.prenom, u.username, u.email || '', u.actif ? 'Actif' : 'Inactif']);
        const name = (isE ? 'liste_eleves_' : 'liste_professeurs_') + new Date().toISOString().slice(0, 10);
        if (fmt === 'xlsx' && window.XLSX) {
            const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...rows]), isE ? 'Eleves' : 'Professeurs');
            XLSX.writeFile(wb, name + '.xlsx');
        } else {
            const q = v => '"' + String(v).replace(/"/g, '""') + '"';
            const csv = '\uFEFF' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n');
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv'; a.click();
        }
        toast(`✅ ${rows.length} ligne(s) exportée(s)`);
    };

    /* ---------- notifications ---------- */
    WF.toggleBell = () => $('wfPanel').classList.toggle('open');
    document.addEventListener('click', e => { const p = $('wfPanel'); if (p && !e.target.closest('.wf-bell') && !e.target.closest('#wfPanel')) p.classList.remove('open'); });
    async function pollNotifs() {
        const r = await api('notifications.php'); if (!r || r.error || !r.items) return;
        const b = $('wfBadge'); b.textContent = r.non_lues; b.style.display = r.non_lues ? 'flex' : 'none';
        const mb = $('wfMsgBadge'); if (mb) { mb.textContent = r.messages_non_lus; mb.style.display = r.messages_non_lus ? 'inline-block' : 'none'; }
        $('wfPanel').innerHTML = `<h4>Notifications <a style="font-size:11px;color:var(--blue);cursor:pointer" onclick="WF.readAll()">Tout marquer comme lu</a></h4>` +
            (r.items.length ? r.items.map(n => `<div class="wf-notif ${n.lu == 0 ? 'new' : ''}" onclick="WF.openNotif(${n.id},'${ESC(n.lien || '')}')">${ESC(n.message)}<small>${ESC(n.created_at)}</small></div>`).join('') : '<div style="padding:18px;text-align:center;color:var(--text3);font-size:12.5px">Aucune notification</div>');
    }
    WF.readAll = async () => { await api('notifications.php', 'PUT', {}); pollNotifs(); };
    WF.openNotif = async (id, lien) => {
        await api('notifications.php', 'PUT', { id }); $('wfPanel').classList.remove('open'); pollNotifs();
        if (lien) { const nav = [...document.querySelectorAll('.nav-item')].find(n => (n.getAttribute('onclick') || '').includes(`'${lien}'`)); window.page(lien, nav || null); }
    };

    /* ---------- missions ---------- */
    let missions = [];
    WF.loadMissions = async () => { const d = await api('missions.php'); if (!Array.isArray(d)) return fail(d); missions = d; WF.renderMissions(); };
    WF.renderMissions = () => {
        const n = s => missions.filter(m => m.statut === s).length, tot = missions.length, done = n('valide');
        $('wfMStats').innerHTML = `<div class="wf-stat"><b>${tot}</b><span>Missions</span></div><div class="wf-stat"><b>${n('a_faire')}</b><span>À faire</span></div><div class="wf-stat"><b>${n('en_cours')}</b><span>En cours</span></div><div class="wf-stat"><b style="color:#9b6cf0">${n('pret')}</b><span>Prêtes à valider</span></div><div class="wf-stat"><b style="color:var(--green)">${done}</b><span>Validées</span></div>
          <div style="flex-basis:100%"><div class="wf-progress"><div style="width:${tot ? Math.round(done * 100 / tot) : 0}%"></div></div><span style="font-size:11px;color:var(--text3)">${tot ? Math.round(done * 100 / tot) : 0}% du travail validé</span></div>`;
        const f = $('wfMFilter')?.value || '';
        const list = missions.filter(m => !f || m.statut === f);
        $('wfMList').innerHTML = list.length ? list.map(missionCard).join('') : '<div style="padding:22px;text-align:center;color:var(--text3);font-size:13px">Aucune mission</div>';
    };
    function missionCard(m) {
        const [sl, sc] = STAT[m.statut], [pl, pc] = PRIO[m.priorite];
        const files = m.fichiers.map(f => `<a class="wf-file" href="api/missions.php?download=${f.id}">📎 ${ESC(f.nom_original)}</a>`).join('') || '<span style="font-size:12px;color:var(--text3)">Aucun fichier</span>';
        const late = m.echeance && m.statut !== 'valide' && new Date(m.echeance) < new Date(new Date().toDateString());
        let h = `<div class="wf-card"><div class="wf-row"><h4 style="margin:0">${ESC(m.titre)}</h4>${tag(sl, sc)}${tag('Priorité ' + pl, pc)}${m.echeance ? tag((late ? '⚠ ' : '📅 ') + m.echeance, late ? '#e5534b' : '#8a8fa3') : ''}
          <span style="margin-left:auto;font-size:11px;color:var(--text3)">${m.origine === 'directeur' ? 'Demandée par le directeur' : 'Ajoutée par le secrétariat'}</span></div>
          <div class="wf-desc">${m.description ? nl2br(m.description) : '<i>Pas de description</i>'}</div>`;
        if (m.statut === 'refuse' && m.commentaire_directeur) h += `<div class="wf-desc" style="color:var(--red)">↩ Retour du directeur : ${nl2br(m.commentaire_directeur)}</div>`;
        if (DIR || m.statut === 'valide') {
            h += `<div class="wf-lbl">Travail réalisé</div><div class="wf-desc">${m.reponse_texte ? nl2br(m.reponse_texte) : '—'}</div><div class="wf-lbl">Justification</div><div class="wf-desc">${m.justification ? nl2br(m.justification) : '—'}</div><div class="wf-lbl">Fichiers</div>${files}`;
            h += `<div class="wf-row" style="margin-top:12px">${DIR && m.statut === 'pret' ? `<button class="btn btn-primary" onclick="WF.decideMission(${m.id},'valider')">✅ Valider</button><button class="btn btn-danger" onclick="WF.decideMission(${m.id},'refuser')">↩ Renvoyer</button>` : ''}${DIR ? `<button class="btn btn-ghost" style="margin-left:auto" onclick="WF.delMission(${m.id})">🗑️</button>` : ''}</div>`;
        } else {
            h += `<div class="wf-lbl">Travail réalisé (description)</div><textarea id="wfr-${m.id}">${ESC(m.reponse_texte || '')}</textarea>
              <div class="wf-lbl">Justification</div><textarea id="wfj-${m.id}">${ESC(m.justification || '')}</textarea>
              <div class="wf-lbl">Fichiers</div>${files}<input type="file" id="wff-${m.id}" multiple class="wf-in" style="margin-top:6px">
              <div class="wf-row" style="margin-top:12px"><select id="wfs-${m.id}" style="width:auto">${['a_faire', 'en_cours', 'pret'].map(s => `<option value="${s}" ${m.statut === s ? 'selected' : ''}>${STAT[s][0]}</option>`).join('')}</select>
              <button class="btn btn-primary" onclick="WF.saveMission(${m.id})">Enregistrer</button>${m.origine === 'secretaire' ? `<button class="btn btn-ghost" style="margin-left:auto" onclick="WF.delMission(${m.id})">🗑️</button>` : ''}</div>`;
        }
        return h + '</div>';
    }
    async function upload(missionId, files) {
        for (const f of files) {
            const fd = new FormData(); fd.append('mission_id', missionId); fd.append('fichier', f);
            const r = await (await fetch(API + 'missions.php', { method: 'POST', body: fd })).json();
            if (!r.success) { fail(r); return false; }
        }
        return true;
    }
    WF.createMission = async () => {
        const body = { titre: $('wfmTitre').value.trim(), description: $('wfmDesc').value, priorite: $('wfmPrio').value, echeance: $('wfmEch').value };
        if (!body.titre) return toast('❌ Titre requis', 'var(--red)');
        const r = await api('missions.php', 'POST', body); if (!r.success) return fail(r);
        const files = $('wfmFile').files; if (files.length) await upload(r.id, files);
        ['wfmTitre', 'wfmDesc', 'wfmEch', 'wfmFile'].forEach(i => $(i).value = '');
        toast('✅ Mission créée'); WF.loadMissions();
    };
    WF.saveMission = async id => {
        const r = await api('missions.php', 'PUT', { id, statut: $('wfs-' + id).value, reponse_texte: $('wfr-' + id).value, justification: $('wfj-' + id).value });
        if (!r.success) return fail(r);
        const fi = $('wff-' + id); if (fi.files.length && !(await upload(id, fi.files))) return;
        toast('✅ Mission mise à jour'); WF.loadMissions();
    };
    WF.decideMission = async (id, action) => {
        let commentaire = '';
        if (action === 'refuser') { commentaire = prompt('Que faut-il corriger ?'); if (commentaire === null) return; }
        const r = await api('missions.php', 'PUT', { id, action, commentaire }); r.success ? (toast('✅ Décision enregistrée'), WF.loadMissions()) : fail(r);
    };
    WF.delMission = async id => { if (!confirm('Supprimer cette mission et ses fichiers ?')) return; const r = await api('missions.php?id=' + id, 'DELETE'); r.success ? WF.loadMissions() : fail(r); };

    /* ---------- messagerie ---------- */
    let chatWith = null, chatTimer = null;
    WF.loadContacts = async () => {
        const c = await api('internal_messages.php?contacts=1'); if (!Array.isArray(c)) return fail(c);
        if (!c.length) { $('wfChatWith').textContent = 'Aucun interlocuteur disponible'; return; }
        const sel = $('wfContact'); sel.innerHTML = c.map(u => `<option value="${u.id}">${ESC(u.prenom + ' ' + u.nom)}${u.non_lus > 0 ? ' (' + u.non_lus + ')' : ''}</option>`).join('');
        sel.style.display = c.length > 1 ? 'block' : 'none';
        WF.openChat(chatWith && c.some(u => u.id == chatWith) ? chatWith : c[0].id); sel.value = chatWith;
    };
    WF.openChat = async id => {
        chatWith = +id; const o = $('wfContact').selectedOptions[0]; $('wfChatWith').textContent = '💬 ' + (o ? o.textContent.replace(/ \(\d+\)$/, '') : '');
        await refreshChat(); clearInterval(chatTimer); chatTimer = setInterval(refreshChat, 5000);
    };
    async function refreshChat() {
        if (!chatWith) return; const m = await api('internal_messages.php?with=' + chatWith); if (!Array.isArray(m)) return;
        const box = $('wfMsgs'), bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        box.innerHTML = m.length ? m.map(x => `<div class="wf-b ${x.expediteur_id == ME.id ? 'me' : 'o'}">${nl2br(x.contenu)}<small>${ESC(x.created_at)}</small></div>`).join('') : '<div style="margin:auto;color:var(--text3);font-size:12.5px">Aucun message — écrivez le premier !</div>';
        if (bottom) box.scrollTop = box.scrollHeight;
    }
    WF.sendMsg = async () => {
        const i = $('wfMsgInput'), t = i.value.trim(); if (!t || !chatWith) return;
        const r = await api('internal_messages.php', 'POST', { destinataire_id: chatWith, contenu: t }); if (!r.success) return fail(r);
        i.value = ''; await refreshChat(); $('wfMsgs').scrollTop = 1e9;
    };

    /* ---------- directeur : validations ---------- */
    WF.loadValidations = async () => {
        const profs = await api('users.php?role=professeur&statut=en_attente');
        $('wfValProfs').innerHTML = `<h3 style="margin:6px 0 10px;font-size:14px">🧑‍🏫 Enseignants à valider (${Array.isArray(profs) ? profs.length : 0})</h3>` +
            (Array.isArray(profs) && profs.length ? profs.map(p => `<div class="wf-card wf-row"><div><h4>${ESC(p.prenom + ' ' + p.nom)}</h4><span style="font-size:12px;color:var(--text3)">${ESC(p.username)} ${p.email ? '· ' + ESC(p.email) : ''}</span></div>
              <span style="margin-left:auto" class="wf-row"><button class="btn btn-primary" onclick="WF.decideProf(${p.id},'approuver')">✅ Approuver</button><button class="btn btn-danger" onclick="WF.decideProf(${p.id},'refuser')">✖ Refuser</button></span></div>`).join('')
                : '<div class="wf-card" style="color:var(--text3);font-size:13px;text-align:center">Aucun enseignant en attente</div>');
        const classes = await api('classes.php'); let html = '<h3 style="margin:18px 0 10px;font-size:14px">🗓️ Emplois du temps soumis</h3>', any = false;
        if (Array.isArray(classes)) {
            const all = await Promise.all(classes.map(c => api('edt.php?classe_id=' + c.id)));
            classes.forEach((c, i) => {
                const slots = Array.isArray(all[i]) ? all[i].filter(s => s.statut === 'soumis') : []; if (!slots.length) return; any = true;
                html += `<div class="wf-card"><div class="wf-row"><h4 style="margin:0">${ESC(c.nom)}</h4>${tag(slots.length + ' créneau(x)', '#e0902a')}<span style="margin-left:auto" class="wf-row"><button class="btn btn-primary" onclick="WF.decideEdt(${c.id},'valider')">✅ Valider</button><button class="btn btn-danger" onclick="WF.decideEdt(${c.id},'refuser')">✖ Refuser</button></span></div>
                  <div style="margin-top:10px">${slots.map(s => `<div class="wf-row" style="padding:6px 0;border-top:1px solid var(--border);font-size:12.5px"><b style="width:80px">${ESC(s.jour)}</b><span style="width:100px">${hhmm(s.heure_debut)}–${hhmm(s.heure_fin)}</span><span style="flex:1">${ESC(s.matiere_nom)} — ${ESC(s.prof_prenom + ' ' + s.prof_nom)}</span><span style="color:var(--text3)">${ESC(s.salle || '')}</span><button class="btn btn-ghost" style="padding:3px 9px" onclick='WF.editSlot(${JSON.stringify({ id: s.id, jour: s.jour, d: hhmm(s.heure_debut), f: hhmm(s.heure_fin), salle: s.salle || '' })})'>✏️ Modifier</button></div>`).join('')}</div></div>`;
            });
        }
        $('wfValEdt').innerHTML = any ? html : html + '<div class="wf-card" style="color:var(--text3);font-size:13px;text-align:center">Aucun emploi du temps en attente</div>';
    };
    WF.decideProf = async (id, action) => { const r = await api('users.php', 'PUT', { id, action }); r.success ? (toast('✅ Décision enregistrée'), WF.loadValidations(), pollNotifs()) : fail(r); };
    WF.decideEdt = async (classe_id, action) => {
        let commentaire = ''; if (action === 'refuser') { commentaire = prompt('Motif du refus (visible par la secrétaire) :'); if (commentaire === null) return; }
        const r = await api('edt.php', 'PUT', { action, classe_id, commentaire }); r.success ? (toast('✅ Décision enregistrée'), WF.loadValidations()) : fail(r);
    };
    WF.editSlot = s => {
        const j = prompt('Jour (' + DAYS.join(', ') + ')', s.jour); if (j === null) return;
        const d = prompt('Heure de début (HH:MM)', s.d); if (d === null) return;
        const f = prompt('Heure de fin (HH:MM)', s.f); if (f === null) return;
        const sa = prompt('Salle', s.salle); if (sa === null) return;
        api('edt.php', 'PUT', { action: 'modifier', id: s.id, jour: j, heure_debut: d, heure_fin: f, salle: sa }).then(r => r.success ? (toast('✅ Créneau modifié'), WF.loadValidations()) : fail(r));
    };

    /* ---------- secrétariat : EDT ---------- */
    let edtReady = false, edtSlots = [];
    WF.loadEdt = async () => {
        if (!edtReady) {
            const [cl, pr, ma] = await Promise.all([api('classes.php'), api('users.php?role=professeur&statut=valide'), api('matieres.php')]);
            const opt = (a, f) => Array.isArray(a) ? a.map(f).join('') : '';
            $('wfeClasse').innerHTML = '<option value="">— Choisir —</option>' + opt(cl, c => `<option value="${c.id}">${ESC(c.nom)}</option>`);
            $('wfeProf').innerHTML = '<option value="">—</option>' + opt(pr, p => `<option value="${p.id}">${ESC(p.prenom + ' ' + p.nom)}</option>`);
            $('wfeMat').innerHTML = '<option value="">—</option>' + opt(ma, m => `<option value="${m.id}">${ESC((m.icone || '') + ' ' + m.nom)}</option>`);
            edtReady = true;
        }
        WF.renderEdt();
    };
    WF.renderEdt = async () => {
        const c = $('wfeClasse').value; if (!c) { $('wfeBody').innerHTML = '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">Choisissez une classe</div>'; $('wfeInfo').innerHTML = ''; return; }
        const d = await api('edt.php?classe_id=' + c); edtSlots = Array.isArray(d) ? d : [];
        const ref = edtSlots.find(s => s.statut === 'refuse' && s.commentaire_directeur);
        $('wfeInfo').innerHTML = ref ? `<div class="wf-card" style="border-color:var(--red);color:var(--red);font-size:13px">↩ Refusé par le directeur : ${nl2br(ref.commentaire_directeur)}</div>` : '';
        $('wfeSubmit').disabled = !edtSlots.some(s => ['brouillon', 'refuse'].includes(s.statut));
        $('wfeBody').innerHTML = edtSlots.length ? edtSlots.map(s => { const [l, col] = EDT_STAT[s.statut] || ['—', '#888']; return `<div class="tbl-row" style="grid-template-columns:1fr 1fr 1.5fr 1.5fr 1fr 1fr .6fr"><div>${ESC(s.jour)}</div><div>${hhmm(s.heure_debut)}–${hhmm(s.heure_fin)}</div><div>${ESC(s.matiere_nom)}</div><div>${ESC(s.prof_prenom + ' ' + s.prof_nom)}</div><div>${ESC(s.salle || '—')}</div><div>${tag(l, col)}</div><div>${['brouillon', 'refuse'].includes(s.statut) ? `<button class="btn btn-danger" style="padding:3px 9px" onclick="WF.delSlot(${s.id})">🗑️</button>` : ''}</div></div>`; }).join('')
            : '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">Aucun créneau pour cette classe</div>';
    };
    WF.addSlot = async () => {
        const b = { classe_id: $('wfeClasse').value, professeur_id: $('wfeProf').value, matiere_id: $('wfeMat').value, jour: $('wfeJour').value, heure_debut: $('wfeDeb').value, heure_fin: $('wfeFin').value, salle: $('wfeSalle').value.trim() };
        if (!b.classe_id || !b.professeur_id || !b.matiere_id) return toast('❌ Classe, professeur et matière requis', 'var(--red)');
        if (b.heure_fin <= b.heure_debut) return toast('❌ L\'heure de fin doit suivre l\'heure de début', 'var(--red)');
        const r = await api('edt.php', 'POST', b); r.success ? (toast('✅ Créneau ajouté (brouillon)'), WF.renderEdt()) : fail(r);
    };
    WF.delSlot = async id => { const r = await api('edt.php?id=' + id, 'DELETE'); r.success ? WF.renderEdt() : fail(r); };
    WF.submitEdt = async () => { const r = await api('edt.php', 'PUT', { action: 'soumettre', classe_id: +$('wfeClasse').value }); r.success ? (toast('📤 Soumis au directeur'), WF.renderEdt()) : fail(r); };

    /* ---------- secrétariat : enseignants ---------- */
    WF.loadProfs = async () => {
        const d = await api('users.php?role=professeur'); if (!Array.isArray(d)) return fail(d);
        const S = { valide: ['Validé', '#2fb67c'], en_attente: ['En attente', '#e0902a'], refuse: ['Refusé', '#e5534b'] };
        $('wfpBody').innerHTML = d.length ? d.map(u => { const [l, c] = S[u.statut] || S.valide; return `<div class="tbl-row" style="grid-template-columns:2fr 1.5fr 2fr 1fr"><div style="font-weight:600;font-size:13px">${ESC(u.prenom + ' ' + u.nom)}</div><div style="font-size:12.5px;color:var(--text2)">${ESC(u.username)}</div><div style="font-size:12.5px;color:var(--text3)">${ESC(u.email || '—')}</div><div>${tag(l, c)}</div></div>`; }).join('') : '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">Aucun enseignant</div>';
    };
    WF.proposeProf = async () => {
        const b = { role: 'professeur', nom: $('wfpNom').value.trim(), prenom: $('wfpPrenom').value.trim(), username: $('wfpUser').value.trim(), email: $('wfpMail').value.trim(), password: $('wfpPwd').value };
        if (!b.nom || !b.prenom || !b.username) return toast('❌ Nom, prénom et nom d\'utilisateur requis', 'var(--red)');
        if (b.password.length < 6) return toast('❌ Mot de passe : 6 caractères minimum', 'var(--red)');
        const r = await api('users.php', 'POST', b); if (!r.success) return fail(r);
        ['wfpNom', 'wfpPrenom', 'wfpUser', 'wfpMail', 'wfpPwd'].forEach(i => $(i).value = '');
        toast('📨 Envoyé au directeur pour validation'); WF.loadProfs();
    };

    /* ---------- démarrage ---------- */
    (async function init() {
        ME = await api('me.php'); if (!ME || ME.error || !['directeur', 'secretaire'].includes(ME.role)) { console.warn('workflow.js : session non reconnue', ME); return; }
        ROLE = ME.role; DIR = ROLE === 'directeur';
        build(); pollNotifs().catch(() => {}); setInterval(() => pollNotifs().catch(() => {}), 30000);
    })();
})();
