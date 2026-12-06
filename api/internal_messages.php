<?php
// Messagerie privée Directeur <-> Secrétariat
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

require_once 'config.php';
requireRole(['directeur', 'secretaire']);

$db   = getDB();
$uid  = (int)$_SESSION['user_id'];
$role = $_SESSION['role'];
$other = $role === 'directeur' ? 'secretaire' : 'directeur';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // Liste des interlocuteurs possibles + nb de messages non lus
    if (isset($_GET['contacts'])) {
        $st = $db->prepare("
            SELECT u.id, u.nom, u.prenom, u.role,
                   (SELECT COUNT(*) FROM messages_internes m WHERE m.expediteur_id = u.id AND m.destinataire_id = ? AND m.lu = 0) AS non_lus
            FROM utilisateurs u WHERE u.role = ? AND u.actif = 1 ORDER BY u.nom");
        $st->execute([$uid, $other]);
        jsonResponse($st->fetchAll());
    }
    $with = (int)($_GET['with'] ?? 0);
    if (!$with) jsonResponse(['error' => 'with requis'], 422);
    $after = (int)($_GET['after_id'] ?? 0);
    $st = $db->prepare("
        SELECT id, expediteur_id, destinataire_id, contenu, lu, created_at FROM messages_internes
        WHERE id > ? AND ((expediteur_id = ? AND destinataire_id = ?) OR (expediteur_id = ? AND destinataire_id = ?))
        ORDER BY id ASC LIMIT 300");
    $st->execute([$after, $uid, $with, $with, $uid]);
    $rows = $st->fetchAll();
    $db->prepare("UPDATE messages_internes SET lu = 1 WHERE expediteur_id = ? AND destinataire_id = ?")->execute([$with, $uid]);
    jsonResponse($rows);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $d = json_decode(file_get_contents('php://input'), true) ?: [];
    $to = (int)($d['destinataire_id'] ?? 0);
    $contenu = trim($d['contenu'] ?? '');
    if (!$to || $contenu === '') jsonResponse(['error' => 'destinataire_id et contenu requis'], 422);
    if (mb_strlen($contenu) > 2000) jsonResponse(['error' => 'Message trop long (max 2000 caractères)'], 422);

    $chk = $db->prepare("SELECT id FROM utilisateurs WHERE id = ? AND role = ? AND actif = 1");
    $chk->execute([$to, $other]);
    if (!$chk->fetch()) jsonResponse(['error' => 'Destinataire invalide'], 403);

    $db->prepare("INSERT INTO messages_internes (expediteur_id, destinataire_id, contenu) VALUES (?,?,?)")->execute([$uid, $to, $contenu]);
    jsonResponse(['success' => true, 'id' => $db->lastInsertId()]);
}
