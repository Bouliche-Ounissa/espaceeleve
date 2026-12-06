<?php

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
 
require_once 'config.php';
 

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    requireRole(['directeur', 'secretaire', 'professeur']);
} else {
    requireRole(['directeur', 'secretaire']);
}
 
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if (isset($_GET['id'])) {
        $stmt = $db->prepare("
            SELECT u.id, u.nom, u.prenom, u.username, u.role, u.email, u.telephone, u.date_naissance, u.actif,
                   e.id as eleve_id, e.numero_inscription, e.classe_id, c.nom as classe_nom
            FROM utilisateurs u
            LEFT JOIN eleves e ON e.utilisateur_id = u.id
            LEFT JOIN classes c ON c.id = e.classe_id
            WHERE u.id = ?
        ");
        $stmt->execute([(int)$_GET['id']]);
        $user = $stmt->fetch();
        if (!$user) jsonResponse(['error' => 'Utilisateur introuvable'], 404);
        jsonResponse($user);
    }
 
    $role     = $_GET['role']     ?? null;
    $statut   = $_GET['statut']   ?? null;
    $classeId = isset($_GET['classe_id']) ? (int)$_GET['classe_id'] : null;
 
    $sql  = "SELECT u.id, u.nom, u.prenom, u.username, u.role, u.email, u.actif, u.statut, u.created_at,
                    e.id as eleve_id, e.numero_inscription, e.classe_id, c.nom as classe_nom
             FROM utilisateurs u
             LEFT JOIN eleves e ON e.utilisateur_id = u.id
             LEFT JOIN classes c ON c.id = e.classe_id";
    $params = [];
    $where  = [];
 
    if ($role)     { $where[] = "u.role = ?";    $params[] = $role; }
    if ($classeId) { $where[] = "e.classe_id = ?"; $params[] = $classeId; }
    if ($statut)   { $where[] = "u.statut = ?";    $params[] = $statut; }
    if ($where)    { $sql .= " WHERE " . implode(" AND ", $where); }
 
    $sql .= " ORDER BY u.nom";
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    jsonResponse($stmt->fetchAll());
}
 
if ($method === 'POST') {
    $d = json_decode(file_get_contents('php://input'), true);
    

    $password_choisi_par_directeur = !empty($d['password']) ? $d['password'] : '123456';
    
    $password_final = password_hash($password_choisi_par_directeur, PASSWORD_DEFAULT);
 
    $role = $d['role'] ?? '';
 
    if ($role === 'professeur' || $role === 'directeur' || $role === 'secretaire') {
        $isSecr = ($_SESSION['role'] === 'secretaire');
        if ($isSecr && $role !== 'professeur') {
            jsonResponse(['error' => 'Le secrétariat ne peut proposer que des enseignants'], 403);
        }
        // Enseignant proposé par le secrétariat => en attente de validation du directeur
        $statut = $isSecr ? 'en_attente' : 'valide';
        $actif  = $isSecr ? 0 : 1;
        $stmt = $db->prepare("INSERT INTO utilisateurs (nom, prenom, username, password, role, email, actif, statut, cree_par) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            sanitize($d['nom']),
            sanitize($d['prenom']),
            sanitize($d['username']),
            $password_final,
            $role,
            sanitize($d['email'] ?? ''),
            $actif, $statut, (int)$_SESSION['user_id']
        ]);
        $newId = $db->lastInsertId();
        if ($isSecr) {
            notify($db, 'directeur', 'validation_prof',
                "Nouvel enseignant à valider : " . sanitize($d['prenom']) . " " . sanitize($d['nom']), 'validations');
        }
        jsonResponse(['success' => true, 'id' => $newId, 'statut' => $statut]);
    }
   elseif ($role === 'eleve') {
        try {
            $db->beginTransaction();
 
           
            $num_inscription = sanitize($d['numero_inscription'] ?? '');
 
            $password_eleve = password_hash($num_inscription, PASSWORD_DEFAULT);
            
            $stmtU = $db->prepare("INSERT INTO utilisateurs (nom, prenom, username, password, role) VALUES (?, ?, ?, ?, 'eleve')");
            $stmtU->execute([
                sanitize($d['nom']),
                sanitize($d['prenom']),
                sanitize($d['username']),
                $password_eleve 
            ]);
            $userId = $db->lastInsertId();
 
            
            $stmtE = $db->prepare("INSERT INTO eleves (utilisateur_id, classe_id, numero_inscription) VALUES (?, ?, ?)");
            $stmtE->execute([
                $userId,
                (int)$d['classe_id'],
                $num_inscription
            ]);
 
            $db->commit();
            if ($_SESSION['role'] === 'secretaire') {
                notify($db, 'directeur', 'nouvel_eleve',
                    "Élève inscrit par le secrétariat : " . sanitize($d['prenom']) . " " . sanitize($d['nom']), 'eleves');
            }
            jsonResponse(['success' => true, 'id' => $userId]);
        } catch (Exception $e) {
            $db->rollBack();
            jsonResponse(['error' => 'Erreur : ' . $e->getMessage()], 500);
        }
    
    }
}

if ($method === 'PUT') {
    $d = json_decode(file_get_contents('php://input'), true);
    if (!isset($d['id'])) jsonResponse(['error' => 'ID requis'], 422);

    // Validation / refus d'un enseignant : directeur uniquement
    if (isset($d['action']) && in_array($d['action'], ['approuver', 'refuser'])) {
        if ($_SESSION['role'] !== 'directeur') jsonResponse(['error' => 'Réservé au directeur'], 403);
        $st = $db->prepare("SELECT nom, prenom, cree_par FROM utilisateurs WHERE id = ? AND role = 'professeur' AND statut = 'en_attente'");
        $st->execute([(int)$d['id']]);
        $prof = $st->fetch();
        if (!$prof) jsonResponse(['error' => 'Aucune demande en attente pour cet enseignant'], 404);
        $ok = $d['action'] === 'approuver';
        $db->prepare("UPDATE utilisateurs SET statut = ?, actif = ? WHERE id = ?")
           ->execute([$ok ? 'valide' : 'refuse', $ok ? 1 : 0, (int)$d['id']]);
        if ($prof['cree_par']) {
            notify($db, (int)$prof['cree_par'], 'validation_prof',
                "Enseignant " . $prof['prenom'] . " " . $prof['nom'] . " : " . ($ok ? 'validé' : 'refusé') . " par le directeur", 'profs');
        }
        jsonResponse(['success' => true]);
    }
    if ($_SESSION['role'] === 'secretaire') {
        $chk = $db->prepare("SELECT role FROM utilisateurs WHERE id = ?");
        $chk->execute([(int)$d['id']]);
        $r = $chk->fetch();
        if (!$r || $r['role'] !== 'eleve') jsonResponse(['error' => 'Le secrétariat ne peut modifier que des élèves'], 403);
    }

    $stmt = $db->prepare("UPDATE utilisateurs SET nom = ?, prenom = ?, email = ?, actif = ? WHERE id = ?");
    $stmt->execute([
        sanitize($d['nom']),
        sanitize($d['prenom']),
        sanitize($d['email'] ?? ''),
        (int)($d['actif'] ?? 1),
        (int)$d['id']
    ]);
 
    jsonResponse(['success' => true, 'message' => 'Utilisateur mis à jour']);
}
 

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'id requis'], 422);
 
  
    $stmt = $db->prepare("SELECT role FROM utilisateurs WHERE id = ?");
    $stmt->execute([$id]);
    $u = $stmt->fetch();
    
    if (!$u) jsonResponse(['error' => 'Utilisateur introuvable'], 404);
    if ($u['role'] === 'directeur') jsonResponse(['error' => 'Impossible de supprimer le directeur'], 403);
    if ($_SESSION['role'] === 'secretaire' && $u['role'] !== 'eleve') {
        jsonResponse(['error' => 'Le secrétariat ne peut supprimer que des élèves'], 403);
    }
 
    $db->prepare("DELETE FROM utilisateurs WHERE id = ?")->execute([$id]);
    jsonResponse(['success' => true, 'message' => 'Utilisateur supprimé']);
}