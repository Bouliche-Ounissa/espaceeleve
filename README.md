# EduLycée

Application web de gestion d'un lycée : élèves, enseignants, classes, matières, emplois du temps, notes, absences et messagerie.
Elle gère quatre rôles : **directeur**, **secrétariat**, **professeur** et **élève**.

**Technologies :** HTML / CSS / JavaScript (sans framework) · PHP (API JSON) · MySQL.

---

## 1. Installation

1. Copiez le dossier du projet dans le répertoire du serveur web (ex. `htdocs/edulycee` avec XAMPP/WAMP, ou `/var/www/html/edulycee`).
2. Vérifiez la connexion à la base dans `api/config.php` (hôte, nom de la base `edulycee`, utilisateur, mot de passe).
3. Importez d'abord la base d'origine, puis lancez la mise à jour v2 :
   - ouvrez `http://localhost/edulycee/api/install_v2.php` ;
   - chaque ligne doit afficher ✅ (le script peut être relancé sans risque) ;
   - **supprimez ensuite `api/install_v2.php`**.
   (`database_update_v2.sql` fait la même chose, mais ne peut être exécuté qu'une seule fois.)
4. Vérifiez que PHP peut écrire dans `uploads/missions/` (fichiers joints aux missions).
5. Ouvrez `http://localhost/edulycee/` et connectez-vous.

> Il faut au moins un compte **secrétaire** actif. Le directeur peut le créer depuis *Comptes → Secrétariat*.

---

## 2. Fonctionnement par rôle

### Secrétariat (`secretariat.html`)
| Fonction | Détail |
|---|---|
| **Élèves** | Ajout direct en base (formulaire ou import Excel). Le directeur est notifié. |
| **Enseignants** | Le secrétariat *propose* un enseignant : le compte reste **en attente** (connexion impossible) jusqu'à validation du directeur. |
| **Emplois du temps** | Création des créneaux en **brouillon**, puis **soumission** par classe au directeur. Un créneau refusé peut être corrigé et resoumis. |
| **Mes missions** | Todo list : missions demandées par le directeur + missions ajoutées par la secrétaire. Pour chacune : description du travail, justification, fichiers joints et statut (À faire / En cours / Prêt). |
| **Messagerie** | Discussion privée avec le directeur. |
| **Export** | Liste des élèves et des enseignants en Excel (.xlsx) ou CSV. |

### Directeur (`dashboard.html`)
| Fonction | Détail |
|---|---|
| **Validations** | Approuver / refuser les enseignants proposés. Valider, refuser (avec motif) ou modifier les créneaux soumis. |
| **Missions** | Générer des missions pour le secrétariat (titre, priorité, échéance, consigne, fichier), suivre l'avancement en pourcentage, **valider** ou **renvoyer** (avec commentaire) le travail marqué « Prêt ». |
| **Messagerie** | Discussion privée avec le secrétariat. |
| **Export** | Listes élèves et professeurs en Excel / CSV. |
| **Gestion complète** | Comptes, classes, matières, emplois du temps (ses créneaux sont publiés directement). |

### Notifications (🔔)
Les deux rôles reçoivent une notification pour : nouvel élève, enseignant à valider, emploi du temps soumis ou décidé, mission créée / prête / validée. Un clic sur la notification ouvre la page concernée.

### Professeurs et élèves
Ils ne voient que les créneaux d'emploi du temps **validés** par le directeur.

---

## 3. Cycle de vie

```
Enseignant :      proposé (secrétariat) → en attente → approuvé / refusé (directeur)
Emploi du temps : brouillon → soumis → validé / refusé (+ motif) → resoumis
Mission :         à faire → en cours → prêt → validée / à reprendre (+ commentaire)
```

---

## 4. Structure du projet

```
index.html, script.js, style.css      Page de connexion
dashboard.html / .js / .css           Interface directeur
secretariat.html / .js                Interface secrétariat
teacher-*.* · eleve-lycee.*           Interfaces professeur et élève
workflow.js                           Missions, messagerie, notifications,
                                      validations, EDT secrétariat, exports
api/
  config.php                          Connexion BDD, sessions, notify()
  login.php, me.php                   Authentification / session
  users.php                           Comptes (+ validation des enseignants)
  edt.php                             Emplois du temps (soumettre/valider/refuser)
  missions.php                        Missions et fichiers joints
  notifications.php                   Notifications
  internal_messages.php               Messagerie directeur ↔ secrétariat
  classes.php, matieres.php, notes.php, absences.php, messages.php
  import_excel.php                    Import d'élèves
  install_v2.php                      Mise à jour de la base (à supprimer après usage)
uploads/missions/                     Fichiers joints (accès direct interdit)
database_update_v2.sql                Alternative SQL à install_v2.php
```

---

## 5. API v2 (résumé)

| Endpoint | Méthodes | Rôles |
|---|---|---|
| `users.php?role=professeur&statut=en_attente` | GET | directeur, secrétariat |
| `users.php` `{id, action: approuver\|refuser}` | PUT | directeur |
| `edt.php` `{action: soumettre\|valider\|refuser\|modifier}` | PUT | secrétariat (soumettre) / directeur |
| `missions.php` | GET, POST, PUT, DELETE | directeur, secrétariat |
| `missions.php?download=<id>` | GET | directeur, secrétariat |
| `notifications.php` | GET, PUT | directeur, secrétariat |
| `internal_messages.php?contacts=1` / `?with=<id>` / POST | GET, POST | directeur, secrétariat |

Fichiers joints autorisés : pdf, doc(x), xls(x), csv, ppt(x), txt, png, jpg — 10 Mo maximum.

---

## 6. Dépannage

| Symptôme | Cause probable / solution |
|---|---|
| Bannière rouge « Erreur serveur sur … » | Base non mise à jour : ouvrez `api/install_v2.php`, puis Ctrl+F5. Détail dans la console (F12). |
| Les nouvelles pages n'apparaissent pas | Cache du navigateur (Ctrl+F5) ou ancien dossier sur le serveur. |
| « Ce compte est en attente de validation » | L'enseignant n'a pas encore été approuvé par le directeur. |
| Impossible d'envoyer un fichier | Droits d'écriture sur `uploads/missions/`, taille > 10 Mo ou extension non autorisée. |
| Pas d'interlocuteur dans la messagerie | Aucun compte du rôle opposé n'est actif. |
| Jours de l'EDT mal triés | Jours gérés : Dimanche → Jeudi ; le tri SQL de `edt.php` est basé sur Lundi → Samedi. |

---

## 7. Sécurité — à faire avant mise en production

- Supprimer `api/install_v2.php`.
- Changer les mots de passe par défaut et ceux de la base de données.
- Restreindre `Access-Control-Allow-Origin: *` dans les fichiers `api/*.php` à votre domaine.
- Activer HTTPS et sauvegarder régulièrement la base.
