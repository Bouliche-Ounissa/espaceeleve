# 🎓 CodeLearn : plateforme d'apprentissage des langages de programmation

Application de bureau **Java Swing** (interface moderne blanche et bleue) connectée à une base **PostgreSQL**.
Projet du module **Interaction Homme-Machine (IHM)**.

---

## 📌 Présentation

CodeLearn permet à des **apprenants** de suivre des parcours d'apprentissage (Java, Python, C, JavaScript…)
créés par des **professeurs**. Chaque langage est présenté sous forme de **blocs** : l'apprenant choisit un langage,
puis le bloc d'un professeur, puis progresse **niveau par niveau**.

Un niveau contient :
- des **cours** (avec exemple d'application, exemples de code et ressources),
- des **exercices** associés aux notions,
- un **test final** noté sur 20.

Quand l'apprenant réussit le test, le **professeur valide le niveau** et le niveau suivant se débloque automatiquement.

---

## 👥 Rôles et fonctionnalités

### 🧑‍🎓 Apprenant
- Tableau de bord avec statistiques (langages suivis, niveaux validés, tests et exercices réussis).
- Choix d'un langage, puis d'un professeur parmi plusieurs propositions.
- Suivi de plusieurs langages en même temps.
- Frise de progression et barres d'avancement par langage.
- Lecture des cours (mise en forme HTML, code sur fond sombre, liens cliquables).
- Exercices avec correction immédiate.
- Test final en QCM : note sur 20, nombre de tentatives limité (1 à 3), délai entre deux tentatives.
- Niveaux verrouillés tant que le précédent n'est pas validé.

### 👨‍🏫 Professeur
- Choisit un langage existant ou en crée un nouveau.
- Crée des blocs (niveaux) : titre, seuil de réussite, tentatives maximum, délai entre tentatives.
- Ajoute des cours (saisie ou **import Word / PDF / texte**), des exemples de code et des ressources.
- Crée des exercices liés à un cours (notion).
- Crée le test final (questions QCM avec points).
- Tableau de bord avec alerte « apprenants en attente de validation ».
- Suivi des inscrits (recherche, statut, tentatives, meilleure note) et **validation des niveaux**.

### 🛠 Administrateur
- Liste des utilisateurs : activer ou désactiver un compte.
- Gestion des langages (ajout et suppression).

---

## 🧰 Technologies

| Élément | Technologie |
|---|---|
| Langage | Java 17+ |
| Interface | Swing + FlatLaf (thème clair personnalisé) |
| Base de données | PostgreSQL |
| Accès aux données | JDBC (driver PostgreSQL 42.7) |
| Sécurité des mots de passe | BCrypt (jBCrypt) |
| Import de cours | Apache PDFBox (PDF) et Apache POI (Word .docx) |
| Gestion du projet | Maven |

---

## 📁 Structure du projet

```
CodeLearn/
├── pom.xml
├── README.md
├── sql/
│   └── schema.sql               # création des tables, triggers, admin et langages
└── src/main/
    ├── java/app/
    │   ├── Main.java            # point d'entrée
    │   ├── Db.java              # accès PostgreSQL + déblocage du niveau suivant
    │   ├── User.java            # utilisateur connecté
    │   ├── Ui.java              # thème, composants graphiques réutilisables
    │   ├── LoginFrame.java      # connexion et inscription
    │   ├── MainFrame.java       # fenêtre principale (en-tête, navigation)
    │   ├── StudentPanel.java    # interface apprenant
    │   ├── TeacherPanel.java    # interface professeur
    │   └── AdminPanel.java      # interface administrateur
    └── resources/
        └── db.properties        # paramètres de connexion à la base
```

---

## 🚀 Installation et lancement (IntelliJ IDEA)

### 1. Prérequis
- JDK 17 ou plus
- PostgreSQL installé et démarré
- IntelliJ IDEA
- Une connexion Internet (pour le premier chargement Maven)

### 2. Créer la base de données
Dans pgAdmin ou `psql` :
```sql
CREATE DATABASE plateforme;
```
Puis, dans IntelliJ (onglet **Database**), connecte-toi à `plateforme`, ouvre une *Query Console*
et exécute le contenu de **`sql/schema.sql`**.

### 3. (Optionnel) Données de démonstration
Exécute ensuite le script de données de démo (professeurs, apprenants, cours, tests, progression).

### 4. Configurer la connexion
Modifie `src/main/resources/db.properties` :
```properties
url=jdbc:postgresql://localhost:5432/plateforme
user=postgres
password=TON_MOT_DE_PASSE
```

### 5. Ouvrir et lancer
1. **File → Open** → choisir le dossier du projet (celui qui contient `pom.xml`).
2. Cliquer sur **Load** dans la notification « Maven build script found » (ou clic droit sur `pom.xml` → *Maven → Reload project*).
3. Vérifier le SDK : **File → Project Structure → Project → SDK = 17 ou plus**.
4. Ouvrir `Main.java` et cliquer sur ▶ **Run 'Main.main()'**.

---

## 🔑 Comptes

| Rôle | Email | Mot de passe |
|---|---|---|
| Administrateur | `admin@plateforme.dz` | `Admin@123` |

Comptes de démonstration (si le script de démo a été exécuté), mot de passe **`Demo@123`** :

| Rôle | Email |
|---|---|
| Apprenant | `etudiant@demo.dz` |
| Apprenant | `etudiant2@demo.dz` |
| Professeur Java | `prof.java@demo.dz` |
| Professeur Java (2) | `prof.java2@demo.dz` |
| Professeur Python | `prof.python@demo.dz` |

Les écrans de connexion proposent aussi des boutons d'**accès rapide** pour la démonstration.
Tout nouvel utilisateur peut créer un compte **Apprenant** ou **Professeur** depuis l'écran « S'inscrire ».

---

## 🔄 Scénario de démonstration

1. **Professeur** : connexion → ajouter un langage → créer un niveau → ajouter un cours, un exercice et un test avec des questions QCM.
2. **Apprenant** : connexion → choisir un langage → choisir le bloc du professeur → ouvrir le niveau 1 → lire le cours, faire les exercices, passer le test.
3. **Professeur** : onglet *Suivi des apprenants* → sélectionner l'apprenant → **Valider le niveau**.
4. **Apprenant** : le niveau 1 passe en « Validé » et le niveau 2 se débloque automatiquement.

---

## 🗄 Base de données (résumé)

| Table | Rôle |
|---|---|
| `utilisateur` | comptes (ADMIN / ENSEIGNANT / APPRENANT), mot de passe haché BCrypt |
| `langage` | langages proposés |
| `enseignant_langage` | langages enseignés par chaque professeur |
| `inscription_langage` | langage + professeur choisis par l'apprenant |
| `niveau` | blocs d'un professeur (ordre, seuil, tentatives, délai) |
| `cours`, `exemple_code`, `ressource` | contenus pédagogiques |
| `exercice`, `resultat_exercice` | exercices et résultats |
| `test`, `question`, `option_reponse` | test final QCM |
| `tentative_test`, `reponse_apprenant` | passages de test (note sur 20) |
| `progression_niveau` | statut : VERROUILLE, EN_COURS, VALIDE |

Des **triggers** garantissent les règles métier : rôle correct, professeur titulaire du langage,
apprenant inscrit, niveau accessible et nombre maximum de tentatives.

---

## 🎨 Principes IHM appliqués

- **Visibilité de l'état du système** : barres de progression, frise des niveaux, badges de statut, statistiques.
- **Retour d'information** : messages d'erreur directement dans les formulaires, correction immédiate des exercices.
- **Reconnaissance plutôt que mémorisation** : blocs cliquables avec icônes et couleurs par langage.
- **Prévention des erreurs** : confirmations avant inscription ou suppression, niveaux verrouillés expliqués, bouton « afficher le mot de passe ».
- **Cohérence** : une seule palette (blanc et bleu), mêmes composants et même bouton « Retour » partout.
- **Efficacité** : raccourci clavier `Alt + ←` pour revenir en arrière, accès rapide aux comptes de démo, recherche dans les tableaux.
- **Esthétique et minimalisme** : cartes arrondies avec ombre légère, beaucoup d'espace blanc, une couleur d'accent.
- **États vides guidés** : chaque liste vide explique quoi faire ensuite.

---

## 🧯 Problèmes fréquents

| Problème | Solution |
|---|---|
| Erreurs « package … does not exist » | Maven n'a pas chargé les dépendances : *Maven → Reload project* |
| `password authentication failed` | Mauvais mot de passe dans `db.properties` |
| `relation "utilisateur" does not exist` | `schema.sql` n'a pas été exécuté sur la base `plateforme` |
| Erreur au rejeu du script SQL | Refaire `DROP DATABASE plateforme; CREATE DATABASE plateforme;` puis relancer le script |
| Emojis affichés en carrés | Police sans emojis : utiliser Windows 10/11 (Segoe UI Emoji) |

---

## ⚠️ Limites connues

- Le test final ne gère que les **QCM** (pas de questions de code corrigées automatiquement).
- Les exercices sont corrigés par **comparaison avec la solution attendue**.
- La durée du test est indicative (pas de chronomètre).
- Application de bureau : une instance de base PostgreSQL est nécessaire.

---

## 📄 Licence

Projet pédagogique, module Interaction Homme-Machine.