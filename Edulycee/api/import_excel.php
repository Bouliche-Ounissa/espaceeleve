<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

require_once 'config.php';
requireRole(['directeur', 'secretaire', 'professeur']);

$d = json_decode(file_get_contents('php://input'), true);
if (!is_array($d) || empty($d['type']) || empty($d['rows']) || !is_array($d['rows'])) {
    jsonResponse(['error' => 'Format de données invalide'], 422);
}

$type = $d['type'];
$rows = $d['rows'];
$role = $_SESSION['role'];
$db   = getDB();

$inserted = 0;
$updated  = 0;
$errors   = [];

try {
    $db->beginTransaction();

    if ($type === 'eleves') {
        if (!in_array($role, ['directeur', 'secretaire'])) {
            throw new Exception('Accès refusé pour importer des élèves');
        }
        // Précharger les classes (nom -> id)
        $classesMap = [];
        foreach ($db->query("SELECT id, nom FROM classes")->fetchAll() as $c) {
            $classesMap[mb_strtolower(trim($c['nom']))] = (int)$c['id'];
        }

        $stmtCheckU = $db->prepare("SELECT id FROM utilisateurs WHERE username = ?");
        $stmtInsU   = $db->prepare("INSERT INTO utilisateurs (nom, prenom, username, password, role, email, telephone) VALUES (?, ?, ?, ?, 'eleve', ?, ?)");
        $stmtInsE   = $db->prepare("INSERT INTO eleves (utilisateur_id, classe_id, numero_inscription) VALUES (?, ?, ?)");

        foreach ($rows as $idx => $r) {
            $line = $idx + 2;
            $nom      = sanitize($r['nom'] ?? '');
            $prenom   = sanitize($r['prenom'] ?? '');
            $numInsc  = sanitize($r['numero_inscription'] ?? '');
            $classeNm = mb_strtolower(trim($r['classe'] ?? ''));
            $username = sanitize($r['username'] ?? '');
            $email    = sanitize($r['email'] ?? '');
            $tel      = sanitize($r['telephone'] ?? '');

            if (!$nom || !$prenom || !$numInsc) {
                $errors[] = "Ligne $line : Nom, Prénom et N° Inscription obligatoires.";
                continue;
            }
            if (!$username) {
                $baseU = preg_replace('/[^a-z0-9.]/', '', iconv('UTF-8', 'ASCII//TRANSLIT', mb_strtolower($nom . '.' . $prenom)));
                $username = $baseU ?: ('eleve' . rand(1000, 9999));
            }
            // Vérifier doublon username
            $stmtCheckU->execute([$username]);
            if ($stmtCheckU->fetch()) {
                $username .= '_' . substr($numInsc, -4);
            }

            $classeId = $classesMap[$classeNm] ?? null;
            if (!$classeId && !empty($d['default_classe_id'])) {
                $classeId = (int)$d['default_classe_id'];
            }
            if (!$classeId) {
                $errors[] = "Ligne $line ($prenom $nom) : Classe '{$r['classe']}' introuvable.";
                continue;
            }

            $pwdHash = password_hash($numInsc, PASSWORD_DEFAULT);
            $stmtInsU->execute([$nom, $prenom, $username, $pwdHash, $email, $tel]);
            $uid = $db->lastInsertId();
            $stmtInsE->execute([$uid, $classeId, $numInsc]);
            $inserted++;
        }
    } elseif ($type === 'professeurs') {
        if ($role !== 'directeur') {
            throw new Exception('Seul le directeur peut importer des enseignants');
        }
        $stmtCheckU = $db->prepare("SELECT id FROM utilisateurs WHERE username = ?");
        $stmtInsU   = $db->prepare("INSERT INTO utilisateurs (nom, prenom, username, password, role, email, telephone) VALUES (?, ?, ?, ?, 'professeur', ?, ?)");

        foreach ($rows as $idx => $r) {
            $line = $idx + 2;
            $nom      = sanitize($r['nom'] ?? '');
            $prenom   = sanitize($r['prenom'] ?? '');
            $username = sanitize($r['username'] ?? '');
            $email    = sanitize($r['email'] ?? '');
            $tel      = sanitize($r['telephone'] ?? '');
            $pwd      = !empty($r['password']) ? $r['password'] : '123456';

            if (!$nom || !$prenom) {
                $errors[] = "Ligne $line : Nom et Prénom obligatoires.";
                continue;
            }
            if (!$username) {
                $baseU = preg_replace('/[^a-z0-9.]/', '', iconv('UTF-8', 'ASCII//TRANSLIT', mb_strtolower($nom . '.' . $prenom)));
                $username = $baseU ?: ('prof' . rand(100, 999));
            }
            $stmtCheckU->execute([$username]);
            if ($stmtCheckU->fetch()) {
                $errors[] = "Ligne $line : Le nom d'utilisateur '$username' existe déjà.";
                continue;
            }

            $stmtInsU->execute([$nom, $prenom, $username, password_hash($pwd, PASSWORD_DEFAULT), $email, $tel]);
            $inserted++;
        }
    } elseif ($type === 'notes') {
        if (!in_array($role, ['directeur', 'professeur'])) {
            throw new Exception('Accès refusé pour importer des notes');
        }
        $classeId  = (int)($d['classe_id'] ?? 0);
        $matiereId = (int)($d['matiere_id'] ?? 0);
        $trimestre = (int)($d['trimestre'] ?? 1);
        $profId    = (int)$_SESSION['user_id'];

        if (!$classeId || !$matiereId) {
            throw new Exception('Classe et matière obligatoires pour l'import des notes');
        }

        // Récupérer les élèves de la classe indexés par numero_inscription et par "nom prenom"
        $stmtE = $db->prepare("SELECT e.id as eleve_id, e.numero_inscription, u.nom, u.prenom FROM eleves e JOIN utilisateurs u ON u.id = e.utilisateur_id WHERE e.classe_id = ?");
        $stmtE->execute([$classeId]);
        $byNum  = [];
        $byName = [];
        foreach ($stmtE->fetchAll() as $el) {
            if ($el['numero_inscription']) {
                $byNum[mb_strtolower(trim($el['numero_inscription']))] = (int)$el['eleve_id'];
            }
            $k1 = mb_strtolower(trim($el['nom'] . ' ' . $el['prenom']));
            $k2 = mb_strtolower(trim($el['prenom'] . ' ' . $el['nom']));
            $byName[$k1] = (int)$el['eleve_id'];
            $byName[$k2] = (int)$el['eleve_id'];
        }

        $stmtNote = $db->prepare("
            INSERT INTO notes (eleve_id, matiere_id, professeur_id, trimestre, type_note, valeur, appreciation)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), appreciation = COALESCE(VALUES(appreciation), appreciation)
        ");

        foreach ($rows as $idx => $r) {
            $line = $idx + 2;
            $num  = mb_strtolower(trim((string)($r['numero_inscription'] ?? '')));
            $nomC = mb_strtolower(trim((string)($r['eleve'] ?? ($r['nom'] ?? '') . ' ' . ($r['prenom'] ?? ''))));

            $eleveId = $byNum[$num] ?? ($byName[$nomC] ?? null);
            if (!$eleveId) {
                $errors[] = "Ligne $line : Élève introuvable dans cette classe ($num / $nomC).";
                continue;
            }

            $appr = !empty($r['appreciation']) ? sanitize($r['appreciation']) : null;
            $types = ['DS1', 'DS2', 'DM', 'TP'];
            $hasAny = false;
            foreach ($types as $tNote) {
                $rawVal = $r[$tNote] ?? ($r[strtolower($tNote)] ?? null);
                if ($rawVal !== null && $rawVal !== '') {
                    $val = (float)str_replace(',', '.', (string)$rawVal);
                    if ($val < 0 || $val > 20) {
                        $errors[] = "Ligne $line : Note $tNote ($val) hors intervalle [0-20].";
                        continue;
                    }
                    $stmtNote->execute([$eleveId, $matiereId, $profId, $trimestre, $tNote, $val, $appr]);
                    $hasAny = true;
                }
            }
            // Support colonne générique "note" -> DS1
            if (!$hasAny && isset($r['note']) && $r['note'] !== '') {
                $val = (float)str_replace(',', '.', (string)$r['note']);
                if ($val >= 0 && $val <= 20) {
                    $typeDef = !empty($d['type_note']) ? $d['type_note'] : 'DS1';
                    $stmtNote->execute([$eleveId, $matiereId, $profId, $trimestre, $typeDef, $val, $appr]);
                    $hasAny = true;
                }
            }
            if ($hasAny) $inserted++;
        }
    } else {
        throw new Exception("Type d'import inconnu : $type");
    }

    $db->commit();
    jsonResponse([
        'success'  => true,
        'inserted' => $inserted,
        'errors'   => $errors,
        'message'  => "$inserted ligne(s) importée(s) avec succès."
    ]);
} catch (Exception $e) {
    if ($db->inTransaction()) $db->rollBack();
    jsonResponse(['error' => $e->getMessage()], 400);
}
