-- EduLycée v2 : workflow Directeur / Secrétariat
-- PRÉFÉREZ api/install_v2.php (relançable sans erreur). Ce fichier ne peut être exécuté qu'UNE fois.
USE edulycee;

-- 1) Validation des comptes (enseignants proposés par le secrétariat)
ALTER TABLE utilisateurs
  ADD COLUMN statut ENUM('valide','en_attente','refuse') NOT NULL DEFAULT 'valide',
  ADD COLUMN cree_par INT NULL;

-- 2) Validation des emplois du temps
ALTER TABLE emploi_du_temps
  ADD COLUMN statut ENUM('brouillon','soumis','valide','refuse') NOT NULL DEFAULT 'brouillon',
  ADD COLUMN commentaire_directeur TEXT NULL,
  ADD COLUMN cree_par INT NULL;
UPDATE emploi_du_temps SET statut = 'valide';   -- l'existant reste visible

-- 3) Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  destinataire_id INT NOT NULL,
  type VARCHAR(40) NOT NULL,
  message VARCHAR(500) NOT NULL,
  lien VARCHAR(60) NULL,
  lu TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (destinataire_id, lu)
);

-- 4) Missions (todo list)
CREATE TABLE IF NOT EXISTS missions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titre VARCHAR(200) NOT NULL,
  description TEXT NULL,                 -- consigne
  priorite ENUM('basse','normale','haute','urgente') NOT NULL DEFAULT 'normale',
  echeance DATE NULL,
  statut ENUM('a_faire','en_cours','pret','valide','refuse') NOT NULL DEFAULT 'a_faire',
  origine ENUM('directeur','secretaire') NOT NULL,
  cree_par INT NOT NULL,
  reponse_texte TEXT NULL,               -- description du travail fait
  justification TEXT NULL,
  commentaire_directeur TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mission_fichiers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mission_id INT NOT NULL,
  nom_original VARCHAR(255) NOT NULL,
  nom_stocke VARCHAR(100) NOT NULL,
  uploaded_by INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5) Messagerie directeur <-> secrétaire
CREATE TABLE IF NOT EXISTS messages_internes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  expediteur_id INT NOT NULL,
  destinataire_id INT NOT NULL,
  contenu TEXT NOT NULL,
  lu TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (destinataire_id, lu)
);
