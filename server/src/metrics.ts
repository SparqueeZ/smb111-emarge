import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

// Métriques exposées sur le port de gestion (8081), lues par un ServiceMonitor.
// Elles alimentent le tableau de bord « SMB111 — vue d'ensemble » et l'alerte ErreursHTTP5xx.
export const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: 'emarge_' });

export const httpDuration = new Histogram({
  name: 'emarge_http_request_duration_seconds',
  help: 'Latence des requêtes HTTP par route',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1, 2, 5],
  registers: [registry],
});

export const httpResponses = new Counter({
  name: 'emarge_http_responses_total',
  help: 'Réponses HTTP par code',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

export const signaturesTotal = new Counter({
  name: 'emarge_signatures_total',
  help: 'Signatures enregistrées',
  labelNames: ['statut'],
  registers: [registry],
});
