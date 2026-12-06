<?php
// Installateur EduLycée v2 — idempotent (peut être relancé sans danger).
// Ouvrir : http://localhost/edulycee/api/install_v2.php   puis SUPPRIMER ce fichier.
header('Content-Type: text/html; charset=utf-8');
if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) {
    http_response_code(403);
    die('Accès réservé au serveur local (localhost).');
}
require_once __DIR__ . '/config.php';
$db  = getDB();
$log = [];

function colExists(PDO $db, string $t, string $c): bool {
    $s = $db->prepare("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $s->execute([$t, $c]);
    return (int)$s->fetch()['n'] > 0;
}
function step(string $label, callable $fn): void {
    global $log;
    try { $log[] = [true, $label, (string)$fn()]; }
    catch (Throwable $e) { $log[] = [false, $label, $e->getMessage()]; }
}
function addCol(PDO $db, string $table, string $col, string $def): string {
    if (colExists($db, $table, $col)) return 'déjà présent';
    $db->exec("ALTER TABLE `$table` ADD COLUMN `$col` $def");
    return 'ajouté';
}

step("Rôle « secretaire » dans utilisateurs.role", function () use ($db) {
    $db->exec("ALTER TABLE utilisateurs MODIFY COLUMN role ENUM('directeur','secretaire','professeur','eleve') NOT NULL");
    return 'OK';
});
step("utilisateurs.statut", fn() => addCol($db, 'utilisateurs', 'statut', "ENUM('valide','en_attente','refuse') NOT NULL DEFAULT 'valide'"));
step("utilisateurs.cree_par", fn() => addCol($db, 'utilisateurs', 'cree_par', "INT NULL"));

step("emploi_du_temps.statut", function () use ($db) {
    $new = !colExists($db, 'emploi_du_temps', 'statut');
    $r = addCol($db, 'emploi_du_temps', 'statut', "ENUM('brouillon','soumis','valide','refuse') NOT NULL DEFAULT 'brouillon'");
    if ($new) $db->exec("UPDATE emploi_du_temps SET statut = 'valide'");   // l'existant reste visible
    return $r;
});
step("emploi_du_temps.commentaire_directeur", fn() => addCol($db, 'emploi_du_temps', 'commentaire_directeur', "TEXT NULL"));
step("emploi_du_temps.cree_par", fn() => addCol($db, 'emploi_du_temps', 'cree_par', "INT NULL"));

$tables = [
 'notifications' => "CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY, destinataire_id INT NOT NULL, type VARCHAR(40) NOT NULL,
    message VARCHAR(500) NOT NULL, lien VARCHAR(60) NULL, lu TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX (destinataire_id, lu)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
 'missions' => "CREATE TABLE IF NOT EXISTS missions (
    id INT AUTO_INCREMENT PRIMARY KEY, titre VARCHAR(200) NOT NULL, description TEXT NULL,
    priorite ENUM('basse','normale','haute','urgente') NOT NULL DEFAULT 'normale', echeance DATE NULL,
    statut ENUM('a_faire','en_cours','pret','valide','refuse') NOT NULL DEFAULT 'a_faire',
    origine ENUM('directeur','secretaire') NOT NULL, cree_par INT NOT NULL,
    reponse_texte TEXT NULL, justification TEXT NULL, commentaire_directeur TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
 'mission_fichiers' => "CREATE TABLE IF NOT EXISTS mission_fichiers (
    id INT AUTO_INCREMENT PRIMARY KEY, mission_id INT NOT NULL, nom_original VARCHAR(255) NOT NULL,
    nom_stocke VARCHAR(100) NOT NULL, uploaded_by INT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (mission_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
 'messages_internes' => "CREATE TABLE IF NOT EXISTS messages_internes (
    id INT AUTO_INCREMENT PRIMARY KEY, expediteur_id INT NOT NULL, destinataire_id INT NOT NULL,
    contenu TEXT NOT NULL, lu TINYINT(1) NOT NULL DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (destinataire_id, lu)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
];
foreach ($tables as $name => $sql) {
    step("Table $name", function () use ($db, $sql) { $db->exec($sql); return 'OK'; });
}

step("Dossier uploads/missions", function () {
    $dir = __DIR__ . '/../uploads/missions/';
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) throw new Exception('création impossible : droits d\'écriture ?');
    if (!is_writable($dir)) throw new Exception('dossier non inscriptible par PHP');
    @file_put_contents($dir . '.htaccess', "Require all denied\nDeny from all\n");
    return 'OK';
});

step("Comptes secrétaire actifs", function () use ($db) {
    $n = (int)$db->query("SELECT COUNT(*) AS n FROM utilisateurs WHERE role = 'secretaire' AND actif = 1")->fetch()['n'];
    if ($n === 0) throw new Exception("aucun compte secrétaire : créez-en un depuis le tableau de bord du directeur (Comptes → Secrétariat)");
    return "$n compte(s)";
});

$ok = !array_filter($log, fn($l) => !$l[0]);
echo '<!DOCTYPE html><meta charset="utf-8"><title>Installation EduLycée v2</title>
<body style="font-family:system-ui;max-width:720px;margin:40px auto;padding:0 16px">
<h2>Installation EduLycée v2</h2>';
foreach ($log as [$good, $label, $msg]) {
    echo '<div style="padding:8px 12px;margin:6px 0;border-radius:8px;background:' . ($good ? '#e6f7ee' : '#fdeaea') . '">'
       . ($good ? '✅ ' : '❌ ') . '<b>' . htmlspecialchars($label) . '</b> — ' . htmlspecialchars($msg) . '</div>';
}
echo $ok ? '<p><b>Tout est en place.</b> Supprimez maintenant ce fichier (api/install_v2.php).</p>'
         : '<p style="color:#b00"><b>Certaines étapes ont échoué.</b> Envoyez-moi ces lignes.</p>';
