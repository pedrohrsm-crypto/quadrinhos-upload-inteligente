-- Schema do banco local (SQLite). Aplicado na abertura do banco (src/lib/db/conexao.ts):
-- só CREATE ... IF NOT EXISTS, sem migrations versionadas (desvio registrado no CLAUDE.md).
-- Os CHECK de estado e idioma espelham ESTADOS_VERSAO e IDIOMAS de tipos.ts;
-- o teste tests/unit/db/schema.test.ts reprova se as listas divergirem.

CREATE TABLE IF NOT EXISTS obra (
  id          INTEGER PRIMARY KEY,
  titulo      TEXT    NOT NULL UNIQUE CHECK (length(trim(titulo)) > 0),
  sinopse     TEXT    NOT NULL DEFAULT '',
  autor_nome  TEXT    NOT NULL CHECK (length(trim(autor_nome)) > 0)
);

CREATE TABLE IF NOT EXISTS episodio (
  id                INTEGER PRIMARY KEY,
  obra_id           INTEGER NOT NULL REFERENCES obra(id) ON DELETE CASCADE,
  numero            INTEGER NOT NULL CHECK (numero > 0),
  titulo            TEXT    NOT NULL CHECK (length(trim(titulo)) > 0),
  versao_publicada  INTEGER NULL REFERENCES versao(id),
  UNIQUE (obra_id, numero)
);

CREATE TABLE IF NOT EXISTS versao (
  id             INTEGER PRIMARY KEY,
  episodio_id    INTEGER NOT NULL REFERENCES episodio(id) ON DELETE CASCADE,
  numero         INTEGER NOT NULL CHECK (numero > 0),
  estado         TEXT    NOT NULL DEFAULT 'rascunho'
                 CHECK (estado IN ('rascunho', 'publicada', 'em_moderacao', 'aprovada', 'recusada', 'substituida')),
  justificativa  TEXT    NULL,
  nota_do_autor  TEXT    NULL,
  capa_caminho   TEXT    NULL,
  criada_em      TEXT    NOT NULL,
  decidida_em    TEXT    NULL,
  UNIQUE (episodio_id, numero),
  -- O mínimo de caracteres é regra de tipos.ts (problemaNaJustificativa); aqui só a presença.
  CHECK (estado <> 'recusada' OR justificativa IS NOT NULL)
);

-- No máximo uma revisão na fila por episódio.
CREATE UNIQUE INDEX IF NOT EXISTS versao_uma_em_moderacao
  ON versao (episodio_id) WHERE estado = 'em_moderacao';
CREATE INDEX IF NOT EXISTS versao_por_estado ON versao (estado, criada_em);

CREATE TABLE IF NOT EXISTS pagina (
  id            INTEGER PRIMARY KEY,
  versao_id     INTEGER NOT NULL REFERENCES versao(id) ON DELETE CASCADE,
  numero        INTEGER NOT NULL CHECK (numero > 0),
  arte_caminho  TEXT    NOT NULL,
  largura       INTEGER NOT NULL CHECK (largura > 0),
  altura        INTEGER NOT NULL CHECK (altura > 0),
  UNIQUE (versao_id, numero)
);

CREATE TABLE IF NOT EXISTS camada (
  id         INTEGER PRIMARY KEY,
  pagina_id  INTEGER NOT NULL REFERENCES pagina(id) ON DELETE CASCADE,
  idioma     TEXT    NOT NULL CHECK (idioma IN ('PORT', 'ENG', 'ESP', 'ZHO')),
  caminho    TEXT    NOT NULL,
  UNIQUE (pagina_id, idioma)
);

CREATE TABLE IF NOT EXISTS painel (
  id            INTEGER PRIMARY KEY,
  pagina_id     INTEGER NOT NULL REFERENCES pagina(id) ON DELETE CASCADE,
  ordem         INTEGER NOT NULL CHECK (ordem > 0),
  y_inicio      INTEGER NOT NULL CHECK (y_inicio >= 0),
  altura        INTEGER NOT NULL CHECK (altura > 0),
  arte_caminho  TEXT    NOT NULL,
  UNIQUE (pagina_id, ordem)
);

CREATE TABLE IF NOT EXISTS painel_camada (
  painel_id  INTEGER NOT NULL REFERENCES painel(id) ON DELETE CASCADE,
  idioma     TEXT    NOT NULL CHECK (idioma IN ('PORT', 'ENG', 'ESP', 'ZHO')),
  caminho    TEXT    NOT NULL,
  PRIMARY KEY (painel_id, idioma)
);
