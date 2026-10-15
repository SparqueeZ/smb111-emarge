// Erreur métier convertie en réponse HTTP par le middleware d'erreurs.
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code: string, message: string, details?: unknown) =>
  new HttpError(400, code, message, details);
export const unauthorized = (message = 'Authentification requise') => new HttpError(401, 'unauthorized', message);
export const forbidden = (message = 'Accès refusé') => new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Ressource introuvable') => new HttpError(404, 'not_found', message);
export const conflict = (code: string, message: string) => new HttpError(409, code, message);
export const gone = (code: string, message: string) => new HttpError(410, code, message);
