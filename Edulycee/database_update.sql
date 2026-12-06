-- Mise à jour de la base de données EduLycée (Ajout du rôle Secrétaire)
USE edulycee;

-- Modifier l'ENUM de la colonne role dans la table utilisateurs pour inclure 'secretaire'
ALTER TABLE utilisateurs 
MODIFY COLUMN role ENUM('directeur', 'secretaire', 'professeur', 'eleve') NOT NULL;
