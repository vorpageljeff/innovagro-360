// Legacy demo fingerprints are used only to migrate existing browser data.
const demoRecords: Record<string, Record<string, unknown>[]> = {
  "innovagro.module.crm.v1": [
    {
      "id": 1,
      "name": "Portal comercial ACME"
    }
  ],
  "innovagro.module.agenda.v1": [
    {
      "id": 1,
      "name": "Diagnóstico com Cooperativa Oeste"
    }
  ],
  "innovagro.module.clientes.v1": [
    {
      "id": 1,
      "name": "Santé Agrícola"
    }
  ],
  "innovagro.module.equipe.v1": [
    {
      "id": 1,
      "name": "Marina Souza"
    }
  ],
  "innovagro.module.financeiro.v1": [
    {
      "id": 1,
      "name": "Parcela Portal Santé"
    }
  ],
  "innovagro.module.indicadores.v1": [
    {
      "id": 1,
      "name": "Entregas no prazo"
    }
  ],
  "innovagro.module.copiloto.v1": [
    {
      "id": 1,
      "name": "Quais projetos precisam de atenção?"
    }
  ],
  "innovagro.module.configuracoes.v1": [
    {
      "id": 1,
      "name": "SLA sem interação"
    }
  ],
  "innovagro.projects.board.v2": [
    {
      "id": 101,
      "title": "Mapear jornada do produtor",
      "project": "Portal Santé"
    },
    {
      "id": 102,
      "title": "Validar integração de pagamentos",
      "project": "Portal Santé"
    },
    {
      "id": 103,
      "title": "Construir dashboard comercial",
      "project": "CRM InnovAgro"
    },
    {
      "id": 104,
      "title": "Revisar regras de comissão",
      "project": "CRM InnovAgro"
    },
    {
      "id": 105,
      "title": "Implementar cadastro de propriedades",
      "project": "Portal Santé"
    },
    {
      "id": 106,
      "title": "Teste responsivo do onboarding",
      "project": "Academia Agro"
    },
    {
      "id": 108,
      "title": "Publicar landing page",
      "project": "Safra Digital"
    }
  ],
  "innovagro.projects.portfolio.v1": [
    {
      "name": "Portal Santé",
      "client": "Santé Agrícola",
      "health": 68,
      "progress": 54,
      "due": "02 out",
      "hours": "78%",
      "margin": "31%",
      "tone": "danger"
    },
    {
      "name": "CRM InnovAgro",
      "client": "InnovAgro",
      "health": 91,
      "progress": 72,
      "due": "18 out",
      "hours": "63%",
      "margin": "48%",
      "tone": "success"
    },
    {
      "name": "Academia Agro",
      "client": "Cooperativa Oeste",
      "health": 82,
      "progress": 64,
      "due": "27 set",
      "hours": "69%",
      "margin": "42%",
      "tone": "warning"
    }
  ]
};

export function readWorkspaceRecords<T>(storage: Storage, key: string): T[] {
  const raw = storage.getItem(key);
  const records: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(records)) throw new Error("Formato de armazenamento inválido.");
  const migrationKey = `${key}.demo-cleanup.v1`;
  if (storage.getItem(migrationKey)) return records as T[];
  const fingerprints = demoRecords[key] ?? [];
  const cleaned = records.filter((record) => !fingerprints.some((fingerprint) =>
    record && Object.entries(fingerprint).every(([field, value]) => record[field] === value)
  ));
  if (cleaned.length !== records.length && raw) {
    // Preserve the original data before removing any recognized demo records.
    const backupKey = `${key}.before-demo-cleanup.v1`;
    if (storage.getItem(backupKey) === null) storage.setItem(backupKey, raw);
    storage.setItem(key, JSON.stringify(cleaned));
  }
  storage.setItem(migrationKey, "done");
  return cleaned as T[];
}
