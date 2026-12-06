<?php
// Missions : todo list de la secrétaire, pilotée par le directeur
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

require_once 'config.php';
requireRole(['directeur', 'secretaire']);

$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$role   = $_SESSION['role'];
$uid    = (int)$_SESSION['user_id'];
$isDir  = $role === 'directeur';

const UPLOAD_DIR  = __DIR__ . '/../uploads/missions/';
const MAX_SIZE    = 10 * 1024 * 1024;
const ALLOWED_EXT = ['pdf','doc','docx','xls','xlsx','csv','ppt','pptx','txt','png','jpg','jpeg'];

function missionOr404(PDO $db, int $id): array {
    $st = $db->prepare("SELECT * FROM missions WHERE id = ?");
    $st->execute([$id]);
    $m = $st->fetch();
    if (!$m) jsonResponse(['error' => 'Mission introuvable'], 404);
    return $m;
}

// --- Téléchargement d'un fichier ---
if ($method === 'GET' && isset($_GET['download'])) {
    $st = $db->prepare("SELECT nom_original, nom_stocke FROM mission_fichiers WHERE id = ?");
    $st->execute([(int)$_GET['download']]);
    $f = $st->fetch();
    $path = $f ? UPLOAD_DIR . basename($f['nom_stocke']) : '';
    if (!$f || !is_file($path)) jsonResponse(['error' => 'Fichier introuvable'], 404);
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . str_replace('"', '', $f['nom_original']) . '"');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

if ($method === 'GET') {
    $sql = "SELECT m.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom,
                   (SELECT COUNT(*) FROM mission_fichiers f WHERE f.mission_id = m.id) AS nb_fichiers
            FROM missions m JOIN utilisateurs u ON u.id = m.cree_par
            ORDER BY FIELD(m.statut,'pret','refuse','en_cours','a_faire','valide'),
                     FIELD(m.priorite,'urgente','haute','normale','basse'), m.echeance IS NULL, m.echeance";
    $missions = $db->query($sql)->fetchAll();

    $fst = $db->query("SELECT id, mission_id, nom_original, created_at FROM mission_fichiers ORDER BY id");
    $files = [];
    foreach ($fst->fetchAll() as $f) $files[$f['mission_id']][] = $f;
    foreach ($missions as &$m) $m['fichiers'] = $files[$m['id']] ?? [];
    jsonResponse($missions);
}

if ($method === 'POST') {
    // Upload de fichier (multipart)
    if (!empty($_FILES['fichier'])) {
        $mission = missionOr404($db, (int)($_POST['mission_id'] ?? 0));
        if (!$isDir && $mission['statut'] === 'valide') jsonResponse(['error' => 'Mission déjà validée'], 403);
        $f = $_FILES['fichier'];
        if ($f['error'] !== UPLOAD_ERR_OK) jsonResponse(['error' => 'Échec du téléversement'], 422);
        if ($f['size'] > MAX_SIZE) jsonResponse(['error' => 'Fichier trop volumineux (max 10 Mo)'], 422);
        $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, ALLOWED_EXT, true)) jsonResponse(['error' => 'Type de fichier non autorisé'], 422);
        if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0755, true);
        $stocke = bin2hex(random_bytes(16)) . '.' . $ext;
        if (!move_uploaded_file($f['tmp_name'], UPLOAD_DIR . $stocke)) jsonResponse(['error' => 'Impossible d\'enregistrer le fichier'], 500);
        $db->prepare("INSERT INTO mission_fichiers (mission_id, nom_original, nom_stocke, uploaded_by) VALUES (?,?,?,?)")
           ->execute([$mission['id'], mb_substr(basename($f['name']), 0, 255), $stocke, $uid]);
        jsonResponse(['success' => true, 'id' => $db->lastInsertId()]);
    }

    // Création de mission
    $d = json_decode(file_get_contents('php://input'), true) ?: [];
    $titre = trim($d['titre'] ?? '');
    if ($titre === '') jsonResponse(['error' => 'Titre requis'], 422);
    $prio = in_array($d['priorite'] ?? '', ['basse','normale','haute','urgente']) ? $d['priorite'] : 'normale';
    $ech  = !empty($d['echeance']) ? $d['echeance'] : null;

    $db->prepare("INSERT INTO missions (titre, description, priorite, echeance, origine, cree_par) VALUES (?,?,?,?,?,?)")
       ->execute([mb_substr($titre, 0, 200), trim($d['description'] ?? ''), $prio, $ech, $role, $uid]);
    $id = (int)$db->lastInsertId();

    if ($isDir) notify($db, 'secretaire', 'mission', "Nouvelle mission : $titre", 'missions');
    else        notify($db, 'directeur', 'mission', "Mission ajoutée par le secrétariat : $titre", 'missions');
    jsonResponse(['success' => true, 'id' => $id]);
}

if ($method === 'PUT') {
    $d = json_decode(file_get_contents('php://input'), true) ?: [];
    $m = missionOr404($db, (int)($d['id'] ?? 0));

    if ($isDir) {
        $action = $d['action'] ?? '';
        if ($action === 'valider' || $action === 'refuser') {
            if ($m['statut'] !== 'pret') jsonResponse(['error' => 'La mission n\'est pas marquée prête'], 422);
            $ok = $action === 'valider';
            $db->prepare("UPDATE missions SET statut = ?, commentaire_directeur = ? WHERE id = ?")
               ->execute([$ok ? 'valide' : 'refuse', $ok ? null : trim($d['commentaire'] ?? ''), $m['id']]);
            notify($db, 'secretaire', 'mission', "Mission « {$m['titre']} » " . ($ok ? 'validée' : 'refusée' . (!empty($d['commentaire']) ? ' : ' . trim($d['commentaire']) : '')), 'missions');
            jsonResponse(['success' => true]);
        }
        // Édition des consignes
        $prio = in_array($d['priorite'] ?? '', ['basse','normale','haute','urgente']) ? $d['priorite'] : $m['priorite'];
        $db->prepare("UPDATE missions SET titre = ?, description = ?, priorite = ?, echeance = ? WHERE id = ?")
           ->execute([trim($d['titre'] ?? $m['titre']), trim($d['description'] ?? $m['description']), $prio, !empty($d['echeance']) ? $d['echeance'] : null, $m['id']]);
        jsonResponse(['success' => true]);
    }

    // Secrétaire : avancement, description du travail, justification
    if ($m['statut'] === 'valide') jsonResponse(['error' => 'Mission déjà validée'], 403);
    $statut = $d['statut'] ?? $m['statut'];
    if (!in_array($statut, ['a_faire', 'en_cours', 'pret'], true)) jsonResponse(['error' => 'Statut invalide'], 422);
    $db->prepare("UPDATE missions SET statut = ?, reponse_texte = ?, justification = ? WHERE id = ?")
       ->execute([$statut, trim($d['reponse_texte'] ?? $m['reponse_texte'] ?? ''), trim($d['justification'] ?? $m['justification'] ?? ''), $m['id']]);
    if ($statut === 'pret' && $m['statut'] !== 'pret') {
        notify($db, 'directeur', 'mission', "Mission prête à valider : {$m['titre']}", 'missions');
    }
    jsonResponse(['success' => true]);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    $m = missionOr404($db, $id);
    if (!$isDir && ($m['origine'] !== 'secretaire' || (int)$m['cree_par'] !== $uid)) {
        jsonResponse(['error' => 'Vous ne pouvez supprimer que vos propres missions'], 403);
    }
    $fs = $db->prepare("SELECT nom_stocke FROM mission_fichiers WHERE mission_id = ?");
    $fs->execute([$id]);
    foreach ($fs->fetchAll() as $f) @unlink(UPLOAD_DIR . basename($f['nom_stocke']));
    $db->prepare("DELETE FROM missions WHERE id = ?")->execute([$id]);
    jsonResponse(['success' => true]);
}
