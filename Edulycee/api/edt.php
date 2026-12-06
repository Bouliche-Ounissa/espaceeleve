<?php

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
 
require_once 'config.php';
 
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
 

if ($method === 'GET') {
    requireRole(['directeur', 'secretaire', 'professeur', 'eleve']);
 
   
    $classe_id = isset($_GET['classe_id']) ? (int)$_GET['classe_id'] : null;
    $prof_id   = isset($_GET['prof_id']) ? (int)$_GET['prof_id'] : null;
 
    if (!$classe_id && !$prof_id && isLoggedIn()) {
        if ($_SESSION['role'] === 'eleve') {
            $classe_id = (int)$_SESSION['classe_id'];
        } elseif ($_SESSION['role'] === 'professeur') {
            $prof_id = (int)$_SESSION['user_id'];
        }
    }
 
    if ($_SESSION['role'] === 'eleve') {
        if (empty($_SESSION['classe_id'])) {
            jsonResponse(['error' => 'Aucune classe assignée à votre compte'], 403);
        }
        if ($classe_id && $classe_id !== (int)$_SESSION['classe_id']) {
            jsonResponse(['error' => 'Accès restreint à votre classe'], 403);
        }
        $classe_id = (int)$_SESSION['classe_id']; 
    }
 
   
    // Élèves et professeurs ne voient que les créneaux validés par le directeur
    $onlyValid = in_array($_SESSION['role'], ['eleve', 'professeur']) ? "AND edt.statut = 'valide'" : "";

    if ($classe_id) {
        $stmt = $db->prepare("
            SELECT edt.id, edt.jour, edt.heure_debut, edt.heure_fin, edt.salle, edt.statut, edt.commentaire_directeur,
                   m.id as matiere_id, m.nom as matiere_nom, m.icone as icone,
                   u.nom as prof_nom, u.prenom as prof_prenom,
                   a.classe_id, c.nom as classe_nom
            FROM emploi_du_temps edt
            JOIN assignations a ON a.id = edt.assignation_id
            JOIN matieres m      ON m.id = a.matiere_id
            JOIN utilisateurs u  ON u.id = a.professeur_id
            JOIN classes c       ON c.id = a.classe_id
            WHERE a.classe_id = ? $onlyValid
            ORDER BY FIELD(edt.jour,'Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'), edt.heure_debut
        ");
        $stmt->execute([$classe_id]);
        jsonResponse($stmt->fetchAll());
    }
 
    
    if ($prof_id) {
        $stmt = $db->prepare("
            SELECT edt.id, edt.jour, edt.heure_debut, edt.heure_fin, edt.salle, edt.statut, edt.commentaire_directeur,
                   m.id as matiere_id, m.nom as matiere_nom, m.icone as icone,
                   a.classe_id, c.nom as classe_nom
            FROM emploi_du_temps edt
            JOIN assignations a ON a.id = edt.assignation_id
            JOIN matieres m     ON m.id = a.matiere_id
            JOIN classes c      ON c.id = a.classe_id
            WHERE a.professeur_id = ? $onlyValid
            ORDER BY FIELD(edt.jour,'Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'), edt.heure_debut
        ");
        $stmt->execute([$prof_id]);
        jsonResponse($stmt->fetchAll());
    }
 
    jsonResponse(['error' => 'Paramètre classe_id ou prof_id manquant'], 422);
}
 

if ($method === 'POST') {
    requireRole(['directeur', 'secretaire']);
    $isDir = ($_SESSION['role'] === 'directeur');
    $d = json_decode(file_get_contents('php://input'), true);

    if (empty($d['professeur_id']) || empty($d['matiere_id']) || empty($d['classe_id']) || empty($d['jour'])) {
        jsonResponse(['error' => 'Données incomplètes'], 422);
    }

    // Seuls les enseignants validés peuvent être planifiés
    $chkP = $db->prepare("SELECT id FROM utilisateurs WHERE id = ? AND role = 'professeur' AND statut = 'valide'");
    $chkP->execute([(int)$d['professeur_id']]);
    if (!$chkP->fetch()) jsonResponse(['error' => 'Enseignant non validé ou introuvable'], 422);

    $stmtA = $db->prepare("SELECT id FROM assignations WHERE professeur_id=? AND matiere_id=? AND classe_id=?");
    $stmtA->execute([(int)$d['professeur_id'], (int)$d['matiere_id'], (int)$d['classe_id']]);
    $assignation = $stmtA->fetch();

    if (!$assignation) {
        $ins = $db->prepare("INSERT INTO assignations (professeur_id, matiere_id, classe_id, heures_semaine) VALUES (?,?,?,?)");
        $ins->execute([(int)$d['professeur_id'], (int)$d['matiere_id'], (int)$d['classe_id'], (int)($d['heures_semaine'] ?? 2)]);
        $assignationId = $db->lastInsertId();
    } else {
        $assignationId = $assignation['id'];
    }

    // Le directeur publie directement ; la secrétaire crée un brouillon
    $stmt = $db->prepare("
        INSERT INTO emploi_du_temps (assignation_id, jour, heure_debut, heure_fin, salle, statut, cree_par)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        $assignationId, $d['jour'], $d['heure_debut'], $d['heure_fin'], $d['salle'] ?? null,
        $isDir ? 'valide' : 'brouillon', (int)$_SESSION['user_id']
    ]);

    jsonResponse(['success' => true, 'id' => $db->lastInsertId(), 'message' => 'Créneau ajouté']);
}

// PUT : soumettre (secrétaire) / valider, refuser, modifier (directeur)
if ($method === 'PUT') {
    requireRole(['directeur', 'secretaire']);
    $d = json_decode(file_get_contents('php://input'), true);
    $action = $d['action'] ?? '';
    $classeId = (int)($d['classe_id'] ?? 0);

    if ($action === 'soumettre') {
        if (!$classeId) jsonResponse(['error' => 'classe_id requis'], 422);
        $st = $db->prepare("UPDATE emploi_du_temps edt JOIN assignations a ON a.id = edt.assignation_id
                            SET edt.statut = 'soumis', edt.commentaire_directeur = NULL
                            WHERE a.classe_id = ? AND edt.statut IN ('brouillon','refuse')");
        $st->execute([$classeId]);
        if ($st->rowCount() === 0) jsonResponse(['error' => 'Aucun créneau à soumettre'], 422);
        $c = $db->prepare("SELECT nom FROM classes WHERE id = ?"); $c->execute([$classeId]);
        notify($db, 'directeur', 'edt_soumis', "Emploi du temps de " . ($c->fetch()['nom'] ?? 'une classe') . " soumis pour validation", 'validations');
        jsonResponse(['success' => true, 'soumis' => $st->rowCount()]);
    }

    requireRole('directeur');

    if ($action === 'valider' || $action === 'refuser') {
        if (!$classeId) jsonResponse(['error' => 'classe_id requis'], 422);
        $ok = $action === 'valider';
        $st = $db->prepare("UPDATE emploi_du_temps edt JOIN assignations a ON a.id = edt.assignation_id
                            SET edt.statut = ?, edt.commentaire_directeur = ?
                            WHERE a.classe_id = ? AND edt.statut = 'soumis'");
        $st->execute([$ok ? 'valide' : 'refuse', $ok ? null : trim($d['commentaire'] ?? ''), $classeId]);
        $c = $db->prepare("SELECT nom FROM classes WHERE id = ?"); $c->execute([$classeId]);
        $nom = $c->fetch()['nom'] ?? 'la classe';
        $q = $db->prepare("SELECT DISTINCT edt.cree_par FROM emploi_du_temps edt JOIN assignations a ON a.id = edt.assignation_id WHERE a.classe_id = ? AND edt.cree_par IS NOT NULL");
        $q->execute([$classeId]);
        foreach ($q->fetchAll() as $r) {
            notify($db, (int)$r['cree_par'], 'edt_decision',
                "Emploi du temps de $nom " . ($ok ? 'validé' : 'refusé') . ($ok || empty($d['commentaire']) ? '' : ' : ' . trim($d['commentaire'])), 'edt');
        }
        jsonResponse(['success' => true]);
    }

    if ($action === 'modifier') {
        if (empty($d['id'])) jsonResponse(['error' => 'ID requis'], 422);
        $db->prepare("UPDATE emploi_du_temps SET jour = ?, heure_debut = ?, heure_fin = ?, salle = ? WHERE id = ?")
           ->execute([$d['jour'], $d['heure_debut'], $d['heure_fin'], $d['salle'] ?? null, (int)$d['id']]);
        jsonResponse(['success' => true]);
    }

    jsonResponse(['error' => 'Action inconnue'], 422);
}

if ($method === 'DELETE') {
    requireRole(['directeur', 'secretaire']);
    $id = (int)($_GET['id'] ?? 0);
 
    if (!$id) jsonResponse(['error' => 'ID requis'], 422);
    if ($_SESSION['role'] === 'secretaire') {
        $chk = $db->prepare("SELECT statut FROM emploi_du_temps WHERE id = ?");
        $chk->execute([$id]);
        $row = $chk->fetch();
        if (!$row || in_array($row['statut'], ['valide', 'soumis'])) {
            jsonResponse(['error' => 'Seuls les brouillons ou créneaux refusés peuvent être supprimés'], 403);
        }
    }
 
    $stmt = $db->prepare("DELETE FROM emploi_du_temps WHERE id = ?");
    $stmt->execute([$id]);
 
    jsonResponse(['success' => true, 'message' => 'Créneau supprimé']);
}