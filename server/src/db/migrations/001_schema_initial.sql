-- Schéma initial d'Émarge (brief §6, D02).

CREATE TYPE profil_utilisateur AS ENUM ('apprenant', 'formateur', 'gestionnaire');
CREATE TYPE statut_seance AS ENUM ('planifiee', 'ouverte', 'cloturee', 'annulee');
CREATE TYPE statut_emargement AS ENUM ('en_attente', 'present', 'en_retard', 'absent', 'excuse');
CREATE TYPE role_emargement AS ENUM ('apprenant', 'formateur');

-- Comptes connus d'Émarge. `sub_keycloak` est rempli à la première connexion,
-- par rapprochement sur `identifiant` (preferred_username, brief 12.6).
CREATE TABLE utilisateur (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_keycloak  text UNIQUE,
  identifiant   text NOT NULL UNIQUE,
  nom           text NOT NULL,
  prenom        text NOT NULL,
  email         text,
  -- Profil principal, repris des groupes du jeton à chaque connexion ; sert aux listes (formateurs du planning).
  profil        profil_utilisateur NOT NULL DEFAULT 'apprenant',
  cree_le       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE formation (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code      text NOT NULL UNIQUE,
  intitule  text NOT NULL
);

CREATE TABLE module (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id  uuid NOT NULL REFERENCES formation (id) ON DELETE RESTRICT,
  code          text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 4),
  intitule      text NOT NULL,
  couleur       text NOT NULL CHECK (couleur ~ '^#[0-9a-fA-F]{6}$'),
  UNIQUE (formation_id, code)
);

CREATE TABLE groupe (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id  uuid NOT NULL REFERENCES formation (id) ON DELETE RESTRICT,
  libelle       text NOT NULL,
  annee         integer NOT NULL,
  UNIQUE (formation_id, libelle, annee)
);

CREATE TABLE inscription (
  groupe_id     uuid NOT NULL REFERENCES groupe (id) ON DELETE RESTRICT,
  apprenant_id  uuid NOT NULL REFERENCES utilisateur (id) ON DELETE RESTRICT,
  date_entree   date NOT NULL,
  date_sortie   date,
  PRIMARY KEY (groupe_id, apprenant_id),
  CHECK (date_sortie IS NULL OR date_sortie >= date_entree)
);

-- RG01 : une séance appartient à un groupe et à un formateur, avec date, début et fin.
-- Le groupe ne peut pas être supprimé tant qu'il a des séances (US10) : ON DELETE RESTRICT.
CREATE TABLE seance (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  groupe_id     uuid NOT NULL REFERENCES groupe (id) ON DELETE RESTRICT,
  formateur_id  uuid NOT NULL REFERENCES utilisateur (id) ON DELETE RESTRICT,
  module_id     uuid NOT NULL REFERENCES module (id) ON DELETE RESTRICT,
  salle         text NOT NULL,
  date          date NOT NULL,
  debut         time NOT NULL,
  fin           time NOT NULL,
  statut        statut_seance NOT NULL DEFAULT 'planifiee',
  ouverte_le    timestamptz,
  close_le      timestamptz,
  CHECK (fin > debut)
);
CREATE INDEX seance_date_idx ON seance (date);
CREATE INDEX seance_formateur_idx ON seance (formateur_id, date);
CREATE INDEX seance_groupe_idx ON seance (groupe_id, date);

-- RG04 : une seule ligne par (séance, utilisateur) ; c'est la base du 409 en double signature.
-- La signature est une image PNG (décision D7), l'empreinte un SHA-256 hexadécimal.
CREATE TABLE emargement (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_id       uuid NOT NULL REFERENCES seance (id) ON DELETE RESTRICT,
  utilisateur_id  uuid NOT NULL REFERENCES utilisateur (id) ON DELETE RESTRICT,
  role            role_emargement NOT NULL,
  statut          statut_emargement NOT NULL,
  horodatage      timestamptz,
  signature       bytea,
  empreinte       text,
  UNIQUE (seance_id, utilisateur_id)
);

CREATE TABLE correction (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emargement_id   uuid NOT NULL REFERENCES emargement (id) ON DELETE RESTRICT,
  ancien_statut   statut_emargement NOT NULL,
  nouveau_statut  statut_emargement NOT NULL,
  motif           text NOT NULL CHECK (char_length(btrim(motif)) >= 3),
  auteur_id       uuid NOT NULL REFERENCES utilisateur (id) ON DELETE RESTRICT,
  cree_le         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX correction_emargement_idx ON correction (emargement_id);

-- RG10 : un émargement (et sa trace de correction) n'est jamais supprimé.
-- TRUNCATE (remise à zéro de la démo, US20) n'est pas concerné par ces déclencheurs de ligne.
CREATE FUNCTION interdire_suppression() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Suppression interdite sur % (RG10)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER emargement_sans_suppression BEFORE DELETE ON emargement
  FOR EACH ROW EXECUTE FUNCTION interdire_suppression();
CREATE TRIGGER correction_sans_suppression BEFORE DELETE ON correction
  FOR EACH ROW EXECUTE FUNCTION interdire_suppression();
