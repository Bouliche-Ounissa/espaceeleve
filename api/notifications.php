<?php
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, PUT, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

require_once 'config.php';
requireRole(['directeur', 'secretaire']);

$db = getDB();
$uid = (int)$_SESSION['user_id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $st = $db->prepare("SELECT id, type, message, lien, lu, created_at FROM notifications WHERE destinataire_id = ? ORDER BY id DESC LIMIT 30");
    $st->execute([$uid]);
    $items = $st->fetchAll();
    $c = $db->prepare("SELECT COUNT(*) AS n FROM notifications WHERE destinataire_id = ? AND lu = 0");
    $c->execute([$uid]);
    $m = $db->prepare("SELECT COUNT(*) AS n FROM messages_internes WHERE destinataire_id = ? AND lu = 0");
    $m->execute([$uid]);
    jsonResponse(['non_lues' => (int)$c->fetch()['n'], 'messages_non_lus' => (int)$m->fetch()['n'], 'items' => $items]);
}

if ($_SERVER['REQUEST_METHOD'] === 'PUT') {
    $d = json_decode(file_get_contents('php://input'), true) ?: [];
    if (!empty($d['id'])) {
        $db->prepare("UPDATE notifications SET lu = 1 WHERE id = ? AND destinataire_id = ?")->execute([(int)$d['id'], $uid]);
    } else {
        $db->prepare("UPDATE notifications SET lu = 1 WHERE destinataire_id = ?")->execute([$uid]);
    }
    jsonResponse(['success' => true]);
}
